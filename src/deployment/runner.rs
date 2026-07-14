use std::time::Duration;

use sqlx::SqlitePool;

use crate::background_jobs::{complete_job, fail_job, set_running, JobLogHub, JobLogger};
use crate::cloudflare_dns::{load_domain_context, upsert_live_record_for_server, LiveRecordInput};
use crate::entities::server;
use crate::linode_wizard::{create_instance, sync_server_provision_status, CreateInstanceBody};
use crate::server_status;
use crate::ssh::exec::{ssh_exec_with_timeout, ssh_exec_with_timeout_streaming};
use crate::ssh::SshConnectConfig;

use super::jobs::{deployment_summary_to_value, DeploymentJobSummary};
use super::releases::resolve_bedrud_download_url;
use super::scripts::{
    build_install_script, relay_mail_domain, DeployApp, DeployInstallOptions, RelayDeployConfig,
};
use super::verify::{normalize_arch, verify_deployment};

const PROVISION_POLL_INTERVAL: Duration = Duration::from_secs(15);
const PROVISION_MAX_ATTEMPTS: u32 = 80;
const SSH_PROBE_INTERVAL: Duration = Duration::from_secs(10);
const SSH_PROBE_MAX_ATTEMPTS: u32 = 36;
const INSTALL_TIMEOUT_SECS: u64 = 900;
const RELAY_INSTALL_TIMEOUT_SECS: u64 = 3600;
const DNS_PROPAGATION_WAIT: Duration = Duration::from_secs(60);

#[derive(Debug, Clone)]
pub struct DeploymentRequest {
    pub app: DeployApp,
    pub linode_account_id: String,
    pub region: String,
    pub instance_type: String,
    pub label: String,
    pub image: String,
    pub root_pass: String,
    pub authorized_ssh_key_ids: Vec<i64>,
    pub tags: Vec<String>,
    pub use_domain: bool,
    pub domain_id: Option<String>,
    pub dns_host: Option<String>,
    pub app_domain: Option<String>,
    pub acme_email: String,
    pub lang: String,
    pub existing_server_id: Option<String>,
    /// Optional GitHub release tag for Bedrud installs.
    pub bedrud_version: Option<String>,
    pub relay_config: RelayDeployConfig,
}

fn relay_install_opts(req: &DeploymentRequest, ipv4: &str) -> DeployInstallOptions {
    DeployInstallOptions {
        app: DeployApp::Relay,
        ipv4: ipv4.to_string(),
        use_domain: req.use_domain,
        app_domain: req.app_domain.clone(),
        acme_email: req.acme_email.clone(),
        lang: req.lang.clone(),
        bedrud_download_url: None,
        relay_config: req.relay_config.clone(),
    }
}

fn relay_dns_host(mail_domain: &str) -> String {
    mail_domain
        .split('.')
        .next()
        .filter(|value| !value.is_empty())
        .unwrap_or(mail_domain)
        .to_string()
}

#[derive(Debug, sqlx::FromRow)]
pub(crate) struct ServerSshRow {
    hostname: Option<String>,
    ipv4: Option<String>,
    ssh_user: String,
    ssh_port: i64,
}

async fn log_step(pool: &SqlitePool, logger: &JobLogger, job_id: &str, message: &str) {
    let _ = set_running(pool, job_id, message).await;
    logger.step(message).await;
}

pub(crate) async fn load_server(
    pool: &SqlitePool,
    server_id: &str,
) -> Result<ServerSshRow, String> {
    sqlx::query_as::<_, ServerSshRow>(
        "SELECT hostname, ipv4, COALESCE(NULLIF(TRIM(ssh_user), ''), 'root') AS ssh_user, COALESCE(ssh_port, 22) AS ssh_port
         FROM servers WHERE id = ?",
    )
    .bind(server_id)
    .fetch_optional(pool)
    .await
    .map_err(|err| err.to_string())?
    .ok_or_else(|| format!("server {server_id} not found"))
}

