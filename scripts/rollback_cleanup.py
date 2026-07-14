#!/usr/bin/env python3
"""Rollback SelfOS anonymization + Cloudflare domain cleanup using wizard preview cache."""

from __future__ import annotations

import json
import os
import sqlite3
import time
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DB_PATH = ROOT / "selfos.db"
# Local-only IDs — set via env; never hardcode real account identifiers in git.
CF_ACCOUNT_ID = os.environ.get("SELFOSS_CF_ACCOUNT_ID", "")
CF_SELFOS_ACCOUNT = os.environ.get("SELFOSS_CF_SELFOS_ACCOUNT", "cfa_00000000000000000000")
# Placeholder reverse map only — never commit real personal identifiers.
# Load local overrides from env SELFOSS_ROLLBACK_MAP_JSON if needed.
NAME_FIXES: dict[str, str] = {"devsite.test": "example.org"}

# Reverse anonymization (longest match first). Keep values free of personal IDs.
REVERSE_REPLACEMENTS = [
    ("Devuser@example.test", "user@example.com"),
    ("devuser@example.test", "user@example.com"),
    ("Mr. Alex Morgan", "Mr. Example User"),
    ("Alex Morgan", "Example User"),
    ("devuser.workers.dev", "user.workers.dev"),
    ("devuser.github.io", "user.github.io"),
    ("devsite.test", "example.org"),
    ("devuser", "exampleuser"),
]


def apply_replacements(text: str) -> str:
    for old, new in REVERSE_REPLACEMENTS:
        text = text.replace(old, new)
    return text


def cf_token(conn: sqlite3.Connection) -> str:
    row = conn.execute(
        "SELECT api_token FROM cloudflare_accounts WHERE id = ?",
        (CF_SELFOS_ACCOUNT,),
    ).fetchone()
    if not row or not row[0]:
        raise SystemExit("Cloudflare API token not found")
    return row[0]


def cf_request(token: str, method: str, path: str, body: dict | None = None):
    data = None
    headers = {"Authorization": f"Bearer {token}", "Content-Type": "application/json"}
    if body is not None:
        data = json.dumps(body).encode()
    req = urllib.request.Request(
        f"https://api.cloudflare.com/client/v4{path}",
        data=data,
        method=method,
        headers=headers,
    )
    try:
        with urllib.request.urlopen(req, timeout=60) as resp:
            payload = json.load(resp)
            return payload, resp.status
    except urllib.error.HTTPError as exc:
        raw = exc.read().decode()
        try:
            payload = json.loads(raw)
        except json.JSONDecodeError:
            payload = {"success": False, "errors": [{"message": raw}]}
        return payload, exc.code


def cf_list_zones(token: str) -> dict[str, str]:
    zones: dict[str, str] = {}
    page = 1
    while True:
        payload, _ = cf_request(token, "GET", f"/zones?per_page=50&page={page}")
        for zone in payload.get("result") or []:
            zones[zone["name"]] = zone["id"]
        total = (payload.get("result_info") or {}).get("total_pages", 1)
        if page >= total:
            break
        page += 1
    return zones


def cf_list_records(token: str, zone_id: str) -> list[dict]:
    records: list[dict] = []
    page = 1
    while True:
        payload, _ = cf_request(
            token, "GET", f"/zones/{zone_id}/dns_records?per_page=100&page={page}"
        )
        records.extend(payload.get("result") or [])
        total = (payload.get("result_info") or {}).get("total_pages", 1)
        if page >= total:
            break
        page += 1
    return records


def record_key(record: dict) -> tuple:
    return (
        record.get("type", "").upper(),
        (record.get("name") or "").lower().rstrip("."),
        (record.get("content") or "").strip(),
    )


def cf_record_name(host: str, zone_name: str) -> str:
    host = (host or "@").strip()
    if host in ("", "@"):
        return zone_name
    if host == "*":
        return f"*.{zone_name}"
    if host.endswith(f".{zone_name}"):
        return host
    return f"{host}.{zone_name}"


