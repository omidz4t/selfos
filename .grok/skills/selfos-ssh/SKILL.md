---
name: selfos-ssh
description: >
  Implement and debug the SelfOS browser SSH terminal: WebSocket PTY, session tabs,
  server picker, reconnect/rename, and test docker server. Use for SSH terminal UI,
  session API, WebSocket protocol, xterm integration, or "ssh tab", "terminal",
  "quick connect". Triggers: /selfos-ssh, ssh session, websocket ssh, xterm.
---

# SelfOS SSH Terminal

Browser SSH with persistent tabs. Full docs: `docs/ssh.md`.

## Quick map

| Layer | Location |
|-------|----------|
| REST sessions | `src/ssh/api.rs` → `/api/v1/ssh-sessions` |
| WebSocket | `src/ssh/handler.rs` → `/ws/ssh`, `/ws/ssh/{id}` |
| PTY runtime | `src/ssh/runtime.rs`, `manager.rs`, `attach.rs` |
| One-shot exec | `src/ssh/exec.rs` (also used by server introspect) |
| Protocol types | `src/ssh/protocol.rs` |
| Session provider | `frontend/src/hooks/use-ssh-sessions.tsx` |
| WS client | `frontend/src/lib/ssh-connection.ts` |
| xterm view | `frontend/src/components/ssh-terminal-view.tsx` |
| Tab bar | `frontend/src/components/ssh-terminal-tabs.tsx` |
| Workspace | `frontend/src/components/ssh-terminal-workspace.tsx` |
| Routes | `frontend/src/routes/ssh/` |

## Dev & test

```bash
make ssh-test        # docker SSH :2222 + DB record (root/root)
make ssh-test-down
make dev             # frontend proxies /ws → backend
```

## Implementation rules

1. **Keep sessions alive across routes** — terminals mount in `SshTerminalWorkspace`, not per-route unmount.
2. **Tab = route** — `/ssh/$sessionId`; switching tabs navigates, does not disconnect.
3. **Rename** — `PUT/PATCH /api/v1/ssh-sessions/{id}` with `{ label }`; double-click tab in UI.
4. **Reconnect** — `ssh-connection.ts` `reconnect()` + `subscribeReset()`; right-click tab menu.
5. **New connection** — `POST /api/v1/ssh-sessions` then WS to `/ws/ssh/{id}` or `/ws/ssh` with config.
6. **Server records** — build config via `lib/ssh-ws.ts` (`serverSshConfig`, `SSH_TEST_DOCKER`).

## WebSocket message shapes

Client: `{ type: "stdin", data }`, `{ type: "resize", cols, rows }`, `{ type: "close" }`

Server: `{ type: "session", … }`, `{ type: "stdout", data }`, `{ type: "stderr", data }`, `{ type: "history", chunks }`, `{ type: "error", message }`, `{ type: "closed" }`

## Common tasks

| Task | Touch |
|------|-------|
| Tab UI styling | `ssh-terminal-tabs.tsx` |
| Terminal sizing | `ssh-terminal-view.tsx` (fit addon), resize on layout |
| Copy from terminal | `ssh-terminal-view.tsx` context menu / selection |
| Open from server page | `entity-detail-page.tsx`, `use-open-ssh-session.ts` |
| Picker list | `ssh-server-picker.tsx` |
| Stop all dev processes | `make dev-stop-all` |

## Verify

```bash
cargo test && cargo clippy -- -D warnings
cd frontend && bun run build
# Manual: make dev → /ssh → connect test server
```