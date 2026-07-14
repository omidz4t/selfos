.PHONY: help install deps frontend-build-embedded run run-tui run-headless run-no-api dev dev-demo wasm-demo-build dev-demo-wasm demo-pages-build dev-stop-all backend frontend build test clippy fmt check clean generate verify seed ssh-test ssh-test-docker ssh-test-down mcp mcp-install mcp-test mcp-smoke
BACKEND_PORT ?= 8070
FRONTEND_PORT ?= 8071
MCP_PORT ?= 8072
DATABASE_URL ?= sqlite:selfos.db
# Local-only by default (loopback). Use HOST=0.0.0.0 only if you need LAN access.
HOST ?= 127.0.0.1
PREFIX ?= $(HOME)/.local

help:
	@echo "SelfOS — common commands"
	@echo ""
	@echo "  make deps          Install backend + frontend + MCP dependencies"
	@echo "  make install       Build UI + install selfos-backend (embedded UI) to $(PREFIX)/bin"
	@echo "  make dev           Start backend + frontend + local MCP + SSH test docker"
	@echo "  make dev-demo      Frontend only — IndexedDB fake API (no Rust/MCP/SSH)"
	@echo "  make dev-demo-wasm Frontend demo via Rust WASM core (builds WASM first)"
	@echo "  make wasm-demo-build  Compile selfos-demo-core → frontend/src/demo/wasm-pkg/"
	@echo "  make demo-pages-build  Static WASM demo SPA (GitHub Pages artifact under frontend/dist/client)"
	@echo "  make dev-stop-all  Stop backend, frontend, MCP, and SSH test docker"
	@echo "  make run           Run backend only (TUI if TTY; a/Space toggles API)"
	@echo "  make run-tui       Run backend with ratatui dashboard (preview standalone UI)"
	@echo "  make run-headless  Run backend without TUI (log to stderr)"
	@echo "  make run-no-api    TUI with API started off (press a to enable)"
	@echo "  make frontend      Run frontend dev server only"
	@echo "  make build         Build backend (release) + frontend"
	@echo "  make test          Run backend tests"
	@echo "  make clippy        Run clippy with warnings denied"
	@echo "  make fmt           Format Rust code"
	@echo "  make check         fmt + clippy + test + verify schema"
	@echo "  make generate      Regenerate entity modules from schema"
	@echo "  make verify        Check schema/API parity"
	@echo "  make seed          Bulk-seed database with Faker data (SCALE=1 FRESH=0)"
	@echo "  make seed-colors   Backfill pastel colors on projects missing color"
	@echo "  make ssh-test      Start test-server-docker on :2222 and seed DB record"
	@echo "  make arvan-import  Import/sync Arvan account from ARVAN_API_KEY in .env"
	@echo "  make ssh-test-down Stop dummy SSH docker server"
	@echo "  make mcp-install   Install SelfOS MCP server deps (mcp/)"
	@echo "  make mcp           Print local MCP config + probe health"
	@echo "  make mcp-http      Run MCP Streamable HTTP on 127.0.0.1:$(MCP_PORT) only"
	@echo "  make mcp-test      Run MCP package unit + integration tests"
	@echo "  make mcp-smoke     Full MCP protocol smoke (stdio client)"
	@echo "  make clean         Remove build artifacts"
	@echo ""
	@echo "URLs (default, local machine):"
	@echo "  API:        http://127.0.0.1:$(BACKEND_PORT)"
	@echo "  Swagger UI: http://localhost:$(BACKEND_PORT)/swagger-ui/"
	@echo "  Frontend:   http://localhost:$(FRONTEND_PORT) (dev) or same port as API when installed"
	@echo "  MCP HTTP:   http://127.0.0.1:$(MCP_PORT)/mcp  (started by make dev)"
	@echo "  MCP stdio:  bun run mcp/src/index.ts  (see mcp/mcp.dev.json)"

deps:
	cargo fetch
	cd frontend && bun install
	@test -d mcp && cd mcp && bun install || true

frontend-build-embedded:
	@test -d frontend/node_modules || { echo "Run: make deps"; exit 1; }
	cd frontend && bun run build

install: frontend-build-embedded
	cargo install --path . --force --root $(PREFIX) --features embed-frontend
	@echo "Installed selfos-backend (embedded UI) to $(PREFIX)/bin/selfos-backend"