def next_dns_id(conn: sqlite3.Connection) -> str:
    row = conn.execute(
        """
        SELECT e.id FROM entity_ids e
        LEFT JOIN dns_records d ON d.id = e.id
        WHERE e.table_name = 'dns_records' AND d.id IS NULL
        ORDER BY e.created_at
        LIMIT 1
        """
    ).fetchone()
    if row:
        return row[0]
    import time

    flake = int(time.time() * 1000) & 0xFFFFFFFFFF
    candidate = f"dns_{flake:010x}"
    conn.execute(
        "INSERT INTO entity_ids (id, table_name, flake) VALUES (?, 'dns_records', ?)",
        (candidate, flake),
    )
    return candidate


def reverse_anonymization(conn: sqlite3.Connection) -> int:
    updated = 0
    tables = [
        r[0]
        for r in conn.execute(
            "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'"
        )
    ]
    for table in tables:
        cols_info = list(conn.execute(f"PRAGMA table_info({table})"))
        pk_cols = [c[1] for c in cols_info if c[5]]
        text_cols = [c[1] for c in cols_info if c[2] in ("TEXT", "BLOB", "JSON")]
        if not text_cols or not pk_cols:
            continue
        col_names = [c[1] for c in cols_info]
        for row in conn.execute(f"SELECT {', '.join(col_names)} FROM {table}"):
            row_dict = dict(zip(col_names, row))
            changes: dict[str, object] = {}
            for col in text_cols:
                val = row_dict[col]
                if val is None:
                    continue
                if isinstance(val, bytes):
                    try:
                        s = val.decode("utf-8")
                        new_s = apply_replacements(s)
                        if new_s != s:
                            changes[col] = new_s.encode("utf-8")
                    except UnicodeDecodeError:
                        pass
                else:
                    new_s = apply_replacements(str(val))
                    if new_s != str(val):
                        changes[col] = new_s
            if not changes:
                continue
            set_clause = ", ".join(f"{c}=?" for c in changes)
            where = " AND ".join(f"{c}=?" for c in pk_cols)
            conn.execute(
                f"UPDATE {table} SET {set_clause} WHERE {where}",
                [changes[c] for c in changes] + [row_dict[c] for c in pk_cols],
            )
            updated += len(changes)
    return updated


def load_preview(conn: sqlite3.Connection) -> dict:
    row = conn.execute(
        "SELECT response_json FROM cloudflare_wizard_previews ORDER BY created_at DESC LIMIT 1"
    ).fetchone()
    if not row:
        raise SystemExit("No cloudflare wizard preview found")
    return json.loads(row[0])


