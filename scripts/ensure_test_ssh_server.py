#!/usr/bin/env python3
"""Ensure the local Docker SSH test server exists in the servers table."""

from __future__ import annotations

import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED_DIR = ROOT / "seed"
sys.path.insert(0, str(SEED_DIR))

from lib.db import connect, ensure_schema, parse_database_url  # noqa: E402
from lib.test_ssh_server import TEST_SERVER_NAME, ensure_test_ssh_server  # noqa: E402


def main() -> int:
    """Insert or update the Docker SSH test server record in SQLite."""
    database_url = os.environ.get("DATABASE_URL", "sqlite:selfos.db")
    db_path = parse_database_url(database_url)

    if not db_path.exists():
        print(f"database not found yet: {db_path}", file=sys.stderr)
        return 1

    conn = connect(db_path)
    try:
        ensure_schema(conn)
        table = conn.execute(
            "SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'servers'"
        ).fetchone()
        if not table:
            print("servers table not ready yet", file=sys.stderr)
            return 1

        server_id = ensure_test_ssh_server(conn)
        conn.commit()
    finally:
        conn.close()

    print(f"ensured server record: {TEST_SERVER_NAME} ({server_id})")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
