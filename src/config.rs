use std::env;

/// Runtime configuration loaded from environment variables.
///
/// Default bind is **loopback only** (`127.0.0.1`) so the app stays local.
/// Set `HOST=0.0.0.0` only if you intentionally want LAN access (TUI shows a big warning).
#[derive(Debug, Clone)]
pub struct Config {
    pub database_url: String,
    pub host: String,
    pub port: u16,
}

impl Config {
    pub fn from_env() -> Self {
        Self {
            database_url: env::var("DATABASE_URL")
                .unwrap_or_else(|_| "sqlite:selfos.db".to_owned()),
            host: env::var("HOST").unwrap_or_else(|_| "127.0.0.1".to_owned()),
            port: env::var("PORT")
                .ok()
                .and_then(|value| value.parse().ok())
                .unwrap_or(3000),
        }
    }

    /// True when the listen address is not loopback (e.g. `0.0.0.0` = all interfaces).
    pub fn is_network_exposed(&self) -> bool {
        is_network_exposed_host(&self.host)
    }
}

/// Non-loopback bind hosts (reachable from other machines on the network).
pub fn is_network_exposed_host(host: &str) -> bool {
    let h = host.trim().to_ascii_lowercase();
    match h.as_str() {
        "" | "0.0.0.0" | "::" | "[::]" => true,
        "127.0.0.1" | "localhost" | "::1" | "[::1]" => false,
        _ => {
            // 127.0.0.0/8 is loopback
            if h.starts_with("127.") {
                let ok = h
                    .split('.')
                    .all(|p| p.parse::<u8>().is_ok());
                return !ok;
            }
            // Any other interface address is treated as network-exposed.
            true
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn loopback_is_local() {
        assert!(!is_network_exposed_host("127.0.0.1"));
        assert!(!is_network_exposed_host("localhost"));
        assert!(!is_network_exposed_host("::1"));
        assert!(!is_network_exposed_host("127.0.0.5"));
    }

    #[test]
    fn wildcard_and_lan_are_exposed() {
        assert!(is_network_exposed_host("0.0.0.0"));
        assert!(is_network_exposed_host("::"));
        assert!(is_network_exposed_host("192.168.1.6"));
    }
}
