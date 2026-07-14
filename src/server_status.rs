//! Canonical lifecycle states for infrastructure servers.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{AppError, AppResult};

pub const ACTIVE: &str = "active";
pub const SHUTDOWN: &str = "shutdown";
pub const INACTIVE: &str = "inactive";
pub const DELETED: &str = "deleted";
pub const PROVISIONING: &str = "provisioning";

pub const ALL: &[&str] = &[ACTIVE, SHUTDOWN, INACTIVE, DELETED, PROVISIONING];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum ServerStatus {
    Active,
    Shutdown,
    Inactive,
    Deleted,
    Provisioning,
}

pub fn normalize(status: &str) -> String {
    match status.trim().to_lowercase().as_str() {
        "" => INACTIVE.to_string(),
        s if ALL.contains(&s) => s.to_string(),
        "offline" | "stopped" => SHUTDOWN.to_string(),
        "running" => ACTIVE.to_string(),
        "unknown" | "suspended" | "decommissioned" => INACTIVE.to_string(),
        "shutting_down" | "rebooting" | "booting" | "migrating" | "rebuilding" | "cloning"
        | "restoring" => PROVISIONING.to_string(),
        other => other.to_string(),
    }
}

pub fn validate(status: &str) -> AppResult<()> {
    let normalized = normalize(status);
    if ALL.contains(&normalized.as_str()) {
        Ok(())
    } else {
        Err(AppError::BadRequest(format!(
            "invalid server status `{status}` (expected one of: {})",
            ALL.join(", ")
        )))
    }
}

pub fn validated(status: &str) -> AppResult<String> {
    let normalized = normalize(status);
    validate(&normalized)?;
    Ok(normalized)
}

pub fn from_hetzner(hetzner_status: &str) -> String {
    let normalized = hetzner_status.trim().to_lowercase();
    if ALL.contains(&normalized.as_str()) {
        return normalized;
    }

    match normalized.as_str() {
        "running" => ACTIVE.to_string(),
        "off" => SHUTDOWN.to_string(),
        "initializing" | "starting" | "stopping" | "migrating" | "rebuilding" => {
            PROVISIONING.to_string()
        }
        "deleting" => DELETED.to_string(),
        "unknown" => INACTIVE.to_string(),
        _ => INACTIVE.to_string(),
    }
}

pub fn from_ovh(ovh_status: &str) -> String {
    let normalized = ovh_status.trim().to_lowercase();
    if ALL.contains(&normalized.as_str()) {
        return normalized;
    }

    match normalized.as_str() {
        "running" | "ok" => ACTIVE.to_string(),
        "stopped" | "stop" => SHUTDOWN.to_string(),
        "installing" | "rebooting" | "migrating" | "maintenance" => PROVISIONING.to_string(),
        "expired" | "toinstall" => INACTIVE.to_string(),
        _ => INACTIVE.to_string(),
    }
}

pub fn from_azure(azure_status: &str) -> String {
    let normalized = azure_status.trim().to_lowercase();
    if ALL.contains(&normalized.as_str()) {
        return normalized;
    }

    match normalized.as_str() {
        "running" | "started" => ACTIVE.to_string(),
        "stopped" | "deallocated" | "deallocating" | "stop" => SHUTDOWN.to_string(),
        "starting" | "stopping" | "creating" | "updating" | "deleting" => PROVISIONING.to_string(),
        "deleted" => DELETED.to_string(),
        "unknown" | "failed" => INACTIVE.to_string(),
        value if value.starts_with("powerstate/") => {
            from_azure(value.trim_start_matches("powerstate/"))
        }
        _ => INACTIVE.to_string(),
    }
}

pub fn from_arvan(arvan_status: &str) -> String {
    let normalized = arvan_status.trim().to_lowercase();
    if ALL.contains(&normalized.as_str()) {
        return normalized;
    }

    match normalized.as_str() {
        "active" | "running" | "ok" => ACTIVE.to_string(),
        "shutoff" | "stopped" | "stop" | "powered_off" | "suspended" => SHUTDOWN.to_string(),
        "build" | "rebuild" | "reboot" | "hard_reboot" | "migrating" | "resizing"
        | "rebuilding" | "restoring" => PROVISIONING.to_string(),
        "error" | "unknown" => INACTIVE.to_string(),
        "deleted" => DELETED.to_string(),
        _ => INACTIVE.to_string(),
    }
}

pub fn from_linode(linode_status: &str) -> String {
    let normalized = linode_status.trim().to_lowercase();
    if ALL.contains(&normalized.as_str()) {
        return normalized;
    }

    match normalized.as_str() {
        "running" => ACTIVE.to_string(),
        "offline" | "stopped" | "shutting_down" => SHUTDOWN.to_string(),
        "provisioning" | "booting" | "rebooting" | "migrating" | "rebuilding" | "cloning"
        | "restoring" => PROVISIONING.to_string(),
        _ => INACTIVE.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use super::{
        from_azure, from_linode, validate, validated, ACTIVE, DELETED, INACTIVE, PROVISIONING,
        SHUTDOWN,
    };

    #[test]
    fn validates_canonical_statuses() {
        for status in [ACTIVE, SHUTDOWN, INACTIVE, DELETED, PROVISIONING] {
            assert!(validate(status).is_ok());
        }
    }

    #[test]
    fn normalizes_legacy_values() {
        assert_eq!(validated("offline").unwrap(), SHUTDOWN);
        assert_eq!(validated("suspended").unwrap(), INACTIVE);
    }

    #[test]
    fn rejects_unknown_status() {
        assert!(validate("exploded").is_err());
    }

    #[test]
    fn maps_azure_running_to_active() {
        assert_eq!(from_azure("running"), ACTIVE);
        assert_eq!(from_azure("PowerState/running"), ACTIVE);
    }

    #[test]
    fn maps_azure_stopped_to_shutdown() {
        assert_eq!(from_azure("stopped"), SHUTDOWN);
        assert_eq!(from_azure("deallocated"), SHUTDOWN);
    }

    #[test]
    fn maps_linode_running_to_active() {
        assert_eq!(from_linode("running"), ACTIVE);
    }

    #[test]
    fn maps_linode_offline_to_shutdown() {
        assert_eq!(from_linode("offline"), SHUTDOWN);
    }

    #[test]
    fn maps_linode_booting_to_provisioning() {
        assert_eq!(from_linode("booting"), PROVISIONING);
    }

    #[test]
    fn from_linode_passes_through_canonical_status() {
        assert_eq!(from_linode(ACTIVE), ACTIVE);
        assert_eq!(from_linode(SHUTDOWN), SHUTDOWN);
    }
}
