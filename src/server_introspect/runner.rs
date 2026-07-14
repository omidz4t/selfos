use serde_json::json;
use sqlx::SqlitePool;

use crate::ids;
use crate::ssh::exec::ssh_exec;
use crate::ssh::SshConnectConfig;

use super::jobs::{IntrospectJobManager, IntrospectJobSummary};

const INTROSPECT_SCRIPT: &str = r#"printf '===SELFOS_BEGIN===\n'
printf 'hostname=%s\n' "$(hostname -f 2>/dev/null || hostname)"
printf 'kernel=%s\n' "$(uname -sr)"
printf 'cpu_cores=%s\n' "$(nproc 2>/dev/null || getconf _NPROCESSORS_ONLN 2>/dev/null || echo 1)"
awk '/MemTotal/ {printf "ram_mb=%s\n", int($2/1024)}' /proc/meminfo 2>/dev/null
df -BG / 2>/dev/null | tail -1 | awk '{gsub(/G/,"",$2); printf "storage_gb=%s\n", $2}'
if [ -f /etc/os-release ]; then
  . /etc/os-release
  printf 'os_name=%s\n' "${NAME:-Linux}"
  printf 'os_version=%s\n' "${VERSION_ID:-unknown}"
fi
printf '===SYSTEMD===\n'
systemctl list-units --type=service --all --plain --no-legend 2>/dev/null | head -100
printf '===PORTS===\n'
ss -tlnH 2>/dev/null | awk '{print $4}' | sed 's/.*://' | sort -nu | head -50
printf '===SELFOS_END===\n'"#;

#[derive(Debug, Default)]
struct ParsedIntrospect {
    hostname: Option<String>,
    kernel: Option<String>,
    cpu_cores: Option<i64>,
    ram_gb: Option<i64>,
    storage_gb: Option<i64>,
    os_name: Option<String>,
    os_version: Option<String>,
    systemd_units: Vec<SystemdUnitRow>,
    ports: Vec<i64>,
}

#[derive(Debug)]
struct SystemdUnitRow {
    unit_name: String,
    unit_type: String,
    is_enabled: bool,
    is_active: bool,
    description: Option<String>,
}

#[derive(Debug, sqlx::FromRow)]
struct ServerSshRow {
    hostname: Option<String>,
    ipv4: Option<String>,
    ssh_user: String,
    ssh_port: i64,
}

fn parse_key_value_line(line: &str) -> Option<(&str, &str)> {
    let (key, value) = line.split_once('=')?;
    Some((key.trim(), value.trim()))
}

fn parse_introspect_output(raw: &str) -> Result<ParsedIntrospect, String> {
    let mut parsed = ParsedIntrospect::default();
    let mut section = "meta";

    for line in raw.lines() {
        let line = line.trim();
        if line.is_empty() {
            continue;
        }
        match line {
            "===SELFOS_BEGIN===" => {
                section = "meta";
                continue;
            }
            "===SYSTEMD===" => {
                section = "systemd";
                continue;
            }
            "===PORTS===" => {
                section = "ports";
                continue;
            }
            "===SELFOS_END===" => break,
            _ => {}
        }

        match section {
            "meta" => {
                let Some((key, value)) = parse_key_value_line(line) else {
                    continue;
                };
                match key {
                    "hostname" => parsed.hostname = Some(value.to_string()),
                    "kernel" => parsed.kernel = Some(value.to_string()),
                    "cpu_cores" => parsed.cpu_cores = value.parse().ok(),
                    "ram_mb" => {
                        if let Ok(mb) = value.parse::<i64>() {
                            parsed.ram_gb = Some((mb + 512) / 1024);
                        }
                    }
                    "storage_gb" => parsed.storage_gb = value.parse().ok(),
                    "os_name" => parsed.os_name = Some(value.to_string()),
                    "os_version" => parsed.os_version = Some(value.to_string()),
                    _ => {}
                }
            }
            "systemd" => {
                let mut parts = line.split_whitespace();
                let Some(unit_name) = parts.next() else {
                    continue;
                };
                let load = parts.next().unwrap_or("unknown");
                let active = parts.next().unwrap_or("unknown");
                let description = parts.collect::<Vec<_>>().join(" ");
                let unit_type = unit_name
                    .rsplit_once('.')
                    .map(|(_, ext)| ext.to_string())
                    .unwrap_or_else(|| "service".to_string());

                parsed.systemd_units.push(SystemdUnitRow {
                    unit_name: unit_name.to_string(),
                    unit_type,
                    is_enabled: load == "loaded",
                    is_active: active == "active",
                    description: if description.is_empty() {
                        None
                    } else {
                        Some(description)
                    },
                });
            }
            "ports" => {
                if let Ok(port) = line.parse::<i64>() {
                    if (1..=65535).contains(&port) {
                        parsed.ports.push(port);
                    }
                }
            }
            _ => {}
        }
    }

    if parsed.hostname.is_none() && parsed.os_name.is_none() {
        return Err("introspect output missing expected data".to_string());
    }

    Ok(parsed)
}

