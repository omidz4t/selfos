#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DeployApp {
    Madmail,
    Bedrud,
    Relay,
}

impl DeployApp {
    pub fn parse(value: &str) -> Option<Self> {
        match value.trim().to_lowercase().as_str() {
            "madmail" => Some(Self::Madmail),
            "bedrud" => Some(Self::Bedrud),
            "relay" => Some(Self::Relay),
            _ => None,
        }
    }

    pub fn as_str(self) -> &'static str {
        match self {
            Self::Madmail => "madmail",
            Self::Bedrud => "bedrud",
            Self::Relay => "relay",
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct RelayDeployConfig {
    pub self_signed_tls: bool,
    pub disable_ipv6: bool,
    pub www_folder: RelayWwwFolder,
    pub privacy_mail: Option<String>,
    pub privacy_postal: Option<String>,
    pub privacy_pdo: Option<String>,
    pub privacy_supervisor: Option<String>,
    pub iroh_relay: Option<String>,
    pub max_user_send_per_minute: Option<String>,
    pub max_user_send_burst_size: Option<String>,
    pub max_mailbox_size: Option<String>,
    pub max_message_size: Option<String>,
    pub delete_mails_after: Option<String>,
    pub delete_large_after: Option<String>,
    pub delete_inactive_users_after: Option<String>,
    pub username_min_length: Option<String>,
    pub username_max_length: Option<String>,
    pub password_min_length: Option<String>,
    pub mtail_address: Option<String>,
    pub imap_rawlog: bool,
    pub imap_compress: bool,
}

fn push_optional_ini(patches: &mut Vec<String>, key: &str, value: Option<&str>) {
    if let Some(value) = value.map(str::trim).filter(|value| !value.is_empty()) {
        patches.push(format!("set_ini {key} {}", shell_single_quote(value)));
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Default)]
pub enum RelayWwwFolder {
    #[default]
    Default,
    Disabled,
}

impl RelayWwwFolder {
    pub fn parse(value: &str) -> Self {
        match value.trim().to_lowercase().as_str() {
            "disabled" => Self::Disabled,
            _ => Self::Default,
        }
    }
}

#[derive(Debug, Clone)]
pub struct DeployInstallOptions {
    pub app: DeployApp,
    pub ipv4: String,
    pub use_domain: bool,
    pub app_domain: Option<String>,
    pub acme_email: String,
    pub lang: String,
    pub bedrud_download_url: Option<String>,
    pub relay_config: RelayDeployConfig,
}

pub fn relay_self_signed_domain(domain: &str) -> String {
    let domain = domain.trim();
    if domain.is_empty() || domain.starts_with('_') {
        return domain.to_string();
    }
    match domain.split_once('.') {
        Some((first, rest)) => format!("_{first}.{rest}"),
        None => format!("_{domain}"),
    }
}

pub fn relay_mail_domain(opts: &DeployInstallOptions) -> String {
    if opts.use_domain {
        let domain = opts
            .app_domain
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or(opts.ipv4.as_str());
        if opts.relay_config.self_signed_tls {
            relay_self_signed_domain(domain)
        } else {
            domain.to_string()
        }
    } else {
        opts.ipv4.clone()
    }
}

pub(crate) fn shell_single_quote(value: &str) -> String {
    format!("'{}'", value.replace('\'', "'\\''"))
}

pub fn build_install_script(opts: &DeployInstallOptions) -> String {
    match opts.app {
        DeployApp::Madmail => build_madmail_script(opts),
        DeployApp::Bedrud => build_bedrud_script(opts),
        DeployApp::Relay => build_relay_script(opts),
    }
}

fn build_madmail_script(opts: &DeployInstallOptions) -> String {
    let email = shell_single_quote(&opts.acme_email);
    let lang = shell_single_quote(&opts.lang);
    let install_cmd = if opts.use_domain {
        let domain = shell_single_quote(
            opts.app_domain
                .as_deref()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or(&opts.ipv4),
        );
        format!(
            "sudo ./madmail install --simple --domain {domain} --acme-email {email} --lang {lang}"
        )
    } else {
        let ip = shell_single_quote(&opts.ipv4);
        format!(
            "sudo ./madmail install --simple --ip {ip} --auto-ip-cert --acme-email {email} --lang {lang}"
        )
    };

    format!(
        r#"set -euo pipefail
cd /tmp
ARCH=$(uname -m | sed 's/x86_64/amd64/;s/aarch64/arm64/')
curl -fsSL "https://github.com/themadorg/madmail/releases/latest/download/madmail-linux-${{ARCH}}" -o madmail
chmod +x madmail
{install_cmd}
sudo systemctl enable madmail
sudo systemctl start madmail
sudo madmail admin-web enable || true
echo "===SELFOS_DEPLOY_DONE==="
"#
    )
}

fn build_bedrud_script(opts: &DeployInstallOptions) -> String {
    let download_url = shell_single_quote(opts.bedrud_download_url.as_deref().unwrap_or(
        "https://github.com/themadorg/bedrud/releases/download/pr-26/bedrud_linux_amd64.tar.xz",
    ));
    let install_cmd = if opts.use_domain {
        let domain = shell_single_quote(
            opts.app_domain
                .as_deref()
                .filter(|value| !value.trim().is_empty())
                .unwrap_or(&opts.ipv4),
        );
        let email = shell_single_quote(&opts.acme_email);
        format!("sudo bedrud install --tls --domain {domain} --email {email}")
    } else {
        let ip = shell_single_quote(&opts.ipv4);
        format!("sudo bedrud install --tls --ip {ip}")
    };

    format!(
        r#"set -euo pipefail
cd /tmp
curl -fsSL -o bedrud.tar.xz {download_url}
tar -xJf bedrud.tar.xz
chmod +x bedrud
sudo mv bedrud /usr/local/bin/bedrud
{install_cmd}
if command -v setcap >/dev/null 2>&1; then
  sudo setcap cap_net_bind_service=+ep /usr/local/bin/bedrud || true
fi
if [ -f /etc/bedrud/key.pem ]; then
  sudo chown bedrud:bedrud /etc/bedrud/key.pem /etc/bedrud/cert.pem
  sudo chmod 640 /etc/bedrud/key.pem
fi
if [ -f /etc/systemd/system/bedrud.service ]; then
  sudo sed -i '/NoNewPrivileges=true/d' /etc/systemd/system/bedrud.service
  sudo systemctl daemon-reload
  sudo systemctl restart bedrud livekit
fi
echo "===SELFOS_DEPLOY_DONE==="
"#
    )
}

fn build_relay_ini_patch(opts: &DeployInstallOptions) -> String {
    let config = &opts.relay_config;
    let mut patches = Vec::new();

    if opts.use_domain && !config.self_signed_tls {
        let email = shell_single_quote(&opts.acme_email);
        patches.push(format!("set_ini acme_email {email}"));
    }
    if config.disable_ipv6 {
        patches.push("set_ini disable_ipv6 True".to_string());
    }
    if config.www_folder == RelayWwwFolder::Disabled {
        patches.push("set_ini www_folder disabled".to_string());
    }
    push_optional_ini(&mut patches, "privacy_mail", config.privacy_mail.as_deref());
    push_optional_ini(
        &mut patches,
        "privacy_postal",
        config.privacy_postal.as_deref(),
    );
    push_optional_ini(&mut patches, "privacy_pdo", config.privacy_pdo.as_deref());
    push_optional_ini(
        &mut patches,
        "privacy_supervisor",
        config.privacy_supervisor.as_deref(),
    );
    push_optional_ini(&mut patches, "iroh_relay", config.iroh_relay.as_deref());
    push_optional_ini(
        &mut patches,
        "max_user_send_per_minute",
        config.max_user_send_per_minute.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "max_user_send_burst_size",
        config.max_user_send_burst_size.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "max_mailbox_size",
        config.max_mailbox_size.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "max_message_size",
        config.max_message_size.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "delete_mails_after",
        config.delete_mails_after.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "delete_large_after",
        config.delete_large_after.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "delete_inactive_users_after",
        config.delete_inactive_users_after.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "username_min_length",
        config.username_min_length.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "username_max_length",
        config.username_max_length.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "password_min_length",
        config.password_min_length.as_deref(),
    );
    push_optional_ini(
        &mut patches,
        "mtail_address",
        config.mtail_address.as_deref(),
    );
    if config.imap_rawlog {
        patches.push("set_ini imap_rawlog true".to_string());
    }
    if config.imap_compress {
        patches.push("set_ini imap_compress true".to_string());
    }

    if patches.is_empty() {
        return String::new();
    }

    let joined = patches.join("\n");
    format!(
        r#"set_ini() {{
  local key="$1"
  local value="$2"
  if grep -q "^#${{key}} =" chatmail.ini; then
    sed -i "s/^#${{key}} =.*/${{key}} = ${{value}}/" chatmail.ini
  elif grep -q "^${{key}} =" chatmail.ini; then
    sed -i "s/^${{key}} =.*/${{key}} = ${{value}}/" chatmail.ini
  else
    printf '%s = %s\n' "$key" "$value" >> chatmail.ini
  fi
}}
{joined}
"#
    )
}