pub(crate) fn build_ssh_config(server: &ServerSshRow, password: &str) -> SshConnectConfig {
    let host = server
        .ipv4
        .as_deref()
        .or(server.hostname.as_deref())
        .filter(|value| !value.trim().is_empty())
        .unwrap_or("127.0.0.1")
        .to_string();

    SshConnectConfig {
        host,
        port: u16::try_from(server.ssh_port.max(1)).unwrap_or(22),
        username: server.ssh_user.clone(),
        password: Some(password.to_string()),
        private_key: None,
        command: None,
    }
}

async fn ssh_exec_and_log(
    config: &SshConnectConfig,
    command: &str,
    timeout_secs: u64,
    logger: &JobLogger,
) -> Result<String, String> {
    logger
        .info(format!("SSH exec on {}:{}", config.host, config.port))
        .await;

    let (chunk_tx, mut chunk_rx) = tokio::sync::mpsc::unbounded_channel::<(bool, String)>();
    let log_logger = logger.clone();
    let drain_chunks = tokio::spawn(async move {
        while let Some((stderr, chunk)) = chunk_rx.recv().await {
            let stream = if stderr {
                crate::background_jobs::protocol::JobLogStream::Stderr
            } else {
                crate::background_jobs::protocol::JobLogStream::Stdout
            };
            log_logger.append_chunk(stream, &chunk).await;
        }
    });

    let output =
        ssh_exec_with_timeout_streaming(config, command, timeout_secs, Some(chunk_tx)).await?;
    let _ = drain_chunks.await;
    Ok(output)
}

async fn wait_for_provision(
    pool: &SqlitePool,
    server_id: &str,
    job_id: &str,
    logger: &JobLogger,
) -> Result<String, String> {
    for attempt in 1..=PROVISION_MAX_ATTEMPTS {
        let sync = sync_server_provision_status(pool, server_id)
            .await
            .map_err(|err| err.to_string())?;

        log_step(
            pool,
            logger,
            job_id,
            &format!(
                "Waiting for Linode to boot… ({}/{})",
                attempt, PROVISION_MAX_ATTEMPTS
            ),
        )
        .await;

        let ipv4 = sync
            .ipv4
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .map(str::to_string);

        if !sync.still_provisioning && sync.status != server_status::PROVISIONING {
            if let Some(ip) = ipv4 {
                logger.info(format!("Linode ready at {ip}")).await;
                return Ok(ip);
            }
        }

        if let Some(ip) = ipv4 {
            if attempt >= 4 {
                logger.info(format!("Linode has IPv4 {ip}")).await;
                return Ok(ip);
            }
        }

        tokio::time::sleep(PROVISION_POLL_INTERVAL).await;
    }

    Err("Timed out waiting for Linode to finish provisioning".to_string())
}

async fn wait_for_ssh(
    pool: &SqlitePool,
    server: &ServerSshRow,
    password: &str,
    job_id: &str,
    logger: &JobLogger,
) -> Result<(), String> {
    let config = build_ssh_config(server, password);

    for attempt in 1..=SSH_PROBE_MAX_ATTEMPTS {
        log_step(
            pool,
            logger,
            job_id,
            &format!("Waiting for SSH… ({}/{})", attempt, SSH_PROBE_MAX_ATTEMPTS),
        )
        .await;

        match ssh_exec_with_timeout(&config, "echo selfos-ssh-ready", 30).await {
            Ok(output) if output.contains("selfos-ssh-ready") => {
                logger.info("SSH is ready").await;
                return Ok(());
            }
            Ok(_) | Err(_) => {
                tokio::time::sleep(SSH_PROBE_INTERVAL).await;
            }
        }
    }

    Err("Timed out waiting for SSH on the new server".to_string())
}

