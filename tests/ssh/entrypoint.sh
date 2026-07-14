#!/bin/bash
set -euo pipefail

# Listeners for introspect port discovery (22 = sshd below).
python3 -m http.server 80 --bind 0.0.0.0 >/var/log/selfos-http-80.log 2>&1 &
python3 -m http.server 8080 --bind 0.0.0.0 >/var/log/selfos-http-8080.log 2>&1 &

exec /usr/sbin/sshd -D -e