fn build_relay_script(opts: &DeployInstallOptions) -> String {
    let init_target = shell_single_quote(&relay_mail_domain(opts));
    let ini_patch = build_relay_ini_patch(opts);

    format!(
        r#"set -euo pipefail
export DEBIAN_FRONTEND=noninteractive

if ! grep -q 'VERSION_ID="12"' /etc/os-release 2>/dev/null; then
  echo "chatmail relay requires Debian 12 (bookworm); found $(. /etc/os-release; echo "$PRETTY_NAME")" >&2
  exit 1
fi

apt-get update -qq
apt-get install -y -qq python3-dev python3-venv gcc git rsync ca-certificates

RELAY_DIR=/opt/chatmail-relay
if [ -d "$RELAY_DIR/.git" ]; then
  git -C "$RELAY_DIR" pull --ff-only
else
  rm -rf "$RELAY_DIR"
  git clone --depth 1 https://github.com/chatmail/relay.git "$RELAY_DIR"
fi
cd "$RELAY_DIR"

./scripts/initenv.sh
./scripts/cmdeploy init {init_target} --force
{ini_patch}./scripts/cmdeploy run --ssh-host localhost
echo "===SELFOS_DEPLOY_DONE==="
"#
    )
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn madmail_domain_script_includes_install_flags() {
        let script = build_madmail_script(&DeployInstallOptions {
            app: DeployApp::Madmail,
            ipv4: "1.2.3.4".into(),
            use_domain: true,
            app_domain: Some("mail.example.org".into()),
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig::default(),
        });
        assert!(script.contains("madmail-linux-"));
        assert!(script.contains("--domain 'mail.example.org'"));
        assert!(script.contains("systemctl enable madmail"));
        assert!(script.contains("madmail admin-web enable"));
    }

    #[test]
    fn bedrud_ip_script_uses_tls_ip() {
        let script = build_bedrud_script(&DeployInstallOptions {
            app: DeployApp::Bedrud,
            ipv4: "5.6.7.8".into(),
            use_domain: false,
            app_domain: None,
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: Some("https://example.com/bedrud_linux_amd64.tar.xz".into()),
            relay_config: RelayDeployConfig::default(),
        });
        assert!(script.contains("example.com/bedrud_linux_amd64.tar.xz"));
        assert!(script.contains("--ip '5.6.7.8'"));
        assert!(script.contains("/usr/local/bin/bedrud"));
    }

    #[test]
    fn relay_domain_script_clones_repo_and_runs_cmdeploy() {
        let script = build_relay_script(&DeployInstallOptions {
            app: DeployApp::Relay,
            ipv4: "1.2.3.4".into(),
            use_domain: true,
            app_domain: Some("chat.example.org".into()),
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig::default(),
        });
        assert!(script.contains(r#"VERSION_ID="12""#));

        assert!(script.contains("git clone --depth 1 https://github.com/chatmail/relay.git"));
        assert!(script.contains("./scripts/initenv.sh"));
        assert!(script.contains("cmdeploy init 'chat.example.org'"));
        assert!(script.contains("set_ini acme_email 'admin@example.com'"));
        assert!(script.contains("cmdeploy run --ssh-host localhost"));
    }

    #[test]
    fn relay_ip_script_uses_ipv4_init_target() {
        let script = build_relay_script(&DeployInstallOptions {
            app: DeployApp::Relay,
            ipv4: "5.6.7.8".into(),
            use_domain: false,
            app_domain: None,
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig::default(),
        });
        assert!(script.contains("cmdeploy init '5.6.7.8'"));
        assert!(!script.contains("set_ini acme_email"));
    }

    #[test]
    fn relay_self_signed_domain_prefixes_first_label() {
        assert_eq!(
            relay_self_signed_domain("chat.example.org"),
            "_chat.example.org"
        );
        assert_eq!(
            relay_mail_domain(&DeployInstallOptions {
                app: DeployApp::Relay,
                ipv4: "1.2.3.4".into(),
                use_domain: true,
                app_domain: Some("chat.example.org".into()),
                acme_email: "admin@example.com".into(),
                lang: "en".into(),
                bedrud_download_url: None,
                relay_config: RelayDeployConfig {
                    self_signed_tls: true,
                    ..RelayDeployConfig::default()
                },
            }),
            "_chat.example.org"
        );
    }

    #[test]
    fn relay_config_patch_sets_privacy_and_www_folder() {
        let script = build_relay_script(&DeployInstallOptions {
            app: DeployApp::Relay,
            ipv4: "1.2.3.4".into(),
            use_domain: true,
            app_domain: Some("chat.example.org".into()),
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig {
                www_folder: RelayWwwFolder::Disabled,
                privacy_mail: Some("privacy@example.org".into()),
                ..RelayDeployConfig::default()
            },
        });
        assert!(script.contains("set_ini www_folder disabled"));
        assert!(script.contains("set_ini privacy_mail 'privacy@example.org'"));
    }

    #[test]
    fn relay_config_patch_sets_limits_and_debug_flags() {
        let script = build_relay_script(&DeployInstallOptions {
            app: DeployApp::Relay,
            ipv4: "1.2.3.4".into(),
            use_domain: true,
            app_domain: Some("chat.example.org".into()),
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig {
                max_user_send_per_minute: Some("30".into()),
                mtail_address: Some("192.168.1.10".into()),
                imap_rawlog: true,
                imap_compress: true,
                ..RelayDeployConfig::default()
            },
        });
        assert!(script.contains("set_ini max_user_send_per_minute '30'"));
        assert!(script.contains("set_ini mtail_address '192.168.1.10'"));
        assert!(script.contains("set_ini imap_rawlog true"));
        assert!(script.contains("set_ini imap_compress true"));
    }

    #[test]
    fn relay_empty_iroh_relay_is_not_patched() {
        let script = build_relay_script(&DeployInstallOptions {
            app: DeployApp::Relay,
            ipv4: "1.2.3.4".into(),
            use_domain: true,
            app_domain: Some("chat.example.org".into()),
            acme_email: "admin@example.com".into(),
            lang: "en".into(),
            bedrud_download_url: None,
            relay_config: RelayDeployConfig {
                iroh_relay: None,
                ..RelayDeployConfig::default()
            },
        });
        assert!(!script.contains("set_ini iroh_relay"));
    }
}