run backend:
	DATABASE_URL=$(DATABASE_URL) HOST=$(HOST) PORT=$(BACKEND_PORT) cargo run

# Ratatui dashboard (how the installed standalone binary looks in a terminal)
run-tui:
	@echo "SelfOS TUI → http://127.0.0.1:$(BACKEND_PORT)"
	@echo "  q quit · m toggle MCP · f frontend · s SSH · Space toggle · 1 services · 2 logs"
	@echo "If the port is busy: make dev-stop-all"
	@# Clear headless flags so cargo run always opens the dashboard on a TTY
	env -u SELFOS_NO_TUI \
		DATABASE_URL=$(DATABASE_URL) HOST=$(HOST) PORT=$(BACKEND_PORT) \
		cargo run

# Headless (no ratatui) — useful for scripts / make dev
run-headless:
	DATABASE_URL=$(DATABASE_URL) HOST=$(HOST) PORT=$(BACKEND_PORT) SELFOS_NO_TUI=1 cargo run -- --no-tui

# TUI with HTTP API initially stopped (toggle with a / Space)
run-no-api:
	@echo "SelfOS TUI → API off until you press a  (port $(BACKEND_PORT) free)"
	env -u SELFOS_NO_TUI \
	DATABASE_URL=$(DATABASE_URL) HOST=$(HOST) PORT=$(BACKEND_PORT) \
	cargo run -- --no-api

frontend:
	cd frontend && FRONTEND_PORT=$(FRONTEND_PORT) BACKEND_URL=http://127.0.0.1:$(BACKEND_PORT) bun run dev

# Frontend-only showcase: REST via IndexedDB fake backend (see docs/demo-fake-backend.md).
dev-demo:
	@test -d frontend/node_modules || { echo "Run: make deps"; exit 1; }
	@echo "SelfOS DEMO mode → http://127.0.0.1:$(FRONTEND_PORT)"
	@echo "  VITE_SELFOS_DEMO=1  (IndexedDB — no API on :$(BACKEND_PORT))"
	@echo "  Reset data: banner button or window.__SELFOS_DEMO_RESET__()"
	cd frontend && \
		FRONTEND_PORT=$(FRONTEND_PORT) \
		SELFOS_DEMO=1 \
		VITE_SELFOS_DEMO=1 \
		bun run dev

# Build Rust WASM demo core → frontend/src/demo/wasm-pkg/ (importable by Vite).
WASM_DEMO_OUT := frontend/src/demo/wasm-pkg
WASM_DEMO_PKG := selfos-demo-core

wasm-demo-build:
	@command -v rustup >/dev/null || { echo "rustup required"; exit 1; }
	@rustup target list --installed | grep -q 'wasm32-unknown-unknown' || \
		rustup target add wasm32-unknown-unknown
	@echo "Building $(WASM_DEMO_PKG) (wasm32-unknown-unknown, release)…"
	cargo build -p $(WASM_DEMO_PKG) --release --target wasm32-unknown-unknown
	@WB_VER=$$(cargo tree -p $(WASM_DEMO_PKG) --prefix none -i wasm-bindgen 2>/dev/null | head -1 | sed -n 's/.*v\([0-9.]*\).*/\1/p'); \
	if [ -z "$$WB_VER" ]; then WB_VER=0.2.125; fi; \
	echo "wasm-bindgen crate version: $$WB_VER"; \
	if ! command -v wasm-bindgen >/dev/null || ! wasm-bindgen --version 2>/dev/null | grep -q "$$WB_VER"; then \
		echo "Installing wasm-bindgen-cli $$WB_VER…"; \
		cargo install wasm-bindgen-cli --version "$$WB_VER" --locked --force; \
	fi
	@mkdir -p $(WASM_DEMO_OUT)
	@rm -f $(WASM_DEMO_OUT)/selfos_demo_core.js $(WASM_DEMO_OUT)/selfos_demo_core_bg.wasm \
		$(WASM_DEMO_OUT)/selfos_demo_core_bg.wasm.d.ts $(WASM_DEMO_OUT)/selfos_demo_core.d.ts 2>/dev/null || true
	wasm-bindgen \
		target/wasm32-unknown-unknown/release/selfos_demo_core.wasm \
		--out-dir $(WASM_DEMO_OUT) \
		--target web \
		--no-typescript
	@echo "built=$$(date -u +%Y-%m-%dT%H:%M:%SZ)" > $(WASM_DEMO_OUT)/BUILD.txt
	@# Vite needs to treat the wasm-bindgen glue as a module under src/
	@echo "WASM demo artifacts → $(WASM_DEMO_OUT)/ (imported by frontend on boot)"
	@ls -la $(WASM_DEMO_OUT)/

