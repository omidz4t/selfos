#!/usr/bin/env python3
"""Verify SQLite migration + entity generator cover the reference PostgreSQL schema."""
# pylint: disable=line-too-long

from pathlib import Path
import re
import sys

ROOT = Path(__file__).parent.parent


def load_migrations() -> str:
    """Concatenate all SQL migration files in lexical order."""
    migration_dir = ROOT / "migrations"
    parts = [
        path.read_text()
        for path in sorted(migration_dir.glob("*.sql"))
    ]
    return "\n".join(parts)


MIGRATION = load_migrations()
GENERATOR = (ROOT / "scripts/generate_entities.py").read_text()

# Reference schema: table -> columns (excluding id, created_at, updated_at for generated entities)
REFERENCE = {
    "providers": ["name", "website", "api_base_url", "favicon", "site_title", "site_description"],
    "provider_accounts": ["provider_id", "account_email", "account_name", "api_key", "api_secret", "totp_secret", "totp_enabled", "is_active", "notes"],
    "cloudflare_accounts": ["account_email", "api_token", "api_key", "account_id", "is_active", "notes"],
    "porkbun_accounts": [
        "account_email", "api_key", "secret_api_key", "account_name",
        "webhook_endpoint_id", "webhook_secret",
        "account_balance_cents", "account_balance_display", "balance_synced_at",
        "is_active", "notes",
    ],
    "linode_accounts": ["account_email", "api_token", "account_username", "linode_user_id", "is_active", "notes"],
    "hetzner_accounts": ["account_email", "api_token", "account_name", "is_active", "notes"],
    "ovh_accounts": [
        "account_email", "application_key", "application_secret", "consumer_key",
        "consumer_key_expires_at", "endpoint", "account_name", "is_active", "notes",
    ],
    "azure_accounts": [
        "account_email", "tenant_id", "client_id", "client_secret", "refresh_token",
        "auth_kind", "subscription_id", "subscription_name", "account_name",
        "is_active", "notes",
    ],
    "arvan_accounts": [
        "account_email", "api_key", "account_name",
        "account_balance_rials", "account_balance_display", "balance_synced_at",
        "monthly_estimate_rials", "monthly_estimate_display", "cdn_domain_count",
        "instances_used", "cores_used", "ram_used_mb", "billing_synced_at",
        "is_active", "notes",
    ],
    "projects": ["name", "description", "status", "color", "start_date", "end_date", "notes"],
    "people": [
        "full_name", "emoji", "icon", "photo_blob_id", "email", "phone", "role",
        "wallet_network", "wallet_address", "default_key_id", "notes",
    ],
    "person_keys": ["person_id", "key_name", "key_type", "key_value", "fingerprint", "is_active", "expires_at", "notes"],
    "person_key_access": ["key_id", "person_id", "access_role", "granted_at", "notes"],
    "websites": ["name", "site_type", "url", "is_cloudflare", "api_base_url", "favicon", "notes"],
    "website_accounts": ["website_id", "account_name", "username", "password_hash", "api_key", "api_secret", "totp_secret", "role", "is_active", "notes"],
    "domains": [
        "name", "owner_person_id", "purchased_for_person_id", "purchased_from_website_id",
        "managed_by_website_id", "registrar", "registrar_account", "registrar_provider_account_id",
        "purchase_date", "purchase_price", "purchase_currency", "renewal_price", "renewal_currency",
        "expiry_date", "auto_renew", "registration_years", "nameservers", "cloudflare_account_id",
        "cloudflare_zone_id", "porkbun_account_id", "arvan_account_id", "dns_provider", "whois_privacy", "status", "notes",
    ],
    "dns_records": ["domain_id", "server_id", "record_type", "host", "full_hostname", "value", "ttl", "priority", "proxied", "notes"],
    "domain_activities": ["domain_id", "action_type", "description", "metadata", "performed_by"],
    "domain_invoices": ["domain_id", "person_id", "period_start", "period_end", "amount", "currency", "due_date", "paid_date", "status", "description", "invoice_number", "invoice_url"],
    "servers": [
        "provider_account_id", "linode_account_id", "linode_instance_id", "hetzner_account_id", "hetzner_server_id",
        "ovh_account_id", "ovh_server_id", "azure_account_id", "azure_vm_id",
        "arvan_account_id", "arvan_server_id", "name", "hostname", "ipv4", "ipv6", "region", "country_code",
        "latitude", "longitude", "server_type", "cpu_cores", "ram_gb", "storage_gb", "bandwidth_gb",
        "os_name", "os_version", "init_system", "ssh_user", "ssh_port", "ssh_key_path",
        "ssh_password_hash", "purchase_date", "renewal_date", "billing_period", "monthly_cost",
        "currency", "status", "tags", "notes", "last_backup_at",
    ],
    "server_projects": ["server_id", "project_id", "role", "assigned_at"],
    "project_people": ["project_id", "person_id", "role", "notes", "assigned_at"],
    "project_domains": ["project_id", "domain_id", "role", "assigned_at"],
    "project_dns_records": ["project_id", "dns_record_id", "role", "assigned_at"],
    "server_access": ["server_id", "person_id", "key_id", "username", "password_hash", "access_method", "access_type", "granted_at", "expires_at", "notes"],
    "server_services": ["server_id", "service_name", "version", "port_start", "port_end", "web_ui_url", "is_web", "is_running", "notes"],
    "server_service_accounts": ["server_service_id", "account_name", "username", "password_hash", "totp_secret", "access_url", "role_in_service", "is_active", "expires_at", "notes"],
    "server_systemd_units": ["server_id", "unit_name", "unit_type", "is_enabled", "is_active", "description", "notes"],
    "server_invoices": ["server_id", "person_id", "period_start", "period_end", "amount", "currency", "due_date", "paid_date", "status", "description", "invoice_number", "invoice_url"],
    "hetzner_invoices": [
        "hetzner_account_id", "invoice_number", "invoice_date", "customer_id", "currency",
        "subtotal_excl_vat", "tax_rate", "tax_amount", "tax_code", "total_incl_vat",
        "payment_note", "source_filename", "blob_id", "extracted_data", "status",
    ],
    "hetzner_invoice_items": [
        "hetzner_invoice_id", "position", "product_code", "description", "unit", "quantity",
        "unit_price_excl_vat", "total_excl_vat", "server_id",
    ],
    "blobs": ["storage_path", "original_filename", "mime_type", "size_bytes", "sha256"],
    "blob_references": ["blob_id", "reference_type", "reference_id", "role"],
    "exchange_rates": ["from_currency", "to_currency", "rate", "rate_date", "source", "notes"],
    "subscriptions": [
        "name", "description", "person_id", "amount", "currency", "billing_cycle", "status",
        "start_date", "next_billing_date", "cancel_reminder_date", "end_date", "auto_renew", "category",
        "website_id", "website_account_id", "url", "notes",
    ],
    "subscription_invoices": [
        "subscription_id", "person_id", "period_start", "period_end", "amount", "currency",
        "due_date", "paid_date", "status", "description", "invoice_number", "invoice_url",
    ],
    "wallets": [
        "name", "network", "address", "person_id", "is_active",
        "native_balance", "native_symbol", "last_synced_at", "explorer_url", "notes",
    ],
    "payouts": [
        "name", "person_id", "project_id", "amount", "currency", "frequency", "payment_day",
        "status", "start_date", "next_payment_date", "end_date", "description", "notes",
    ],
    "wallet_transactions": [
        "wallet_id", "person_id", "payout_id", "tx_hash", "direction", "amount", "asset_symbol",
        "amount_usd", "exchange_rate_usd",
        "asset_contract", "from_address", "to_address", "fee_amount", "status",
        "block_height", "tx_timestamp", "explorer_url", "notes", "category", "ignored", "raw_json",
    ],
    "server_activities": ["server_id", "action_type", "description", "metadata", "performed_by", "ip_address", "user_agent"],
    "tags": ["name", "color", "description"],
    "tag_assignments": ["tag_id", "taggable_type", "taggable_id", "assigned_by", "notes"],
}

