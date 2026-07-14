#!/usr/bin/env python3
"""Unit tests for seed Sonyflake ID helpers."""

from __future__ import annotations

import sqlite3
import unittest

from lib.ids import (
    BODY_LEN,
    PREFIX_BY_TABLE,
    _encode_body,
    generate_entity_id,
    insert_with_entity_id,
    register_entity_id,
)
from lib.test_ssh_server import TEST_SERVER_NAME, ensure_test_ssh_server


class SeedIdsTests(unittest.TestCase):
    def test_encode_body_zero_is_padded(self) -> None:
        self.assertEqual(len(_encode_body(0)), BODY_LEN)
        self.assertTrue(_encode_body(0).startswith("0"))

    def test_generate_entity_id_uses_table_prefix(self) -> None:
        entity_id = generate_entity_id("servers")
        self.assertTrue(entity_id.startswith("srv_"))
        self.assertEqual(len(entity_id), 4 + BODY_LEN)

    def test_all_prefixes_are_three_letters(self) -> None:
        for prefix in PREFIX_BY_TABLE.values():
            self.assertEqual(len(prefix), 3)
            self.assertTrue(prefix.islower())

    def test_insert_with_entity_id_registers_row(self) -> None:
        conn = sqlite3.connect(":memory:")
        conn.executescript(
            """
            CREATE TABLE entity_id_types (
                table_name TEXT PRIMARY KEY,
                prefix TEXT NOT NULL UNIQUE,
                label TEXT NOT NULL
            );
            CREATE TABLE entity_ids (
                id TEXT PRIMARY KEY,
                table_name TEXT NOT NULL REFERENCES entity_id_types(table_name),
                flake INTEGER NOT NULL
            );
            INSERT INTO entity_id_types (table_name, prefix, label)
            VALUES ('tags', 'tag', 'Tag');
            CREATE TABLE tags (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL
            );
            """
        )

        entity_id = insert_with_entity_id(conn, "tags", "name", "?", ("infra",))
        row = conn.execute(
            "SELECT table_name FROM entity_ids WHERE id = ?", (entity_id,)
        ).fetchone()
        self.assertEqual(row[0], "tags")
        tag_name = conn.execute("SELECT name FROM tags WHERE id = ?", (entity_id,)).fetchone()
        self.assertEqual(tag_name[0], "infra")

    def test_register_entity_id_parses_body_back_to_flake(self) -> None:
        conn = sqlite3.connect(":memory:")
        conn.executescript(
            """
            CREATE TABLE entity_id_types (
                table_name TEXT PRIMARY KEY,
                prefix TEXT NOT NULL UNIQUE,
                label TEXT NOT NULL
            );
            CREATE TABLE entity_ids (
                id TEXT PRIMARY KEY,
                table_name TEXT NOT NULL REFERENCES entity_id_types(table_name),
                flake INTEGER NOT NULL
            );
            INSERT INTO entity_id_types (table_name, prefix, label)
            VALUES ('providers', 'prv', 'Provider');
            """
        )
        entity_id = generate_entity_id("providers")
        register_entity_id(conn, entity_id, "providers")
        flake = conn.execute(
            "SELECT flake FROM entity_ids WHERE id = ?", (entity_id,)
        ).fetchone()[0]
        self.assertGreater(flake, 0)

    def test_ensure_test_ssh_server_inserts_valid_id(self) -> None:
        conn = sqlite3.connect(":memory:")
        conn.executescript(
            """
            CREATE TABLE entity_id_types (
                table_name TEXT PRIMARY KEY,
                prefix TEXT NOT NULL UNIQUE,
                label TEXT NOT NULL
            );
            CREATE TABLE entity_ids (
                id TEXT PRIMARY KEY,
                table_name TEXT NOT NULL REFERENCES entity_id_types(table_name),
                flake INTEGER NOT NULL
            );
            INSERT INTO entity_id_types (table_name, prefix, label)
            VALUES ('servers', 'srv', 'Server');
            CREATE TABLE servers (
                id TEXT PRIMARY KEY,
                name TEXT NOT NULL,
                hostname TEXT,
                ipv4 TEXT,
                ssh_user TEXT NOT NULL DEFAULT 'root',
                ssh_port INTEGER NOT NULL DEFAULT 22,
                status TEXT NOT NULL DEFAULT 'active',
                server_type TEXT,
                os_name TEXT,
                os_version TEXT,
                init_system TEXT NOT NULL DEFAULT 'systemd',
                billing_period TEXT NOT NULL DEFAULT 'monthly',
                currency TEXT NOT NULL DEFAULT 'USD',
                notes TEXT,
                created_at TEXT NOT NULL DEFAULT (datetime('now')),
                updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );
            """
        )

        server_id = ensure_test_ssh_server(conn)
        self.assertTrue(server_id.startswith("srv_"))
        name = conn.execute(
            "SELECT name FROM servers WHERE id = ?", (server_id,)
        ).fetchone()[0]
        self.assertEqual(name, TEST_SERVER_NAME)

        same_id = ensure_test_ssh_server(conn)
        self.assertEqual(same_id, server_id)


if __name__ == "__main__":
    unittest.main()