# Build WASM core into src/, then run frontend with WASM demo mode.
dev-demo-wasm: wasm-demo-build
	@test -d frontend/node_modules || { echo "Run: make deps"; exit 1; }
	@test -f $(WASM_DEMO_OUT)/selfos_demo_core.js || { echo "WASM glue missing — wasm-demo-build failed"; exit 1; }
	@test -f $(WASM_DEMO_OUT)/selfos_demo_core_bg.wasm || { echo "WASM binary missing — wasm-demo-build failed"; exit 1; }
	@echo "SelfOS DEMO WASM → http://127.0.0.1:$(FRONTEND_PORT)"
	@echo "  VITE_SELFOS_DEMO=1 VITE_SELFOS_DEMO_WASM=1"
	@echo "  Core: wasm/selfos-demo-core → src/demo/wasm-pkg (loaded on app boot)"
	cd frontend && \
		FRONTEND_PORT=$(FRONTEND_PORT) \
		SELFOS_DEMO=1 \
		VITE_SELFOS_DEMO=1 \
		SELFOS_DEMO_WASM=1 \
		VITE_SELFOS_DEMO_WASM=1 \
		bun run dev

# Static SPA for GitHub Pages (or any static host).
# BASE_PATH=/repo-name/ for project pages; BASE_PATH=/ for user/org sites or custom domains.
# Output: frontend/dist/client/ (+ 404.html SPA fallback, .nojekyll).
demo-pages-build: wasm-demo-build
	@test -d frontend/node_modules || { echo "Run: make deps (or: cd frontend && bun install)"; exit 1; }
	@test -f $(WASM_DEMO_OUT)/selfos_demo_core.js || { echo "WASM glue missing — wasm-demo-build failed"; exit 1; }
	@test -f $(WASM_DEMO_OUT)/selfos_demo_core_bg.wasm || { echo "WASM binary missing — wasm-demo-build failed"; exit 1; }
	@echo "Building SelfOS WASM demo static site…"
	@echo "  BASE_PATH=$${BASE_PATH:-/}"
	@echo "  VITE_SELFOS_DEMO=1 VITE_SELFOS_DEMO_WASM=1"
	cd frontend && \
		SELFOS_DEMO=1 \
		VITE_SELFOS_DEMO=1 \
		SELFOS_DEMO_WASM=1 \
		VITE_SELFOS_DEMO_WASM=1 \
		BASE_PATH="$${BASE_PATH:-/}" \
		bun run build
	@test -f frontend/dist/client/index.html || { echo "Build missing frontend/dist/client/index.html"; exit 1; }
	@cp frontend/dist/client/index.html frontend/dist/client/404.html
	@touch frontend/dist/client/.nojekyll
	@echo "Demo Pages artifact → frontend/dist/client/"
	@ls -la frontend/dist/client/ | head -20

dev: ssh-test-docker
	@test -d frontend/node_modules || { echo "Run: make deps"; exit 1; }
	@test -d mcp/node_modules || (cd mcp && bun install)
	@chmod +x scripts/dev.sh scripts/write-mcp-dev-config.sh
	@BACKEND_PORT=$(BACKEND_PORT) FRONTEND_PORT=$(FRONTEND_PORT) MCP_PORT=$(MCP_PORT) \
		DATABASE_URL=$(DATABASE_URL) HOST=$(HOST) \
		SELFOS_API_URL=http://127.0.0.1:$(BACKEND_PORT) \
		exec bash scripts/dev.sh

dev-stop-all:
	@chmod +x scripts/dev-stop-all.sh
	@BACKEND_PORT=$(BACKEND_PORT) FRONTEND_PORT=$(FRONTEND_PORT) MCP_PORT=$(MCP_PORT) \
		bash scripts/dev-stop-all.sh

build:
	cargo build --release
	cd frontend && bun run build

mcp-install:
	cd mcp && bun install
	@chmod +x scripts/write-mcp-dev-config.sh
	@BACKEND_PORT=$(BACKEND_PORT) MCP_PORT=$(MCP_PORT) bash scripts/write-mcp-dev-config.sh

