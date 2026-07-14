#!/bin/sh
# Minimal systemctl shim for SelfOS server introspect testing.
# Implements: systemctl list-units --type=service --all --plain --no-legend

set -eu

is_list_service_units() {
  case " $* " in
    *" list-units "*) ;;
    *) return 1 ;;
  esac
  case " $* " in
    *" --type=service "*) return 0 ;;
    *" --type service "*) return 0 ;;
    *) return 1 ;;
  esac
}

if is_list_service_units "$@"; then
  cat <<'EOF'
ssh.service                         loaded active running   OpenBSD Secure Shell server
selfos-backend.service              loaded active running   SelfOS Rust API (mock)
selfos-frontend.service             loaded active running   SelfOS React Admin UI (mock)
nginx.service                       loaded active running   SelfOS Test Web Server
redis-server.service                loaded active running   Advanced key-value store
cron.service                        loaded active running   Regular background program processing daemon
postgresql.service                  loaded inactive dead    PostgreSQL Database Server
docker.service                      loaded inactive dead    Docker Application Container Engine
fail2ban.service                    loaded inactive dead    Fail2Ban Service
systemd-resolved.service            loaded active running   Network Name Resolution
EOF
  exit 0
fi

echo "systemctl: unsupported invocation in test container: $*" >&2
exit 1