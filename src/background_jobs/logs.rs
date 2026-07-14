use std::collections::HashMap;
use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::sync::Arc;

use flate2::write::GzEncoder;
use flate2::Compression;
use sqlx::SqlitePool;
use tar::Builder;
use tokio::sync::{broadcast, RwLock};
use uuid::Uuid;

use super::protocol::{JobLogLine, JobLogStream};
use super::store::{read_log_archive_blob, set_log_archive, set_log_temp_dir};

const LOG_FILE_NAME: &str = "job.log";
const ARCHIVE_SUBDIR: &str = "data/job-logs";

#[derive(Clone)]
struct JobLogSessionInner {
    job_id: String,
    temp_dir: PathBuf,
    log_path: PathBuf,
    lines: Arc<RwLock<Vec<JobLogLine>>>,
    sender: broadcast::Sender<JobLogLine>,
}

#[derive(Clone)]
pub struct JobLogger {
    inner: Arc<JobLogSessionInner>,
}

impl JobLogger {
    pub fn job_id(&self) -> &str {
        &self.inner.job_id
    }

    pub async fn info(&self, text: impl Into<String>) {
        self.append(JobLogStream::Info, text.into()).await;
    }

    pub async fn step(&self, text: impl Into<String>) {
        self.append(JobLogStream::Step, text.into()).await;
    }

    pub async fn stdout(&self, text: impl Into<String>) {
        self.append(JobLogStream::Stdout, text.into()).await;
    }

    pub async fn stderr(&self, text: impl Into<String>) {
        self.append(JobLogStream::Stderr, text.into()).await;
    }

    pub async fn error(&self, text: impl Into<String>) {
        self.append(JobLogStream::Error, text.into()).await;
    }

    pub async fn append_chunk(&self, stream: JobLogStream, chunk: &str) {
        for line in chunk.lines() {
            if !line.is_empty() {
                self.append(stream, line.to_string()).await;
            }
        }
    }

    async fn append(&self, stream: JobLogStream, text: String) {
        let line = JobLogLine {
            ts: chrono::Utc::now().to_rfc3339(),
            stream,
            text,
        };

        if let Ok(mut file) = std::fs::OpenOptions::new()
            .create(true)
            .append(true)
            .open(&self.inner.log_path)
        {
            let _ = writeln!(
                file,
                "[{}] [{}] {}",
                line.ts,
                line.stream.as_str(),
                line.text
            );
        }

        self.inner.lines.write().await.push(line.clone());
        let _ = self.inner.sender.send(line);
    }

    pub async fn history(&self) -> Vec<JobLogLine> {
        self.inner.lines.read().await.clone()
    }

    pub fn subscribe(&self) -> broadcast::Receiver<JobLogLine> {
        self.inner.sender.subscribe()
    }
}

#[derive(Clone, Default)]
pub struct JobLogHub {
    sessions: Arc<RwLock<HashMap<String, JobLogger>>>,
    archive_dir: Arc<PathBuf>,
}

impl JobLogHub {
    pub fn new() -> Self {
        let archive_dir = PathBuf::from(ARCHIVE_SUBDIR);
        let _ = std::fs::create_dir_all(&archive_dir);
        Self {
            sessions: Arc::new(RwLock::new(HashMap::new())),
            archive_dir: Arc::new(archive_dir),
        }
    }

    pub async fn start_session(
        &self,
        pool: &SqlitePool,
        job_id: &str,
    ) -> Result<JobLogger, String> {
        let temp_dir = std::env::temp_dir().join(format!("selfos-job-{}", Uuid::new_v4()));
        std::fs::create_dir_all(&temp_dir).map_err(|err| err.to_string())?;

        let log_path = temp_dir.join(LOG_FILE_NAME);
        std::fs::File::create(&log_path).map_err(|err| err.to_string())?;

        set_log_temp_dir(pool, job_id, &temp_dir.to_string_lossy()).await?;

        let (sender, _) = broadcast::channel(512);
        let logger = JobLogger {
            inner: Arc::new(JobLogSessionInner {
                job_id: job_id.to_string(),
                temp_dir,
                log_path,
                lines: Arc::new(RwLock::new(Vec::new())),
                sender,
            }),
        };

        logger.info("Job log session started").await;

        self.sessions
            .write()
            .await
            .insert(job_id.to_string(), logger.clone());

        Ok(logger)
    }

