# SSH Terminal

Browser-based SSH terminal with persistent tabs, WebSocket PTY streaming, and server picker integration.

**Last updated:** 2026-06-27

## User-facing features

- **Route:** `/ssh` (picker) and `/ssh/$sessionId` (active tab)
- **Tabs:** Chrome-style chips; double-click to rename; right-click → Close / Reconnect
- **Persistence:** Sessions survive route changes via `SshSessionsProvider` + backend session store
- **Server integration:** Connect from server detail page (SSH / Quick connect buttons)
- **Test server:** `make ssh-test` starts docker SSH on `:2222` with DB record

## Backend (`src/ssh/`)

| File | Role |
|------|------|
| `api.rs` | REST session CRUD |
| `handler.rs` | WebSocket upgrade handlers |
| `manager.rs` | Session lifecycle, attach/detach |
| `store.rs` | In-memory + DB session persistence |
| `runtime.rs` | PTY process management |
| `attach.rs` | Reattach to running session |
| `exec.rs` | One-shot SSH command execution (used by introspect) |
| `protocol.rs` | WS message types, `SshConnectConfig` |

### REST API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/api/v1/ssh-sessions` | List sessions |
| POST | `/api/v1/ssh-sessions` | Create session metadata |
| GET | `/api/v1/ssh-sessions/{id}` | Get session |
| PUT/PATCH | `/api/v1/ssh-sessions/{id}` | Rename (`label`) |
| DELETE | `/api/v1/ssh-sessions/{id}` | Disconnect + remove |

### WebSocket

| Path | Use |
|------|-----|
| `GET /ws/ssh` | New connection (client sends `SshConnectConfig` as first message) |
| `GET /ws/ssh/{session_id}` | Attach to existing session |

#### Client → server messages

```json
{ "type": "stdin", "data": "ls\n" }
{ "type": "resize", "cols": 120, "rows": 40 }
{ "type": "close" }
```

#### Server → client messages

```json
{ "type": "session", "id": "…", "status": "connected", "label": "…", "host": "…", "port": 22, "username": "root" }
{ "type": "history", "chunks": [{ "stream": "stdout", "data": "…" }] }
{ "type": "stdout", "data": "…" }
{ "type": "stderr", "data": "…" }
{ "type": "error", "message": "…" }
{ "type": "closed" }
```

## Frontend

| File | Role |
|------|------|
| `hooks/use-ssh-sessions.tsx` | Session list state, open/reconnect/close |
| `lib/ssh-connection.ts` | WebSocket client, xterm bridge |
| `lib/ssh-sessions-api.ts` | REST wrappers |
| `lib/ssh-ws.ts` | Config builders from server records |
| `hooks/use-open-ssh-session.ts` | Navigate to `/ssh/$sessionId` |
| `components/ssh-terminal-view.tsx` | xterm + fit addon |
| `components/ssh-terminal-tabs.tsx` | Tab bar UI |
| `components/ssh-terminal-workspace.tsx` | Mount all terminals (hidden when inactive) |
| `components/ssh-server-picker.tsx` | Pick server to connect |

### Connection flow

1. User picks server or clicks SSH on server detail page.
2. Frontend creates session via `POST /api/v1/ssh-sessions`.
3. Opens WebSocket to `/ws/ssh/{id}` or `/ws/ssh` with config.
4. xterm renders stdout/stdin; resize events sent on container change.
5. Tab switch only changes route — workspace keeps WS connections alive.

## Test server

Custom image at `tests/ssh/` (Ubuntu 22.04 + mock systemd + HTTP listeners on 80/8080).

```bash
make ssh-test        # build image + start on :2222 + DB record
make ssh-test-down   # stop container
```

| | |
|-|-|
| Credentials | `root` / `root` |
| Image | `selfos/test-ssh-server:latest` |
| Introspect | Fake `systemctl list-units` with 10 mock services |

Use **Sync from server** on the `test-server-docker` record to verify introspect. See `tests/ssh/README.md`.

## Related

Server introspect reuses `ssh/exec.rs` for one-shot remote commands. See [api.md](./api.md#ssh-sessions).