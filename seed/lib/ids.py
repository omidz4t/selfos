"""Sonyflake-style public entity IDs for seed data."""

from __future__ import annotations

import os
import sqlite3
import threading
import time
from typing import Final

EPOCH_MS: Final[int] = 1_288_834_974_657
BODY_LEN: Final[int] = 20
BODY_CHARS: Final[str] = "0123456789abcdefghijklmnopqrstuvwxyz"

PREFIX_BY_TABLE: Final[dict[str, str]] = {
    "providers": "prv",
    "provider_accounts": "pac",
    "cloudflare_accounts": "cfa",
    "linode_accounts": "lac",
    "projects": "prj",
    "people": "per",
    "person_keys": "pky",
    "person_key_access": "pka",
    "websites": "web",
    "website_accounts": "wac",
    "servers": "srv",
    "domains": "dom",
    "dns_records": "dns",
    "domain_activities": "dac",
    "domain_invoices": "din",
    "server_access": "sac",
    "server_services": "ssv",
    "server_service_accounts": "ssa",
    "server_systemd_units": "sun",
    "server_invoices": "sin",
    "exchange_rates": "xrt",
    "server_activities": "sav",
    "tags": "tag",
    "tag_assignments": "tas",
}

_lock = threading.Lock()
_last_tick = -1
_sequence = 0
_machine_id = int(os.environ.get("SELFOS_MACHINE_ID", "0")) & 0xFFFF


def _next_flake() -> int:
    global _last_tick, _sequence
    with _lock:
        now_ms = int(time.time() * 1000)
        tick = (now_ms - EPOCH_MS) // 10
        if tick == _last_tick:
            _sequence = (_sequence + 1) % 256
            if _sequence == 0:
                while True:
                    now_ms = int(time.time() * 1000)
                    next_tick = (now_ms - EPOCH_MS) // 10
                    if next_tick > tick:
                        tick = next_tick
                        _last_tick = tick
                        _sequence = 0
                        break
        else:
            _last_tick = tick
            _sequence = 0

        return (tick << 24) | (_machine_id << 8) | _sequence


def _encode_body(flake: int) -> str:
    if flake == 0:
        return "0" * BODY_LEN
    digits: list[str] = []
    value = flake
    while value > 0:
        value, rem = divmod(value, 36)
        digits.append(BODY_CHARS[rem])
    digits.reverse()
    return "".join(digits).rjust(BODY_LEN, "0")


def generate_entity_id(table_name: str) -> str:
    prefix = PREFIX_BY_TABLE[table_name]
    flake = _next_flake()
    return f"{prefix}_{_encode_body(flake)}"


def register_entity_id(conn: sqlite3.Connection, entity_id: str, table_name: str) -> None:
    prefix, body = entity_id.split("_", 1)
    value = 0
    for ch in body:
        if ch.isdigit():
            digit = ord(ch) - ord("0")
        else:
            digit = ord(ch) - ord("a") + 10
        value = value * 36 + digit
    conn.execute(
        "INSERT INTO entity_ids (id, table_name, flake) VALUES (?, ?, ?)",
        (entity_id, table_name, value),
    )


def insert_with_entity_id(
    conn: sqlite3.Connection,
    table_name: str,
    columns: str,
    placeholders: str,
    params: tuple,
) -> str:
    entity_id = generate_entity_id(table_name)
    for _ in range(8):
        try:
            register_entity_id(conn, entity_id, table_name)
            conn.execute(
                f"INSERT INTO {table_name} (id, {columns}) VALUES (?, {placeholders})",
                (entity_id, *params),
            )
            return entity_id
        except sqlite3.IntegrityError:
            entity_id = generate_entity_id(table_name)
    raise RuntimeError(f"failed to allocate unique id for {table_name}")