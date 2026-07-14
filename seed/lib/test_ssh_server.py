"""Ensure the local Docker SSH test server exists in the servers table."""

from __future__ import annotations

import sqlite3

from lib.ids import insert_with_entity_id

TEST_SERVER_NAME = "test-server-docker"
TEST_SERVER_NOTES = (
    "Local Docker introspect test server (root/root on 127.0.0.1:2222). "
    "Mock systemd + ports 80/8080."
)


def _is_valid_server_id(server_id: str | None) -> bool:
    return bool(
        server_id
        and server_id.startswith("srv_")
        and len(server_id) == 24
        and server_id[4:].isalnum()
    )


def ensure_test_ssh_server(conn: sqlite3.Connection) -> str:
    """Insert or update test-server-docker. Returns the server entity id."""
    row = conn.execute(
        "SELECT id FROM servers WHERE name = ?",
        (TEST_SERVER_NAME,),
    ).fetchone()

    if row and not _is_valid_server_id(row[0]):
        conn.execute("DELETE FROM entity_ids WHERE id = ?", (row[0],))
        conn.execute("DELETE FROM servers WHERE name = ?", (TEST_SERVER_NAME,))
        row = None

    params = (
        TEST_SERVER_NAME,
        TEST_SERVER_NAME,
        "127.0.0.1",
        "root",
        2222,
        "active",
        "test",
        "Ubuntu",
        "22.04",
        "systemd",
        "monthly",
        "USD",
        TEST_SERVER_NOTES,
    )

    if row:
        conn.execute(
            """
            UPDATE servers
            SET hostname = ?, ipv4 = ?, ssh_user = ?, ssh_port = ?, status = ?,
                server_type = ?, os_name = ?, os_version = ?, init_system = ?,
                billing_period = ?, currency = ?, notes = ?,
                updated_at = datetime('now')
            WHERE name = ?
            """,
            (
                TEST_SERVER_NAME,
                "127.0.0.1",
                "root",
                2222,
                "active",
                "test",
                "Ubuntu",
                "22.04",
                "systemd",
                "monthly",
                "USD",
                TEST_SERVER_NOTES,
                TEST_SERVER_NAME,
            ),
        )
        return row[0]

    return insert_with_entity_id(
        conn,
        "servers",
        "name, hostname, ipv4, ssh_user, ssh_port, status, server_type, os_name, "
        "os_version, init_system, billing_period, currency, notes",
        "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?",
        params,
    )