    pub async fn get(&self, job_id: &str) -> Option<JobLogger> {
        self.sessions.read().await.get(job_id).cloned()
    }

    pub async fn finalize(&self, pool: &SqlitePool, job_id: &str) -> Result<(), String> {
        let logger = self
            .sessions
            .write()
            .await
            .remove(job_id)
            .ok_or_else(|| format!("no active log session for job {job_id}"))?;

        logger.info("Finalizing log archive").await;

        let archive_path = self.archive_dir.join(format!("{job_id}.tar.gz"));
        create_tar_gz(&logger.inner.temp_dir, &archive_path)?;

        let blob = std::fs::read(&archive_path).map_err(|err| err.to_string())?;
        set_log_archive(pool, job_id, &archive_path.to_string_lossy(), &blob).await?;

        let _ = std::fs::remove_dir_all(&logger.inner.temp_dir);
        Ok(())
    }

    pub async fn load_history_from_db(
        pool: &SqlitePool,
        job_id: &str,
    ) -> Result<Vec<JobLogLine>, String> {
        let blob = read_log_archive_blob(pool, job_id)
            .await?
            .ok_or_else(|| "job has no log archive".to_string())?;
        extract_job_log_lines(&blob)
    }
}

fn create_tar_gz(src_dir: &Path, dest: &Path) -> Result<(), String> {
    let file = std::fs::File::create(dest).map_err(|err| err.to_string())?;
    let encoder = GzEncoder::new(file, Compression::default());
    let mut archive = Builder::new(encoder);

    if src_dir.join(LOG_FILE_NAME).exists() {
        archive
            .append_path_with_name(src_dir.join(LOG_FILE_NAME), LOG_FILE_NAME)
            .map_err(|err| err.to_string())?;
    }

    archive.finish().map_err(|err| err.to_string())?;
    Ok(())
}

fn extract_job_log_lines(blob: &[u8]) -> Result<Vec<JobLogLine>, String> {
    let decoder = flate2::read::GzDecoder::new(blob);
    let mut archive = tar::Archive::new(decoder);
    let mut lines = Vec::new();

    for entry in archive.entries().map_err(|err| err.to_string())? {
        let mut entry = entry.map_err(|err| err.to_string())?;
        let path = entry.path().map_err(|err| err.to_string())?;
        if path.file_name().and_then(|name| name.to_str()) != Some(LOG_FILE_NAME) {
            continue;
        }

        let mut content = String::new();
        entry
            .read_to_string(&mut content)
            .map_err(|err| err.to_string())?;

        for raw in content.lines() {
            if let Some(line) = parse_log_file_line(raw) {
                lines.push(line);
            }
        }
        break;
    }

    Ok(lines)
}

fn parse_log_file_line(raw: &str) -> Option<JobLogLine> {
    // [ts] [stream] text
    let trimmed = raw.trim();
    if !trimmed.starts_with('[') {
        return None;
    }
    let ts_end = trimmed.find("] [")?;
    let ts = trimmed[1..ts_end].trim().to_string();
    let rest = &trimmed[ts_end + 3..];
    let stream_end = rest.find(']')?;
    let stream_raw = rest[..stream_end].trim();
    let stream = JobLogStream::parse(stream_raw)?;
    let text = rest[stream_end + 1..].trim_start().to_string();
    Some(JobLogLine { ts, stream, text })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_log_line_format() {
        let line = JobLogLine {
            ts: "2026-06-21T12:00:00Z".to_string(),
            stream: JobLogStream::Info,
            text: "hello world".to_string(),
        };
        let formatted = format!("[{}] [{}] {}", line.ts, line.stream.as_str(), line.text);
        let parsed = parse_log_file_line(&formatted).expect("parse");
        assert_eq!(parsed.ts, line.ts);
        assert_eq!(parsed.stream, line.stream);
        assert_eq!(parsed.text, line.text);
    }
}
