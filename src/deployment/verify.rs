use super::scripts::DeployApp;
use crate::ssh::exec::ssh_exec_with_timeout;
use crate::ssh::SshConnectConfig;

pub fn normalize_arch(raw: &str) -> Option<&'static str> {
    match raw.trim().to_lowercase().as_str() {
        "x86_64" | "amd64" => Some("amd64"),
        "aarch64" | "arm64" => Some("arm64"),
        _ => None,
    }
}

pub fn build_verify_command(app: DeployApp, use_domain: bool, app_domain: Option<&str>) -> String {
    match app {
        DeployApp::Madmail => "systemctl is-active --quiet madmail".to_string(),
        DeployApp::Bedrud => {
            if use_domain {
                let domain = shell_quote(app_domain.unwrap_or("localhost"));
                format!(
                    "systemctl is-active --quiet bedrud && systemctl is-active --quiet livekit && curl -sfk --max-time 45 https://{domain}/ >/dev/null"
                )
            } else {
                "systemctl is-active --quiet bedrud".to_string()
            }
        }
        DeployApp::Relay => {
            let host = shell_quote(app_domain.unwrap_or("localhost"));
            format!(
                "systemctl is-active --quiet postfix dovecot nginx && curl -sfk --max-time 45 https://{host}/ >/dev/null"
            )
        }
    }
}

fn shell_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

pub async fn verify_deployment(
    config: &SshConnectConfig,
    app: DeployApp,
    use_domain: bool,
    app_domain: Option<&str>,
) -> Result<(), String> {
    let command = build_verify_command(app, use_domain, app_domain);
    ssh_exec_with_timeout(config, &command, 120).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn maps_common_arch_names() {
        assert_eq!(normalize_arch("x86_64"), Some("amd64"));
        assert_eq!(normalize_arch("aarch64"), Some("arm64"));
        assert_eq!(normalize_arch("x86_64\n"), Some("amd64"));
        assert_eq!(normalize_arch(""), None);
    }

    #[test]
    fn bedrud_domain_verify_checks_services_and_https() {
        let cmd = build_verify_command(DeployApp::Bedrud, true, Some("meet.example.com"));
        assert!(cmd.contains("systemctl is-active --quiet bedrud"));
        assert!(cmd.contains("curl -sfk"));
        assert!(cmd.contains("meet.example.com"));
    }
}
