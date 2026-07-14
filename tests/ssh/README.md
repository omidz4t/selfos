# SSH test server

Docker image for local SSH terminal and **Sync from server** introspect testing.

## Start

```bash
make ssh-test
```

Builds `selfos/test-ssh-server:latest` and maps **localhost:2222** → container SSH.

| | |
|-|-|
| User | `root` |
| Password | `root` |
| DB record | `test-server-docker` (via `scripts/ensure_test_ssh_server.py`) |

## What the container provides

| Feature | Purpose |
|---------|---------|
| OpenSSH | Terminal testing (`/ssh`, Quick connect) |
| `/usr/local/bin/systemctl` shim | Fake `list-units --type=service` output for introspect |
| `python3 -m http.server` on 80, 8080 | Open ports for service discovery |
| Ubuntu 22.04 `/etc/os-release` | OS name/version in introspect |

### Mock systemd services

| Unit | State | Notes |
|------|-------|-------|
| `ssh.service` | active | SSH daemon |
| `selfos-backend.service` | active | Mock API |
| `selfos-frontend.service` | active | Mock UI |
| `nginx.service` | active | Mock web server |
| `redis-server.service` | active | Mock cache |
| `cron.service` | active | Mock cron |
| `postgresql.service` | inactive | Mock database |
| `docker.service` | inactive | Mock docker |
| `fail2ban.service` | inactive | Mock fail2ban |
| `systemd-resolved.service` | active | Mock resolver |

After **Sync from server** on the `test-server-docker` record, expect systemd units and discovered services on ports 22, 80, 8080.

## Stop

```bash
make ssh-test-down
```

## Rebuild after Dockerfile changes

```bash
docker compose -f tests/ssh/docker-compose.yml build --no-cache
make ssh-test
```