mcp:
	@chmod +x scripts/write-mcp-dev-config.sh
	@BACKEND_PORT=$(BACKEND_PORT) MCP_PORT=$(MCP_PORT) bash scripts/write-mcp-dev-config.sh
	@echo "SelfOS MCP — local machine only"
	@echo ""
	@echo "  stdio:  bun run $(CURDIR)/mcp/src/index.ts"
	@echo "  HTTP:   http://127.0.0.1:$(MCP_PORT)/mcp   (make dev / make mcp-http)"
	@echo "  Config: $(CURDIR)/mcp/mcp.dev.json"
	@echo "  Cursor: $(CURDIR)/.cursor/mcp.json"
	@echo ""
	@echo "API  → http://127.0.0.1:$(BACKEND_PORT)/health"
	@curl -sf "http://127.0.0.1:$(BACKEND_PORT)/health" && echo "" || echo "(API down — run: make dev)"
	@echo "MCP  → http://127.0.0.1:$(MCP_PORT)/health"
	@curl -sf "http://127.0.0.1:$(MCP_PORT)/health" && echo "" || echo "(MCP HTTP down — started by make dev)"

mcp-http:
	@test -d mcp/node_modules || (cd mcp && bun install)
	cd mcp && \
		SELFOS_API_URL=http://127.0.0.1:$(BACKEND_PORT) \
		BACKEND_PORT=$(BACKEND_PORT) \
		MCP_HOST=127.0.0.1 \
		MCP_PORT=$(MCP_PORT) \
		MCP_TRANSPORT=http \
		SELFOS_MCP_ALLOW_REMOTE=false \
		bun run src/index.ts --http

mcp-test:
	cd mcp && SELFOS_API_URL=http://127.0.0.1:$(BACKEND_PORT) bun test

mcp-smoke:
	cd mcp && SELFOS_API_URL=http://127.0.0.1:$(BACKEND_PORT) bun run scripts/smoke-mcp.ts

test:
	cargo test

clippy:
	cargo clippy --all-targets -- -D warnings

fmt:
	cargo fmt

check: fmt clippy test verify test-scripts test-seed frontend-test

test-scripts:
	python3 scripts/test_generate_entities.py

test-seed:
	cd seed && python3 test_ids.py

frontend-test:
	cd frontend && bun run test

generate:
	python3 scripts/generate_entities.py

verify:
	python3 scripts/verify_schema.py
	python3 scripts/verify_admin_forms.py

SEED_UV_ENV ?= $(HOME)/.cache/uv/venvs/selfos-seed

seed:
	@args=""; \
	if [ "$(FRESH)" = "1" ]; then args="$$args --fresh"; fi; \
	if [ -n "$(SEED)" ]; then args="$$args --seed $(SEED)"; fi; \
	UV_PROJECT_ENVIRONMENT=$(SEED_UV_ENV) DATABASE_URL=$(DATABASE_URL) \
		uv run --directory seed seed.py --scale $(or $(SCALE),1) $$args

seed-colors:
	UV_PROJECT_ENVIRONMENT=$(SEED_UV_ENV) DATABASE_URL=$(DATABASE_URL) \
		uv run --directory seed seed.py --backfill-project-colors

ssh-test-docker:
	@if command -v docker >/dev/null 2>&1; then \
		echo "Starting SSH test docker on :2222..."; \
		docker compose -f tests/ssh/docker-compose.yml up -d --remove-orphans; \
	else \
		echo "Docker not found — skipping SSH test server"; \
	fi

ssh-test: ssh-test-docker
	DATABASE_URL=$(DATABASE_URL) python3 scripts/ensure_test_ssh_server.py

arvan-import:
	@test -n "$$(ARVAN_API_KEY)" || { echo "Set ARVAN_API_KEY in .env or the environment"; exit 1; }
	BACKEND_URL=http://127.0.0.1:$(BACKEND_PORT) python3 scripts/ensure_arvan_account.py

ssh-test-down:
	docker compose -f tests/ssh/docker-compose.yml down --remove-orphans

clean:
	cargo clean
	rm -rf frontend/dist
	rm -rf frontend/src/demo/wasm-pkg/selfos_demo_core.js \
		frontend/src/demo/wasm-pkg/selfos_demo_core_bg.wasm \
		frontend/src/demo/wasm-pkg/BUILD.txt \
		frontend/public/demo-wasm 2>/dev/null || true