INDEXES = [
    "idx_websites_type",
    "idx_website_accounts_website_id",
    "idx_domains_purchased_from",
    "idx_domains_managed_by",
    "idx_domains_purchased_for",
    "idx_domain_invoices_domain_id",
    "idx_domain_invoices_status",
    "idx_subscriptions_status",
    "idx_subscriptions_next_billing_date",
    "idx_subscriptions_website_id",
    "idx_subscriptions_category",
    "idx_subscription_invoices_subscription_id",
    "idx_subscription_invoices_status",
    "idx_subscription_invoices_due_date",
    "idx_subscriptions_person_id",
    "idx_subscription_invoices_person_id",
    "idx_domain_invoices_person_id",
    "idx_server_invoices_person_id",
    "idx_people_wallet_network",
    "idx_people_photo_blob_id",
    "idx_wallets_person_id",
    "idx_wallets_network",
    "idx_wallets_is_active",
    "idx_payouts_person_id",
    "idx_payouts_project_id",
    "idx_payouts_status",
    "idx_payouts_frequency",
    "idx_payouts_next_payment_date",
    "idx_wallet_transactions_wallet_id",
    "idx_wallet_transactions_person_id",
    "idx_wallet_transactions_payout_id",
    "idx_wallet_transactions_tx_hash",
    "idx_wallet_transactions_tx_timestamp",
    "idx_wallet_transactions_status",
    "idx_wallet_transactions_category",
    "idx_wallet_transactions_ignored",
    "idx_servers_status",
    "idx_server_service_accounts_service_id",
    "idx_project_people_project_id",
    "idx_project_domains_project_id",
    "idx_project_dns_records_project_id",
    "idx_domains_expiry_date",
    "idx_dns_records_server_id",
    "idx_tag_assignments_taggable",
]