async fn create_dns_record_best_effort(
    pool: &SqlitePool,
    ctx: &crate::cloudflare_dns::DomainContext,
    server_id: &str,
    record_type: &str,
    host: &str,
    content: &str,
    logger: &JobLogger,
) -> Result<(), String> {
    logger
        .info(format!(
            "Creating DNS {record_type} record {host} -> {content}"
        ))
        .await;

    match upsert_live_record_for_server(
        pool,
        ctx,
        server_id,
        LiveRecordInput {
            record_type: record_type.to_string(),
            host: host.to_string(),
            content: content.to_string(),
            ttl: 300,
            proxied: Some(false),
            priority: None,
        },
    )
    .await
    {
        Ok(_) => {
            logger
                .info(format!("DNS {record_type} record upserted for {host}"))
                .await;
            Ok(())
        }
        Err(err) => Err(err.to_string()),
    }
}

async fn maybe_create_relay_dns_records(
    pool: &SqlitePool,
    req: &DeploymentRequest,
    server_id: &str,
    logger: &JobLogger,
) -> Result<(), String> {
    if req.app != DeployApp::Relay || !req.use_domain {
        return Ok(());
    }

    let domain_id = req
        .domain_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "domain_id is required when use_domain is true".to_string())?;

    let mail_domain = relay_mail_domain(&relay_install_opts(req, "0.0.0.0"));
    if mail_domain.is_empty() {
        return Err("app_domain is required when use_domain is true".to_string());
    }

    let dns_host = relay_dns_host(&mail_domain);
    let ctx = load_domain_context(pool, domain_id)
        .await
        .map_err(|err| err.to_string())?;

    let www_host = format!("www.{dns_host}");
    let mta_sts_host = format!("mta-sts.{dns_host}");

    create_dns_record_best_effort(
        pool,
        &ctx,
        server_id,
        "CNAME",
        &www_host,
        &mail_domain,
        logger,
    )
    .await?;
    create_dns_record_best_effort(
        pool,
        &ctx,
        server_id,
        "CNAME",
        &mta_sts_host,
        &mail_domain,
        logger,
    )
    .await?;

    Ok(())
}

async fn maybe_create_dns_record(
    pool: &SqlitePool,
    req: &DeploymentRequest,
    server_id: &str,
    ipv4: &str,
    logger: &JobLogger,
) -> Result<bool, String> {
    if !req.use_domain {
        return Ok(false);
    }

    let domain_id = req
        .domain_id
        .as_deref()
        .map(str::trim)
        .filter(|value| !value.is_empty())
        .ok_or_else(|| "domain_id is required when use_domain is true".to_string())?;

    let host = if req.app == DeployApp::Relay {
        relay_dns_host(&relay_mail_domain(&relay_install_opts(req, ipv4)))
    } else {
        req.dns_host
            .as_deref()
            .map(str::trim)
            .unwrap_or("@")
            .to_string()
    };

    logger
        .info(format!("Creating DNS A record {host} -> {ipv4}"))
        .await;

    let ctx = load_domain_context(pool, domain_id)
        .await
        .map_err(|err| err.to_string())?;

    match upsert_live_record_for_server(
        pool,
        &ctx,
        server_id,
        LiveRecordInput {
            record_type: "A".to_string(),
            host,
            content: ipv4.to_string(),
            ttl: 300,
            proxied: Some(false),
            priority: None,
        },
    )
    .await
    {
        Ok(_) => {
            logger.info("DNS A record upserted").await;
            Ok(true)
        }
        Err(err) => Err(err.to_string()),
    }
}

async fn detect_server_arch(
    config: &SshConnectConfig,
    logger: &JobLogger,
) -> Result<String, String> {
    const MAX_ATTEMPTS: u32 = 3;

    for attempt in 1..=MAX_ATTEMPTS {
        let output = ssh_exec_with_timeout(config, "uname -m", 30).await?;
        let trimmed = output.trim();
        if let Some(arch) = normalize_arch(&output) {
            logger.info(format!("Server architecture: {arch}")).await;
            return Ok(arch.to_string());
        }

        if attempt < MAX_ATTEMPTS {
            logger
                .info(format!(
                    "Architecture detect attempt {attempt} returned {:?}; retrying",
                    trimmed
                ))
                .await;
            tokio::time::sleep(Duration::from_secs(1)).await;
            continue;
        }

        return Err(if trimmed.is_empty() {
            "Could not detect server architecture: uname -m returned no output over SSH".to_string()
        } else {
            format!("Unsupported server architecture: {trimmed} (expected x86_64/amd64 or aarch64/arm64)")
        });
    }

    unreachable!("architecture detection loop always returns")
}

