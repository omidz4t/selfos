"""SQLite connection, schema bootstrap, and table reset."""

from __future__ import annotations

import hashlib
import sqlite3
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
MIGRATIONS_DIR = ROOT / "migrations"

# Child tables first (reverse FK dependency order).
CLEAR_ORDER = [
    "tag_assignments",
    "tags",
    "server_activities",
    "exchange_rates",
    "server_invoices",
    "server_systemd_units",
    "server_service_accounts",
    "server_services",
    "server_access",
    "person_key_access",
    "project_dns_records",
    "project_domains",
    "project_people",
    "server_projects",
    "domain_invoices",
    "domain_activities",
    "dns_records",
    "domains",
    "website_accounts",
    "person_keys",
    "servers",
    "websites",
    "people",
    "projects",
    "cloudflare_accounts",
    "linode_accounts",
    "provider_accounts",
    "providers",
    "entity_ids",
]


def parse_database_url(url: str) -> Path:
    if url.startswith("sqlite:"):
        path = url.removeprefix("sqlite:")
        if path in ("", ":memory:"):
            raise ValueError("in-memory databases are not supported for seeding")
        if path.startswith("//"):
            path = path[1:]
        return Path(path) if path.startswith("/") else ROOT / path
    raise ValueError(f"unsupported DATABASE_URL: {url!r}")


def connect(db_path: Path) -> sqlite3.Connection:
    conn = sqlite3.connect(db_path)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA foreign_keys = ON")
    return conn


def _migration_files() -> list[Path]:
    return sorted(MIGRATIONS_DIR.glob("*.sql"))


def ensure_schema(conn: sqlite3.Connection) -> None:
    exists = conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'providers'"
    ).fetchone()
    if exists:
        # Apply any migrations added after the DB was first created.
        applied = {
            row[0]
            for row in conn.execute(
                "SELECT version FROM _sqlx_migrations WHERE success = 1"
            ).fetchall()
        }
        for index, path in enumerate(_migration_files(), start=1):
            if index in applied:
                continue
            conn.executescript(path.read_text(encoding="utf-8"))
            checksum = hashlib.sha384(path.read_bytes()).digest()
            conn.execute(
                """
                INSERT OR IGNORE INTO _sqlx_migrations
                    (version, description, success, checksum, execution_time)
                VALUES (?, ?, 1, ?, 0)
                """,
                (index, path.stem, checksum),
            )
        conn.commit()
        return

    for index, path in enumerate(_migration_files(), start=1):
        conn.executescript(path.read_text(encoding="utf-8"))
        if index == 1:
            conn.execute(
                """
                CREATE TABLE IF NOT EXISTS _sqlx_migrations (
                    version BIGINT PRIMARY KEY,
                    description TEXT NOT NULL,
                    installed_on TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
                    success BOOLEAN NOT NULL,
                    checksum BLOB NOT NULL,
                    execution_time BIGINT NOT NULL
                )
                """
            )
        checksum = hashlib.sha384(path.read_bytes()).digest()
        conn.execute(
            """
            INSERT OR IGNORE INTO _sqlx_migrations
                (version, description, success, checksum, execution_time)
            VALUES (?, ?, 1, ?, 0)
            """,
            (index, path.stem, checksum),
        )
    conn.commit()


def clear_all(conn: sqlite3.Connection) -> None:
    conn.execute("PRAGMA foreign_keys = OFF")
    for table in CLEAR_ORDER:
        conn.execute(f"DELETE FROM {table}")
    if conn.execute(
        "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'sqlite_sequence'"
    ).fetchone():
        conn.execute("DELETE FROM sqlite_sequence")
    conn.execute("PRAGMA foreign_keys = ON")
    conn.commit()