API_ROUTES = [
    "providers", "provider-accounts", "cloudflare-accounts", "porkbun-accounts", "linode-accounts", "hetzner-accounts", "ovh-accounts", "azure-accounts", "arvan-accounts", "projects", "people",
    "person-keys", "person-key-access", "websites", "website-accounts", "servers", "domains", "dns-records",
    "domain-activities", "domain-invoices", "server-projects", "project-people",
    "project-domains", "project-dns-records",
    "server-access", "server-services", "server-service-accounts", "server-systemd-units",
    "server-invoices", "hetzner-invoices", "hetzner-invoice-items", "subscriptions", "subscription-invoices",
    "payouts",
    "wallets", "wallet-transactions",
    "exchange-rates", "server-activities",
    "blobs", "blob-references", "tags", "tag-assignments",
]


def table_name_chain(sql: str, table: str) -> list[str]:
    """Names a table had in migration order, ending with the final name."""
    names = [table]
    while True:
        match = re.search(
            rf"ALTER TABLE (\w+) RENAME TO {re.escape(names[0])}\b",
            sql,
            re.I,
        )
        if not match:
            break
        names.insert(0, match.group(1))
    return names


def table_columns(sql: str, table: str) -> set[str]:
    """Collect column names for a table, including ALTER TABLE additions."""
    cols: set[str] = set()
    names = table_name_chain(sql, table)
    source_table = names[0]

    create = re.search(rf"CREATE TABLE {source_table}\s*\((.*?)\);", sql, re.S)
    if create:
        for line in create.group(1).splitlines():
            line = line.strip().rstrip(",")
            if not line or line.startswith("PRIMARY") or line.startswith("UNIQUE") or line.startswith("FOREIGN"):
                continue
            cols.add(line.split()[0])

    for name in names:
        for alter in re.finditer(
            rf"ALTER TABLE {name}\s+ADD COLUMN\s+(\w+)",
            sql,
            re.I,
        ):
            cols.add(alter.group(1))

    for name in names:
        for alter in re.finditer(
            rf"ALTER TABLE {name}\s+RENAME COLUMN (\w+) TO (\w+)",
            sql,
            re.I,
        ):
            old, new = alter.group(1), alter.group(2)
            if old in cols:
                cols.remove(old)
            cols.add(new)

    return cols