async fn wait_for_dns(
    pool: &SqlitePool,
    app_domain: &str,
    ipv4: &str,
    job_id: &str,
    logger: &JobLogger,
) -> Result<(), String> {
    for attempt in 1..=12 {
        log_step(
            pool,
            logger,
            job_id,
            &format!("Waiting for DNS propagation… ({attempt}/12)"),
        )
        .await;

        let Ok(output) = std::process::Command::new("dig")
            .args(["+short", "A", app_domain])
            .output()
        else {
            logger.info("dig command unavailable, retrying").await;
            tokio::time::sleep(Duration::from_secs(10)).await;
            continue;
        };

        let resolved = String::from_utf8_lossy(&output.stdout);
        logger
            .info(format!("dig {app_domain}: {}", resolved.trim()))
            .await;

        if resolved.lines().any(|line| line.trim() == ipv4) {
            logger
                .info(format!("DNS resolved {app_domain} -> {ipv4}"))
                .await;
            return Ok(());
        }

        tokio::time::sleep(Duration::from_secs(10)).await;
    }

    Err(format!(
        "DNS for {app_domain} did not resolve to {ipv4} in time"
    ))
}

pub async fn run_deployment_job(
    pool: SqlitePool,
    log_hub: JobLogHub,
    job_id: String,
    req: DeploymentRequest,
) {
    let logger = match log_hub.start_session(&pool, &job_id).await {
        Ok(logger) => logger,
        Err(err) => {
            let _ = fail_job(
                &pool,
                &job_id,
                &format!("Failed to start log session: {err}"),
            )
            .await;
            return;
        }
    };

    logger
        .info(format!(
            "Deployment started for {} ({})",
            req.app.as_str(),
            req.label
        ))
        .await;

    let result: Result<DeploymentJobSummary, String> = async {
        let (server_id, server_label, ipv4, dns_created) =
            if let Some(existing_server_id) = req.existing_server_id.as_deref() {
                log_step(&pool, &logger, &job_id, "Using existing server…").await;
                let existing = server::find_by_id(&pool, existing_server_id)
                    .await
                    .map_err(|err| err.to_string())?;
                let ipv4 = existing
                    .ipv4
                    .as_deref()
                    .map(str::trim)
                    .filter(|value| !value.is_empty())
                    .map(str::to_string)
                    .ok_or_else(|| "Existing server has no IPv4 address yet".to_string())?;
                (existing.id.clone(), existing.name.clone(), ipv4, false)
            } else {
                log_step(&pool, &logger, &job_id, "Creating Linode instance…").await;

                let created = create_instance(
                    &pool,
                    &req.linode_account_id,
                    CreateInstanceBody {
                        region: req.region.clone(),
                        instance_type: req.instance_type.clone(),
                        label: req.label.clone(),
                        image: req.image.clone(),
                        root_pass: Some(req.root_pass.clone()),
                        authorized_ssh_key_ids: req.authorized_ssh_key_ids.clone(),
                        tags: req.tags.clone(),
                    },
                )
                .await
                .map_err(|err| err.to_string())?;

                logger
                    .info(format!("Linode instance created: {}", created.server_id))
                    .await;

                let server_id = created.server_id.clone();
                let ipv4 = wait_for_provision(&pool, &server_id, &job_id, &logger).await?;
                let dns_created =
                    maybe_create_dns_record(&pool, &req, &server_id, &ipv4, &logger).await?;
                (server_id, req.label.clone(), ipv4, dns_created)
            };

        if req.app == DeployApp::Relay && req.use_domain {
            maybe_create_relay_dns_records(&pool, &req, &server_id, &logger).await?;
        }

        let server = load_server(&pool, &server_id).await?;
        wait_for_ssh(&pool, &server, &req.root_pass, &job_id, &logger).await?;

        let config = build_ssh_config(&server, &req.root_pass);

        if req.use_domain {
            if dns_created {
                log_step(
                    &pool,
                    &logger,
                    &job_id,
                    "DNS record created; waiting for propagation…",
                )
                .await;
                tokio::time::sleep(DNS_PROPAGATION_WAIT).await;
            }
            let dns_domain = if req.app == DeployApp::Relay {
                Some(relay_mail_domain(&relay_install_opts(&req, &ipv4)))
            } else {
                req.app_domain.clone()
            };
            if let Some(app_domain) = dns_domain.as_deref().filter(|value| !value.is_empty()) {
                wait_for_dns(&pool, app_domain, &ipv4, &job_id, &logger).await?;
            }
        }

        let bedrud_download_url = if req.app == DeployApp::Bedrud {
            let arch = detect_server_arch(&config, &logger).await?;
            let tag = req.bedrud_version.as_deref();
            if let Some(tag) = tag {
                logger
                    .info(format!("Resolving Bedrud release tag '{tag}' for arch {arch}…"))
                    .await;
            } else {
                logger
                    .info(format!(
                        "Resolving newest Bedrud server release for arch {arch}…"
                    ))
                    .await;
            }
            let url = resolve_bedrud_download_url(&arch, tag).await?;
            logger.info(format!("Bedrud download URL: {url}")).await;
            Some(url)
        } else {
            None
        };

        log_step(&pool, &logger, &job_id, "Installing application on server…").await;

        let install_script = build_install_script(&DeployInstallOptions {
            app: req.app,
            ipv4: ipv4.clone(),
            use_domain: req.use_domain,
            app_domain: req.app_domain.clone(),
            acme_email: req.acme_email.clone(),
            lang: req.lang.clone(),
            bedrud_download_url,
            relay_config: req.relay_config.clone(),
        });

        let install_timeout_secs = if req.app == DeployApp::Relay {
            RELAY_INSTALL_TIMEOUT_SECS
        } else {
            INSTALL_TIMEOUT_SECS
        };

        let output =
            ssh_exec_and_log(&config, &install_script, install_timeout_secs, &logger).await?;

        if !output.contains("SELFOS_DEPLOY_DONE") {
            return Err(format!(
                "Install finished without success marker. Output tail: {}",
                output.chars().rev().take(400).collect::<String>()
            ));
        }

        log_step(&pool, &logger, &job_id, "Verifying application is running…").await;
        let verify_host = if req.app == DeployApp::Relay {
            if req.use_domain {
                Some(relay_mail_domain(&relay_install_opts(&req, &ipv4)))
            } else {
                Some(ipv4.clone())
            }
        } else {
            req.app_domain.clone()
        };
        verify_deployment(&config, req.app, req.use_domain, verify_host.as_deref()).await?;

        logger.info("Deployment verification passed").await;

        Ok(DeploymentJobSummary {
            app: req.app.as_str().to_string(),
            server_id,
            server_label,
            ipv4: Some(ipv4),
            app_domain: req.app_domain.clone(),
            dns_record_created: dns_created,
        })
    }
    .await;

    match result {
        Ok(summary) => {
            let message = format!(
                "{} deployed on {}",
                summary.app,
                summary
                    .app_domain
                    .as_deref()
                    .or(summary.ipv4.as_deref())
                    .unwrap_or("server")
            );
            logger.info(&message).await;
            let _ = complete_job(
                &pool,
                &job_id,
                &message,
                deployment_summary_to_value(&summary),
            )
            .await;
        }
        Err(message) => {
            logger.error(&message).await;
            let _ = fail_job(&pool, &job_id, &message).await;
        }
    }

    if let Err(err) = log_hub.finalize(&pool, &job_id).await {
        tracing::warn!(job_id = %job_id, error = %err, "failed to finalize deployment log archive");
    }
}