fn service_name_for_port(port: i64) -> &'static str {
    match port {
        22 => "SSH",
        80 => "HTTP",
        443 => "HTTPS",
        3000 => "App :3000",
        5173 => "Vite :5173",
        5432 => "PostgreSQL",
        3306 => "MySQL",
        6379 => "Redis",
        8080 => "HTTP Alt",
        _ => "TCP listener",
    }
}

async fn load_server(pool: &SqlitePool, server_id: &str) -> Result<ServerSshRow, String> {
    sqlx::query_as::<_, ServerSshRow>(
        "SELECT hostname, ipv4, ssh_user, ssh_port
         FROM servers WHERE id = ?",
    )
    .bind(server_id)
    .fetch_optional(pool)
    .await
    .map_err(|err| err.to_string())?
    .ok_or_else(|| format!("server {server_id} not found"))
}

fn build_ssh_config(
    server: &ServerSshRow,
    password: Option<String>,
    private_key: Option<String>,
) -> SshConnectConfig {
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
        password,
        private_key,
        command: None,
    }
}

async fn persist_introspect(
    pool: &SqlitePool,
    server_id: &str,
    parsed: &ParsedIntrospect,
    command: &str,
    output: &str,
) -> Result<IntrospectJobSummary, String> {
    // Allocate public IDs before opening a write transaction. ids::generate uses
    // its own pool connection; doing that inside an open transaction locks SQLite.
    let mut unit_ids = Vec::with_capacity(parsed.systemd_units.len());
    for _ in &parsed.systemd_units {
        unit_ids.push(
            ids::generate(pool, "server_systemd_units")
                .await
                .map_err(|err| err.to_string())?,
        );
    }

    let mut service_ids = Vec::with_capacity(parsed.ports.len());
    for _ in &parsed.ports {
        service_ids.push(
            ids::generate(pool, "server_services")
                .await
                .map_err(|err| err.to_string())?,
        );
    }

    let activity_id = ids::generate(pool, "server_activities")
        .await
        .map_err(|err| err.to_string())?;

    let mut tx = pool.begin().await.map_err(|err| err.to_string())?;

    // Do not write kernel into `server_type` — that column holds the cloud plan
    // id (e.g. g6-nanode-1) used for monthly cost estimates. Kernel is ephemeral
    // discovery data and overwriting plan ids zeroed out finance dashboard costs.
    sqlx::query(
        "UPDATE servers
         SET hostname = COALESCE(?, hostname),
             os_name = COALESCE(?, os_name),
             os_version = COALESCE(?, os_version),
             cpu_cores = COALESCE(?, cpu_cores),
             ram_gb = COALESCE(?, ram_gb),
             storage_gb = COALESCE(?, storage_gb),
             updated_at = datetime('now')
         WHERE id = ?",
    )
    .bind(&parsed.hostname)
    .bind(&parsed.os_name)
    .bind(&parsed.os_version)
    .bind(parsed.cpu_cores)
    .bind(parsed.ram_gb)
    .bind(parsed.storage_gb)
    .bind(server_id)
    .execute(&mut *tx)
    .await
    .map_err(|err| err.to_string())?;

    sqlx::query("DELETE FROM server_systemd_units WHERE server_id = ?")
        .bind(server_id)
        .execute(&mut *tx)
        .await
        .map_err(|err| err.to_string())?;

    for (unit, unit_id) in parsed.systemd_units.iter().zip(unit_ids.iter()) {
        sqlx::query(
            "INSERT INTO server_systemd_units
             (id, server_id, unit_name, unit_type, is_enabled, is_active, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)",
        )
        .bind(unit_id)
        .bind(server_id)
        .bind(&unit.unit_name)
        .bind(&unit.unit_type)
        .bind(i64::from(unit.is_enabled))
        .bind(i64::from(unit.is_active))
        .bind(&unit.description)
        .execute(&mut *tx)
        .await
        .map_err(|err| err.to_string())?;
    }

    sqlx::query("DELETE FROM server_services WHERE server_id = ? AND notes = 'discovered'")
        .bind(server_id)
        .execute(&mut *tx)
        .await
        .map_err(|err| err.to_string())?;

    for (port, service_id) in parsed.ports.iter().zip(service_ids.iter()) {
        let name = service_name_for_port(*port);
        sqlx::query(
            "INSERT INTO server_services
             (id, server_id, service_name, port_start, port_end, is_running, notes)
             VALUES (?, ?, ?, ?, ?, 1, 'discovered')",
        )
        .bind(service_id)
        .bind(server_id)
        .bind(format!("{name} ({port})"))
        .bind(port)
        .bind(port)
        .execute(&mut *tx)
        .await
        .map_err(|err| err.to_string())?;
    }

    let metadata = json!({
        "command": command,
        "output": output,
        "hostname": parsed.hostname,
        "os_name": parsed.os_name,
        "os_version": parsed.os_version,
        "systemd_units": parsed.systemd_units.len(),
        "ports": parsed.ports.len(),
    });

    sqlx::query(
        "INSERT INTO server_activities (id, server_id, action_type, description, metadata)
         VALUES (?, ?, 'introspect', ?, ?)",
    )
    .bind(&activity_id)
    .bind(server_id)
    .bind("Background SSH introspection completed")
    .bind(metadata.to_string())
    .execute(&mut *tx)
    .await
    .map_err(|err| err.to_string())?;

    tx.commit().await.map_err(|err| err.to_string())?;

    Ok(IntrospectJobSummary {
        hostname: parsed.hostname.clone(),
        os_name: parsed.os_name.clone(),
        os_version: parsed.os_version.clone(),
        cpu_cores: parsed.cpu_cores,
        ram_gb: parsed.ram_gb,
        storage_gb: parsed.storage_gb,
        systemd_units: parsed.systemd_units.len(),
        discovered_services: parsed.ports.len(),
    })
}