def verify_migration_columns(errors: list[str]) -> None:
    """Ensure every reference column exists in the merged migration SQL."""
    for table, cols in REFERENCE.items():
        db_cols = table_columns(MIGRATION, table)
        for col in cols:
            if col not in db_cols:
                errors.append(f"migration missing {table}.{col}")


def verify_indexes(errors: list[str]) -> None:
    """Ensure expected indexes are declared in migrations."""
    for idx in INDEXES:
        if idx not in MIGRATION:
            errors.append(f"migration missing index {idx}")


def verify_api_routes(errors: list[str]) -> None:
    """Ensure generated entity routers expose every API route."""
    mod_rs = (ROOT / "src/entities/mod.rs").read_text()
    for route in API_ROUTES:
        if f'"/{route}"' not in mod_rs:
            errors.append(f"API route missing: /{route}")


def verify_generator_fields(errors: list[str]) -> None:
    """Ensure generate_entities.py declares every reference column."""
    composite_tables = {
        "server_projects",
        "project_people",
        "project_domains",
        "project_dns_records",
    }
    composite_keys = {
        "server_id",
        "project_id",
        "person_id",
        "domain_id",
        "dns_record_id",
    }
    for table, cols in REFERENCE.items():
        for col in cols:
            if f'("{col}",' in GENERATOR or f"('{col}'," in GENERATOR:
                continue
            if col in composite_keys and table in composite_tables:
                continue
            errors.append(f"generator missing field {table}.{col}")


def verify_frontend_sections(errors: list[str]) -> list[str]:
    """Ensure sections.ts lists every API route with matching paths."""
    sections_ts = (ROOT / "frontend/src/sections.ts").read_text()
    section_ids = re.findall(r"id: '([^']+)'", sections_ts)
    if len(section_ids) != len(API_ROUTES):
        errors.append(
            f"frontend sections count {len(section_ids)} != {len(API_ROUTES)}"
        )
    for route in API_ROUTES:
        if route not in section_ids:
            errors.append(f"frontend section missing: {route}")
        if f"/api/v1/{route}" not in sections_ts:
            errors.append(f"frontend API path missing: /api/v1/{route}")
    return section_ids


def verify_color_palette(errors: list[str]) -> None:
    """Keep seed and frontend accent palettes in sync."""
    py_palette = re.findall(
        r'"#[0-9a-fA-F]{6}"',
        (ROOT / "seed/lib/project_colors.py").read_text(),
    )
    ts_palette = re.findall(
        r"'#[0-9a-fA-F]{6}'",
        (ROOT / "frontend/src/lib/app-colors.ts").read_text(),
    )
    if len(py_palette) != 20:
        errors.append(f"app palette python count {len(py_palette)} != 20")
    if len(ts_palette) != 20:
        errors.append(f"app palette typescript count {len(ts_palette)} != 20")

    def norm_hex(value: str) -> str:
        return value.strip("'\"").lower()

    if [norm_hex(c) for c in py_palette] != [norm_hex(c) for c in ts_palette]:
        errors.append("app palette mismatch between seed and frontend")


def main() -> int:
    """Run schema parity checks across migrations, generator, API, and UI."""
    errors: list[str] = []

    verify_migration_columns(errors)
    verify_indexes(errors)
    verify_api_routes(errors)
    verify_generator_fields(errors)
    section_ids = verify_frontend_sections(errors)
    verify_color_palette(errors)

    if errors:
        print("SCHEMA PARITY FAILURES:")
        for e in errors:
            print(f"  - {e}")
        return 1

    print(
        f"OK: {len(REFERENCE)} tables, {len(INDEXES)} indexes, "
        f"{len(API_ROUTES)} API routes, {len(section_ids)} frontend sections verified"
    )
    return 0


if __name__ == "__main__":
    sys.exit(main())
