//! Shared helpers for SSH WebSocket integration tests.

pub const SSH_IMAGE_NAME: &str = "rastasheep/ubuntu-sshd";
pub const SSH_IMAGE_TAG: &str = "18.04";
pub const SSH_USERNAME: &str = "root";
pub const SSH_PASSWORD: &str = "root";
pub const COMPOSE_PORT: u16 = 2222;

pub fn docker_available() -> bool {
    std::process::Command::new("docker")
        .arg("info")
        .stdout(std::process::Stdio::null())
        .stderr(std::process::Stdio::null())
        .status()
        .map(|status| status.success())
        .unwrap_or(false)
}

pub fn compose_ssh_port() -> Option<u16> {
    if !docker_available() {
        return None;
    }

    let output = std::process::Command::new("docker")
        .args([
            "compose",
            "-f",
            "tests/ssh/docker-compose.yml",
            "ps",
            "--status",
            "running",
            "--format",
            "{{.Ports}}",
        ])
        .output()
        .ok()?;

    if !output.status.success() {
        return None;
    }

    let ports = String::from_utf8_lossy(&output.stdout);
    ports
        .contains(&format!(":{COMPOSE_PORT}->"))
        .then_some(COMPOSE_PORT)
}