pub async fn run_introspect_job(
    pool: SqlitePool,
    jobs: IntrospectJobManager,
    job_id: String,
    server_id: String,
    password: Option<String>,
    private_key: Option<String>,
) {
    jobs.set_running(&job_id).await;

    let result: Result<(), String> = async {
        let server = load_server(&pool, &server_id).await?;
        let config = build_ssh_config(&server, password, private_key);
        let output = ssh_exec(&config, INTROSPECT_SCRIPT).await?;
        let parsed = parse_introspect_output(&output)?;
        let summary =
            persist_introspect(&pool, &server_id, &parsed, INTROSPECT_SCRIPT, &output).await?;
        jobs.complete(
            &job_id,
            summary,
            "Server metadata synced from SSH introspection",
        )
        .await;
        Ok(())
    }
    .await;

    if let Err(message) = result {
        jobs.fail(&job_id, message).await;
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const SAMPLE_OUTPUT: &str = r"===SELFOS_BEGIN===
hostname=test.example.com
kernel=Linux 6.1
cpu_cores=4
ram_mb=8192
storage_gb=100
os_name=Ubuntu
os_version=22.04
===SYSTEMD===
nginx.service loaded active running Nginx HTTP Server
===PORTS===
22
80
443
99999
===SELFOS_END===";

    #[test]
    fn parse_key_value_splits_on_equals() {
        assert_eq!(
            parse_key_value_line("hostname=test.example.com"),
            Some(("hostname", "test.example.com"))
        );
    }

    #[test]
    fn parse_introspect_output_extracts_metadata_and_units() {
        let parsed = parse_introspect_output(SAMPLE_OUTPUT).unwrap();
        assert_eq!(parsed.hostname.as_deref(), Some("test.example.com"));
        assert_eq!(parsed.cpu_cores, Some(4));
        assert_eq!(parsed.ram_gb, Some(8));
        assert_eq!(parsed.storage_gb, Some(100));
        assert_eq!(parsed.os_name.as_deref(), Some("Ubuntu"));
        assert_eq!(parsed.systemd_units.len(), 1);
        assert_eq!(parsed.systemd_units[0].unit_name, "nginx.service");
        assert!(parsed.systemd_units[0].is_active);
        assert_eq!(parsed.ports, vec![22, 80, 443]);
    }

    #[test]
    fn parse_introspect_output_rejects_empty_payload() {
        assert!(parse_introspect_output("===SELFOS_BEGIN===\n===SELFOS_END===").is_err());
    }

    #[test]
    fn service_name_for_port_maps_well_known_ports() {
        assert_eq!(service_name_for_port(22), "SSH");
        assert_eq!(service_name_for_port(443), "HTTPS");
        assert_eq!(service_name_for_port(9999), "TCP listener");
    }

    #[tokio::test]
    async fn persist_introspect_writes_units_services_and_activity() {
        use crate::entities::server::{self, CreateServer};

        let pool = crate::connect("sqlite::memory:").await.unwrap();
        let server = server::create(
            &pool,
            CreateServer {
                provider_account_id: None,
                linode_account_id: None,
                linode_instance_id: None,
                hetzner_account_id: None,
                hetzner_server_id: None,
                ovh_account_id: None,
                ovh_server_id: None,
                azure_account_id: None,
                azure_vm_id: None,
                arvan_account_id: None,
                arvan_server_id: None,
                name: "introspect-test".into(),
                hostname: Some("test.example.com".into()),
                ipv4: Some("127.0.0.1".into()),
                ipv6: None,
                region: None,
                country_code: None,
                latitude: None,
                longitude: None,
                server_type: None,
                cpu_cores: None,
                ram_gb: None,
                storage_gb: None,
                bandwidth_gb: None,
                os_name: None,
                os_version: None,
                init_system: None,
                ssh_user: None,
                ssh_port: None,
                ssh_key_path: None,
                ssh_password_hash: None,
                purchase_date: None,
                renewal_date: None,
                billing_period: None,
                monthly_cost: None,
                currency: None,
                status: None,
                tags: None,
                notes: None,
                last_backup_at: None,
            },
        )
        .await
        .unwrap();

        let parsed = parse_introspect_output(SAMPLE_OUTPUT).unwrap();
        let summary = persist_introspect(&pool, &server.id, &parsed, "test-script", SAMPLE_OUTPUT)
            .await
            .expect("persist_introspect should not lock sqlite");

        assert_eq!(summary.systemd_units, 1);
        assert_eq!(summary.discovered_services, 3);

        let units: i64 =
            sqlx::query_scalar("SELECT COUNT(*) FROM server_systemd_units WHERE server_id = ?")
                .bind(&server.id)
                .fetch_one(&pool)
                .await
                .unwrap();
        assert_eq!(units, 1);

        let services: i64 = sqlx::query_scalar(
            "SELECT COUNT(*) FROM server_services WHERE server_id = ? AND notes = 'discovered'",
        )
        .bind(&server.id)
        .fetch_one(&pool)
        .await
        .unwrap();
        assert_eq!(services, 3);
    }
}