def restore_domains_and_dns(conn: sqlite3.Connection, preview: dict) -> tuple[int, int]:
    domains_added = 0
    dns_added = 0
    for zone in preview["zones"]:
        zone_name = NAME_FIXES.get(zone["name"], zone["name"])
        domain_id = zone["existing_domain_id"]
        zone_id = zone["zone_id"]
        exists = conn.execute("SELECT 1 FROM domains WHERE id = ?", (domain_id,)).fetchone()
        if not exists:
            conn.execute(
                """
                INSERT INTO domains (
                    id, name, cloudflare_account_id, cloudflare_zone_id,
                    dns_provider, status, auto_renew, purchase_currency, renewal_currency,
                    registration_years, whois_privacy
                ) VALUES (?, ?, ?, ?, 'Cloudflare', 'active', 1, 'USD', 'USD', 1, 1)
                """,
                (domain_id, zone_name, CF_SELFOS_ACCOUNT, zone_id),
            )
            domains_added += 1
        else:
            conn.execute(
                """
                UPDATE domains
                SET name = ?, cloudflare_account_id = ?, cloudflare_zone_id = ?, dns_provider = 'Cloudflare'
                WHERE id = ?
                """,
                (zone_name, CF_SELFOS_ACCOUNT, zone_id, domain_id),
            )

        for rec in zone.get("fetched_dns_records") or []:
            host = rec.get("host") or "@"
            full_hostname = rec.get("full_hostname") or cf_record_name(host, zone_name)
            value = rec.get("value") or ""
            record_type = (rec.get("record_type") or "").upper()
            dup = conn.execute(
                """
                SELECT 1 FROM dns_records
                WHERE domain_id = ? AND host = ? AND record_type = ? AND value = ?
                """,
                (domain_id, host, record_type, value),
            ).fetchone()
            if dup:
                continue
            dns_id = next_dns_id(conn)
            conn.execute(
                """
                INSERT INTO dns_records (
                    id, domain_id, record_type, host, full_hostname, value,
                    ttl, priority, proxied, notes
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    dns_id,
                    domain_id,
                    record_type,
                    host,
                    full_hostname,
                    value,
                    rec.get("ttl") or 3600,
                    rec.get("priority"),
                    1 if rec.get("proxied") else 0,
                    f"Restored from Cloudflare preview ({rec.get('cloudflare_record_id')})",
                ),
            )
            dns_added += 1
    return domains_added, dns_added


def restore_cloudflare(token: str, conn: sqlite3.Connection, preview: dict) -> None:
    live_zones = cf_list_zones(token)
    zone_name_to_id: dict[str, str] = dict(live_zones)

    for zone in preview["zones"]:
        zone_name = NAME_FIXES.get(zone["name"], zone["name"])
        old_zone_id = zone["zone_id"]
        domain_id = zone["existing_domain_id"]

        if zone_name not in zone_name_to_id:
            payload, status = cf_request(
                token,
                "POST",
                "/zones",
                {
                    "name": zone_name,
                    "account": {"id": CF_ACCOUNT_ID},
                    "jump_start": False,
                },
            )
            if not payload.get("success"):
                print(f"  FAIL create zone {zone_name} ({status}): {payload.get('errors')}")
                continue
            new_id = payload["result"]["id"]
            zone_name_to_id[zone_name] = new_id
            print(f"  CREATED zone {zone_name} -> {new_id}")
            time.sleep(0.5)
        else:
            new_id = zone_name_to_id[zone_name]

        conn.execute(
            "UPDATE domains SET cloudflare_zone_id = ? WHERE id = ?",
            (new_id, domain_id),
        )

        existing = {record_key(r) for r in cf_list_records(token, new_id)}
        created = 0
        skipped = 0
        failed = 0
        for rec in zone.get("fetched_dns_records") or []:
            host = rec.get("host") or "@"
            body = {
                "type": (rec.get("record_type") or "").upper(),
                "name": cf_record_name(host, zone_name),
                "content": rec.get("value") or "",
                "ttl": rec.get("ttl") if (rec.get("ttl") or 0) > 0 else 1,
            }
            if rec.get("proxied") is not None:
                body["proxied"] = bool(rec["proxied"])
            if rec.get("priority") is not None:
                body["priority"] = rec["priority"]

            key = (body["type"], body["name"].lower().rstrip("."), body["content"].strip())
            if key in existing:
                skipped += 1
                continue

            payload, status = cf_request(
                token, "POST", f"/zones/{new_id}/dns_records", body
            )
            if payload.get("success"):
                created += 1
                existing.add(key)
            else:
                failed += 1
                print(
                    f"    FAIL DNS {zone_name} {body['type']} {body['name']}: "
                    f"{payload.get('errors')}"
                )
            time.sleep(0.12)

        print(
            f"  {zone_name}: DNS created={created} skipped={skipped} failed={failed} "
            f"(zone_id {new_id}, was {old_zone_id})"
        )


def main() -> None:
    conn = sqlite3.connect(DB_PATH)
    try:
        print("1) Reversing anonymization in database...")
        n = reverse_anonymization(conn)
        print(f"   Updated {n} cell(s)")

        print("2) Restoring domains and DNS from wizard preview...")
        preview = load_preview(conn)
        domains_added, dns_added = restore_domains_and_dns(conn, preview)
        print(f"   Domains inserted: {domains_added}, DNS inserted: {dns_added}")
        conn.commit()

        print("3) Restoring Cloudflare zones and DNS...")
        token = cf_token(conn)
        restore_cloudflare(token, conn, preview)
        conn.commit()

        cf_domains = conn.execute(
            "SELECT COUNT(*) FROM domains WHERE cloudflare_zone_id IS NOT NULL AND TRIM(cloudflare_zone_id) != ''"
        ).fetchone()[0]
        dns_count = conn.execute("SELECT COUNT(*) FROM dns_records").fetchone()[0]
        print(f"Done. CF-linked domains in DB: {cf_domains}, DNS records in DB: {dns_count}")
    finally:
        conn.close()


if __name__ == "__main__":
    main()