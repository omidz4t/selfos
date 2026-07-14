#!/usr/bin/env python3
"""Generate entity modules for SelfOS backend."""
# pylint: disable=line-too-long,missing-function-docstring,too-many-locals,too-many-positional-arguments,too-many-arguments,too-many-branches,too-many-statements,too-many-return-statements,too-many-lines

from pathlib import Path

OUT = Path(__file__).parent.parent / "src" / "entities"

ENTITIES = [
    {"name": "Provider", "table": "providers", "path": "providers", "fields": [
        ("name", "String", True, None), ("website", "Option<String>", False, None),
        ("api_base_url", "Option<String>", False, None), ("favicon", "Option<String>", False, None),
        ("site_title", "Option<String>", False, None), ("site_description", "Option<String>", False, None)]},
    {"name": "ProviderAccount", "table": "provider_accounts", "path": "provider-accounts",
     "filters": [("provider_id", "String")], "fields": [
        ("provider_id", "Option<String>", False, None), ("account_email", "String", True, None),
        ("account_name", "Option<String>", False, None), ("api_key", "Option<String>", False, None),
        ("api_secret", "Option<String>", False, None), ("totp_secret", "Option<String>", False, None),
        ("totp_enabled", "bool", False, "false"), ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "CloudflareAccount", "table": "cloudflare_accounts", "path": "cloudflare-accounts", "fields": [
        ("account_email", "String", True, None), ("api_token", "Option<String>", False, None),
        ("api_key", "Option<String>", False, None), ("account_id", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "PorkbunAccount", "table": "porkbun_accounts", "path": "porkbun-accounts", "fields": [
        ("account_email", "String", True, None), ("api_key", "Option<String>", False, None),
        ("secret_api_key", "Option<String>", False, None), ("account_name", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("webhook_endpoint_id", "Option<String>", False, None),
        ("webhook_secret", "Option<String>", False, None),
        ("account_balance_cents", "Option<i64>", False, None),
        ("account_balance_display", "Option<String>", False, None),
        ("balance_synced_at", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "LinodeAccount", "table": "linode_accounts", "path": "linode-accounts", "fields": [
        ("account_email", "String", True, None), ("api_token", "Option<String>", False, None),
        ("account_username", "Option<String>", False, None), ("linode_user_id", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "HetznerAccount", "table": "hetzner_accounts", "path": "hetzner-accounts", "fields": [
        ("account_email", "String", True, None), ("api_token", "Option<String>", False, None),
        ("account_name", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "OvhAccount", "table": "ovh_accounts", "path": "ovh-accounts", "fields": [
        ("account_email", "String", True, None),
        ("application_key", "Option<String>", False, None),
        ("application_secret", "Option<String>", False, None),
        ("consumer_key", "Option<String>", False, None),
        ("consumer_key_expires_at", "Option<String>", False, None),
        ("endpoint", "String", False, "ovh-ca"),
        ("account_name", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "AzureAccount", "table": "azure_accounts", "path": "azure-accounts", "fields": [
        ("account_email", "String", True, None),
        ("tenant_id", "Option<String>", False, None),
        ("client_id", "Option<String>", False, None),
        ("client_secret", "Option<String>", False, None),
        ("refresh_token", "Option<String>", False, None),
        ("auth_kind", "String", False, "service_principal"),
        ("subscription_id", "Option<String>", False, None),
        ("subscription_name", "Option<String>", False, None),
        ("account_name", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "ArvanAccount", "table": "arvan_accounts", "path": "arvan-accounts", "fields": [
        ("account_email", "String", True, None),
        ("api_key", "Option<String>", False, None),
        ("account_name", "Option<String>", False, None),
        ("project_id", "Option<String>", False, None),
        ("account_balance_rials", "Option<i64>", False, None),
        ("account_balance_display", "Option<String>", False, None),
        ("balance_synced_at", "Option<String>", False, None),
        ("monthly_estimate_rials", "Option<i64>", False, None),
        ("monthly_estimate_display", "Option<String>", False, None),
        ("cdn_domain_count", "Option<i64>", False, None),
        ("instances_used", "Option<i64>", False, None),
        ("cores_used", "Option<i64>", False, None),
        ("ram_used_mb", "Option<i64>", False, None),
        ("billing_synced_at", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "Project", "table": "projects", "path": "projects", "fields": [
        ("name", "String", True, None), ("description", "Option<String>", False, None),
        ("status", "String", False, "active"), ("color", "Option<String>", False, None),
        ("start_date", "Option<String>", False, None),
        ("end_date", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "Person", "table": "people", "path": "people", "fields": [
        ("full_name", "String", True, None), ("emoji", "Option<String>", False, None),
        ("icon", "Option<String>", False, None), ("photo_blob_id", "Option<String>", False, None),
        ("email", "Option<String>", False, None),
        ("phone", "Option<String>", False, None), ("role", "Option<String>", False, None),
        ("wallet_network", "Option<String>", False, None),
        ("wallet_address", "Option<String>", False, None),
        ("default_key_id", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "PersonKey", "table": "person_keys", "path": "person-keys", "filters": [("person_id", "String")], "fields": [
        ("person_id", "String", True, None), ("key_name", "Option<String>", False, None), ("key_type", "Option<String>", False, None),
        ("key_value", "Option<String>", False, None), ("fingerprint", "Option<String>", False, None),
        ("is_active", "bool", False, "true"), ("expires_at", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "PersonKeyAccess", "table": "person_key_access", "path": "person-key-access",
     "filters": [("key_id", "String"), ("person_id", "String")], "fields": [
        ("key_id", "String", True, None), ("person_id", "String", True, None),
        ("access_role", "String", False, "use"), ("granted_at", "Option<String>", False, None),
        ("notes", "Option<String>", False, None)]},
    {"name": "Website", "table": "websites", "path": "websites", "filters": [("site_type", "String")], "fields": [
        ("name", "String", True, None), ("site_type", "String", True, None), ("url", "Option<String>", False, None),
        ("is_cloudflare", "bool", False, "false"), ("api_base_url", "Option<String>", False, None),
        ("favicon", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "WebsiteAccount", "table": "website_accounts", "path": "website-accounts", "filters": [("website_id", "String")], "fields": [
        ("website_id", "String", True, None), ("account_name", "String", True, None), ("username", "Option<String>", False, None),
        ("password_hash", "Option<String>", False, None), ("api_key", "Option<String>", False, None),
        ("api_secret", "Option<String>", False, None), ("totp_secret", "Option<String>", False, None),
        ("role", "Option<String>", False, None), ("is_active", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "Server", "table": "servers", "path": "servers", "filters": [("status", "String"), ("provider_account_id", "String"), ("linode_account_id", "String"), ("hetzner_account_id", "String"), ("ovh_account_id", "String"), ("azure_account_id", "String"), ("arvan_account_id", "String")], "fields": [
        ("provider_account_id", "Option<String>", False, None), ("linode_account_id", "Option<String>", False, None),
        ("linode_instance_id", "Option<String>", False, None), ("hetzner_account_id", "Option<String>", False, None),
        ("hetzner_server_id", "Option<String>", False, None), ("ovh_account_id", "Option<String>", False, None),
        ("ovh_server_id", "Option<String>", False, None), ("azure_account_id", "Option<String>", False, None),
        ("azure_vm_id", "Option<String>", False, None), ("arvan_account_id", "Option<String>", False, None),
        ("arvan_server_id", "Option<String>", False, None), ("name", "String", True, None), ("hostname", "Option<String>", False, None),
        ("ipv4", "Option<String>", False, None), ("ipv6", "Option<String>", False, None), ("region", "Option<String>", False, None),
        ("country_code", "Option<String>", False, None), ("latitude", "Option<f64>", False, None), ("longitude", "Option<f64>", False, None),
        ("server_type", "Option<String>", False, None), ("cpu_cores", "Option<i64>", False, None), ("ram_gb", "Option<i64>", False, None),
        ("storage_gb", "Option<i64>", False, None), ("bandwidth_gb", "Option<i64>", False, None), ("os_name", "Option<String>", False, None),
        ("os_version", "Option<String>", False, None), ("init_system", "String", False, "systemd"), ("ssh_user", "String", False, "root"),
        ("ssh_port", "i64", False, "22"), ("ssh_key_path", "Option<String>", False, None), ("ssh_password_hash", "Option<String>", False, None),
        ("purchase_date", "Option<String>", False, None), ("renewal_date", "Option<String>", False, None), ("billing_period", "String", False, "monthly"),
        ("monthly_cost", "Option<f64>", False, None), ("currency", "String", False, "USD"), ("status", "String", False, "active"),
        ("tags", "Option<String>", False, None), ("notes", "Option<String>", False, None), ("last_backup_at", "Option<String>", False, None)]},
    {"name": "Domain", "table": "domains", "path": "domains", "filters": [
        ("status", "String"), ("owner_person_id", "String"), ("purchased_for_person_id", "String"),
        ("purchased_from_website_id", "String"), ("managed_by_website_id", "String"),
        ("cloudflare_account_id", "String"), ("porkbun_account_id", "String"), ("arvan_account_id", "String")], "fields": [
        ("name", "String", True, None), ("owner_person_id", "Option<String>", False, None), ("purchased_for_person_id", "Option<String>", False, None),
        ("purchased_from_website_id", "Option<String>", False, None), ("managed_by_website_id", "Option<String>", False, None),
        ("registrar", "Option<String>", False, None), ("registrar_account", "Option<String>", False, None),
        ("registrar_provider_account_id", "Option<String>", False, None), ("purchase_date", "Option<String>", False, None),
        ("purchase_price", "Option<f64>", False, None), ("purchase_currency", "String", False, "USD"), ("renewal_price", "Option<f64>", False, None),
        ("renewal_currency", "String", False, "USD"), ("expiry_date", "Option<String>", False, None), ("auto_renew", "bool", False, "true"),
        ("registration_years", "i64", False, "1"), ("nameservers", "Option<String>", False, None), ("cloudflare_account_id", "Option<String>", False, None),
        ("cloudflare_zone_id", "Option<String>", False, None), ("porkbun_account_id", "Option<String>", False, None),
        ("arvan_account_id", "Option<String>", False, None),
        ("dns_provider", "String", False, "Cloudflare"), ("whois_privacy", "bool", False, "true"),
        ("status", "String", False, "active"), ("notes", "Option<String>", False, None)]},
    {"name": "DnsRecord", "table": "dns_records", "path": "dns-records",
     "filters": [("domain_id", "String"), ("server_id", "String")],
     "upsert_key": ["domain_id", "record_type", "host"],
     "list_server_dedupe": True,
     "fields": [
        ("domain_id", "String", True, None), ("server_id", "Option<String>", False, None), ("record_type", "String", True, None),
        ("host", "String", False, "@"), ("full_hostname", "Option<String>", False, None), ("value", "String", True, None),
        ("ttl", "i64", False, "3600"), ("priority", "Option<i64>", False, None), ("proxied", "bool", False, "false"), ("notes", "Option<String>", False, None)]},
    {"name": "DomainActivity", "table": "domain_activities", "path": "domain-activities", "filters": [("domain_id", "String")], "fields": [
        ("domain_id", "String", True, None), ("action_type", "String", True, None), ("description", "Option<String>", False, None),
        ("metadata", "Option<String>", False, None), ("performed_by", "String", False, "me")]},
    {"name": "DomainInvoice", "table": "domain_invoices", "path": "domain-invoices", "filters": [("domain_id", "String"), ("status", "String"), ("person_id", "String")], "fields": [
        ("domain_id", "String", True, None), ("person_id", "String", False, "me"),
        ("period_start", "Option<String>", False, None), ("period_end", "Option<String>", False, None),
        ("amount", "f64", True, None), ("currency", "String", False, "USD"), ("due_date", "Option<String>", False, None),
        ("paid_date", "Option<String>", False, None), ("status", "String", False, "pending"), ("description", "Option<String>", False, None),
        ("invoice_number", "Option<String>", False, None), ("invoice_url", "Option<String>", False, None)]},
    {"name": "ServerAccess", "table": "server_access", "path": "server-access",
     "filters": [("server_id", "String"), ("person_id", "String")],
     "upsert_key": ["server_id", "person_id", "access_method"],
     "fields": [
        ("server_id", "String", True, None), ("person_id", "String", True, None), ("key_id", "Option<String>", False, None),
        ("username", "Option<String>", False, None), ("password_hash", "Option<String>", False, None),
        ("access_method", "String", False, "ssh_key"), ("access_type", "Option<String>", False, None),
        ("granted_at", "Option<String>", False, None), ("expires_at", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "ServerService", "table": "server_services", "path": "server-services", "filters": [("server_id", "String")], "fields": [
        ("server_id", "Option<String>", False, None), ("service_name", "Option<String>", False, None), ("version", "Option<String>", False, None),
        ("port_start", "Option<i64>", False, None), ("port_end", "Option<i64>", False, None), ("web_ui_url", "Option<String>", False, None),
        ("is_web", "bool", False, "false"), ("is_running", "bool", False, "true"), ("notes", "Option<String>", False, None)]},
    {"name": "ServerServiceAccount", "table": "server_service_accounts", "path": "server-service-accounts", "filters": [("server_service_id", "String")], "fields": [
        ("server_service_id", "String", True, None), ("account_name", "String", True, None), ("username", "Option<String>", False, None),
        ("password_hash", "Option<String>", False, None), ("totp_secret", "Option<String>", False, None), ("access_url", "Option<String>", False, None),
        ("role_in_service", "Option<String>", False, None), ("is_active", "bool", False, "true"), ("expires_at", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "ServerSystemdUnit", "table": "server_systemd_units", "path": "server-systemd-units", "filters": [("server_id", "String")], "fields": [
        ("server_id", "String", True, None), ("unit_name", "String", True, None), ("unit_type", "Option<String>", False, None),
        ("is_enabled", "bool", False, "false"), ("is_active", "bool", False, "false"), ("description", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "ServerInvoice", "table": "server_invoices", "path": "server-invoices", "filters": [("server_id", "String"), ("status", "String"), ("person_id", "String")], "fields": [
        ("server_id", "String", True, None), ("person_id", "String", False, "me"),
        ("period_start", "Option<String>", False, None), ("period_end", "Option<String>", False, None),
        ("amount", "f64", True, None), ("currency", "String", False, "USD"), ("due_date", "Option<String>", False, None),
        ("paid_date", "Option<String>", False, None), ("status", "String", False, "pending"), ("description", "Option<String>", False, None),
        ("invoice_number", "Option<String>", False, None), ("invoice_url", "Option<String>", False, None)]},
    {"name": "HetznerInvoice", "table": "hetzner_invoices", "path": "hetzner-invoices",
     "filters": [("hetzner_account_id", "String"), ("status", "String")], "fields": [
        ("hetzner_account_id", "String", True, None), ("invoice_number", "String", True, None),
        ("invoice_date", "Option<String>", False, None), ("customer_id", "Option<String>", False, None),
        ("currency", "String", False, "EUR"), ("subtotal_excl_vat", "Option<f64>", False, None),
        ("tax_rate", "Option<f64>", False, None), ("tax_amount", "Option<f64>", False, None),
        ("tax_code", "Option<String>", False, None), ("total_incl_vat", "f64", True, None),
        ("payment_note", "Option<String>", False, None), ("source_filename", "Option<String>", False, None),
        ("blob_id", "Option<String>", False, None), ("extracted_data", "String", True, None),
        ("status", "String", False, "imported")]},
    {"name": "HetznerInvoiceItem", "table": "hetzner_invoice_items", "path": "hetzner-invoice-items",
     "filters": [("hetzner_invoice_id", "String"), ("server_id", "String")], "fields": [
        ("hetzner_invoice_id", "String", True, None), ("position", "i64", True, None),
        ("product_code", "String", True, None), ("description", "Option<String>", False, None),
        ("unit", "Option<String>", False, None), ("quantity", "Option<i64>", False, None),
        ("unit_price_excl_vat", "Option<f64>", False, None), ("total_excl_vat", "f64", True, None),
        ("server_id", "Option<String>", False, None)]},
    {"name": "Blob", "table": "blobs", "path": "blobs", "fields": [
        ("storage_path", "String", True, None), ("original_filename", "String", True, None),
        ("mime_type", "String", False, "application/octet-stream"), ("size_bytes", "i64", True, None),
        ("sha256", "Option<String>", False, None)]},
    {"name": "BlobReference", "table": "blob_references", "path": "blob-references",
     "filters": [("blob_id", "String"), ("reference_type", "String"), ("reference_id", "String")], "fields": [
        ("blob_id", "String", True, None), ("reference_type", "String", True, None),
        ("reference_id", "String", True, None), ("role", "String", False, "attachment")]},
    {"name": "ExchangeRate", "table": "exchange_rates", "path": "exchange-rates", "filters": [("from_currency", "String"), ("to_currency", "String")], "fields": [
        ("from_currency", "String", True, None), ("to_currency", "String", True, None), ("rate", "f64", True, None),
        ("rate_date", "String", True, None), ("source", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "Subscription", "table": "subscriptions", "path": "subscriptions",
     "filters": [("status", "String"), ("billing_cycle", "String"), ("category", "String"), ("website_id", "String"), ("person_id", "String")],
     "fields": [
        ("name", "String", True, None), ("description", "Option<String>", False, None),
        ("person_id", "String", False, "me"),
        ("amount", "f64", True, None), ("currency", "String", False, "USD"),
        ("billing_cycle", "String", False, "monthly"), ("status", "String", False, "active"),
        ("start_date", "Option<String>", False, None), ("next_billing_date", "Option<String>", False, None),
        ("cancel_reminder_date", "Option<String>", False, None),
        ("end_date", "Option<String>", False, None), ("auto_renew", "bool", False, "true"),
        ("category", "Option<String>", False, None),
        ("website_id", "Option<String>", False, None),
        ("website_account_id", "Option<String>", False, None),
        ("url", "Option<String>", False, None), ("notes", "Option<String>", False, None)]},
    {"name": "SubscriptionInvoice", "table": "subscription_invoices", "path": "subscription-invoices",
     "filters": [("subscription_id", "String"), ("status", "String"), ("person_id", "String")], "fields": [
        ("subscription_id", "String", True, None), ("person_id", "String", False, "me"),
        ("period_start", "Option<String>", False, None), ("period_end", "Option<String>", False, None),
        ("amount", "f64", True, None), ("currency", "String", False, "USD"),
        ("due_date", "Option<String>", False, None), ("paid_date", "Option<String>", False, None),
        ("status", "String", False, "pending"), ("description", "Option<String>", False, None),
        ("invoice_number", "Option<String>", False, None), ("invoice_url", "Option<String>", False, None)]},
    {"name": "Wallet", "table": "wallets", "path": "wallets",
     "filters": [("network", "String"), ("person_id", "String"), ("is_active", "bool")],
     "fields": [
        ("name", "String", True, None), ("network", "String", True, None),
        ("address", "String", True, None), ("person_id", "String", False, "me"),
        ("is_active", "bool", False, "true"),
        ("native_balance", "Option<String>", False, None), ("native_symbol", "Option<String>", False, None),
        ("last_synced_at", "Option<String>", False, None), ("explorer_url", "Option<String>", False, None),
        ("notes", "Option<String>", False, None)]},
    {"name": "Payout", "table": "payouts", "path": "payouts",
     "filters": [("person_id", "String"), ("project_id", "String"), ("status", "String"), ("frequency", "String")],
     "fields": [
        ("name", "String", True, None),
        ("person_id", "String", True, None),
        ("project_id", "Option<String>", False, None),
        ("amount", "f64", True, None), ("currency", "String", False, "USD"),
        ("frequency", "String", False, "monthly"),
        ("payment_day", "Option<i64>", False, None),
        ("status", "String", False, "active"),
        ("start_date", "Option<String>", False, None),
        ("next_payment_date", "Option<String>", False, None),
        ("end_date", "Option<String>", False, None),
        ("description", "Option<String>", False, None),
        ("notes", "Option<String>", False, None)]},
    {"name": "WalletTransaction", "table": "wallet_transactions", "path": "wallet-transactions",
     "filters": [("wallet_id", "String"), ("person_id", "String"), ("payout_id", "String"), ("direction", "String"), ("status", "String")],
     "fields": [
        ("wallet_id", "String", True, None), ("person_id", "String", False, "me"),
        ("payout_id", "Option<String>", False, None),
        ("tx_hash", "String", True, None), ("direction", "String", False, "unknown"),
        ("amount", "String", True, None), ("asset_symbol", "String", False, "UNKNOWN"),
        ("amount_usd", "Option<f64>", False, None),
        ("exchange_rate_usd", "Option<f64>", False, None),
        ("asset_contract", "Option<String>", False, None),
        ("from_address", "Option<String>", False, None), ("to_address", "Option<String>", False, None),
        ("fee_amount", "Option<String>", False, None), ("status", "String", False, "confirmed"),
        ("block_height", "Option<i64>", False, None), ("tx_timestamp", "Option<String>", False, None),
        ("explorer_url", "Option<String>", False, None), ("notes", "Option<String>", False, None),
        ("category", "Option<String>", False, None),
        ("ignored", "bool", False, "false"),
        ("raw_json", "Option<String>", False, None)]},
    {"name": "ServerActivity", "table": "server_activities", "path": "server-activities", "filters": [("server_id", "String")], "fields": [
        ("server_id", "String", True, None), ("action_type", "String", True, None), ("description", "Option<String>", False, None),
        ("metadata", "Option<String>", False, None), ("performed_by", "String", False, "me"), ("ip_address", "Option<String>", False, None), ("user_agent", "Option<String>", False, None)]},
    {"name": "Tag", "table": "tags", "path": "tags", "fields": [
        ("name", "String", True, None), ("color", "Option<String>", False, None), ("description", "Option<String>", False, None)]},
    {"name": "TagAssignment", "table": "tag_assignments", "path": "tag-assignments",
     "filters": [("tag_id", "String"), ("taggable_type", "String"), ("taggable_id", "String")], "fields": [
        ("tag_id", "String", True, None), ("taggable_type", "String", True, None), ("taggable_id", "String", True, None),
        ("assigned_by", "String", False, "me"), ("notes", "Option<String>", False, None)]},
]

COMPOSITE = [
    {"name": "ServerProject", "table": "server_projects", "path": "server-projects",
     "filters": [("server_id", "String"), ("project_id", "String")],
     "keys": [("server_id", "String"), ("project_id", "String")],
     "fields": [("role", "Option<String>", False, None), ("assigned_at", "Option<String>", False, None)]},
    {"name": "ProjectPerson", "table": "project_people", "path": "project-people",
     "filters": [("project_id", "String"), ("person_id", "String")],
     "keys": [("project_id", "String"), ("person_id", "String")],
     "fields": [("role", "Option<String>", False, None), ("notes", "Option<String>", False, None), ("assigned_at", "Option<String>", False, None)]},
    {"name": "ProjectDomain", "table": "project_domains", "path": "project-domains",
     "filters": [("project_id", "String"), ("domain_id", "String")],
     "keys": [("project_id", "String"), ("domain_id", "String")],
     "fields": [("role", "Option<String>", False, None), ("assigned_at", "Option<String>", False, None)]},
    {"name": "ProjectDnsRecord", "table": "project_dns_records", "path": "project-dns-records",
     "filters": [("project_id", "String"), ("dns_record_id", "String")],
     "keys": [("project_id", "String"), ("dns_record_id", "String")],
     "fields": [("role", "Option<String>", False, None), ("assigned_at", "Option<String>", False, None)]},
]


def snake(name: str) -> str:
    out = []
    for i, c in enumerate(name):
        if c.isupper() and i > 0:
            out.append("_")
        out.append(c.lower())
    return "".join(out)


def inner_type(t: str) -> str:
    if t.startswith("Option<"):
        return t[7:-1]
    return t


def model_type(t: str) -> str:
    return "bool" if t == "bool" else t


def row_expr(field: str, t: str) -> str:
    if t == "bool":
        return f'crate::types::int_to_bool(row.get::<i64, _>("{field}"))'
    return f'row.get("{field}")'


def model_field_attr(table: str, fname: str) -> str:
    schema_type = FIELD_ENUM_SCHEMA_TYPES.get((table, fname))
    if schema_type:
        return f"    #[schema(value_type = {schema_type})]\n"
    return ""


def enum_validate_after_assign(table: str, fname: str) -> str:
    validator = FIELD_ENUM_VALIDATORS.get((table, fname))
    if not validator:
        return ""
    return f"    {fname} = {validator}(&{fname})?;\n"


def resolve_create(fname: str, ftype: str, default, table: str = "") -> str:
    binding = f"let {'mut ' if FIELD_ENUM_VALIDATORS.get((table, fname)) else ''}{fname}"
    # Special default: resolve bootstrap "Me" person for person_id when omitted/blank.
    # (Do not treat free-text defaults like performed_by="me" as person IDs.)
    if default == "me" and fname == "person_id":
        return f"""{binding} = match req.{fname}.as_deref().map(str::trim).filter(|value| !value.is_empty()) {{
        Some(id) => id.to_string(),
        None => crate::me_person::ensure_me_person(pool).await?.id,
    }};"""
    # Wallets: fill explorer_url from network + address when not provided.
    if table == "wallets" and fname == "explorer_url":
        return f"""{binding} = match req.explorer_url.as_deref().map(str::trim).filter(|value| !value.is_empty()) {{
        Some(url) => Some(url.to_string()),
        None => {{
            let url = crate::wallet_networks::explorer_address_url(&network, &address);
            if url.is_empty() {{ None }} else {{ Some(url) }}
        }}
    }};"""
    if default is not None:
        if ftype == "bool":
            val = "true" if default == "true" else "false"
            return f"{binding} = req.{fname}.unwrap_or({val});"
        if ftype == "i64":
            return f"{binding} = req.{fname}.unwrap_or({default});"
        if ftype == "String":
            return f'{binding} = req.{fname}.unwrap_or_else(|| "{default}".to_string());'
        inner = inner_type(ftype)
        if inner == "String":
            return f'{binding} = req.{fname}.unwrap_or_else(|| Some("{default}".to_string()));'
    if ftype == "Option<String>" and fname == "granted_at":
        return f"{binding} = req.{fname}.or_else(|| Some(types::now()));"
    if ftype.startswith("Option<"):
        return f"{binding} = req.{fname};"
    return f"{binding} = req.{fname};"


def bind_create(fname: str, ftype: str) -> str:
    if ftype == "bool":
        return f".bind(crate::types::bool_to_int({fname}))"
    return f".bind({fname})"


# Optional string fields that treat "" as SQL NULL on update (clear value).
CLEARABLE_STRING_FIELDS = {"photo_blob_id", "category"}

# After create/update, run extra side effects (must use `created` / `updated` local).
POST_SAVE_HOOKS = {
    "subscriptions": (
        "    crate::subscription_fields::ensure_subscription_bills(pool, &created).await?;\n"
    ),
}


def push_update(fname: str, ftype: str, table: str = "") -> str:
    inner = inner_type(ftype) if ftype.startswith("Option<") else ftype
    validator = FIELD_ENUM_VALIDATORS.get((table, fname))
    if validator:
        return f"""    if let Some(ref v) = req.{fname} {{
        let validated = {validator}(v)?;
        qb.push(", {fname} = ");
        qb.push_bind(validated);
    }}"""
    if inner == "bool":
        return f"""    if let Some(v) = req.{fname} {{
        qb.push(", {fname} = ");
        qb.push_bind(crate::types::bool_to_int(v));
    }}"""
    if inner == "i64":
        return f"""    if let Some(v) = req.{fname} {{
        qb.push(", {fname} = ");
        qb.push_bind(v);
    }}"""
    if inner == "f64":
        return f"""    if let Some(v) = req.{fname} {{
        qb.push(", {fname} = ");
        qb.push_bind(v);
    }}"""
    if fname in CLEARABLE_STRING_FIELDS:
        return f"""    if let Some(ref v) = req.{fname} {{
        qb.push(", {fname} = ");
        if v.trim().is_empty() {{
            qb.push_bind(None::<String>);
        }} else {{
            qb.push_bind(v);
        }}
    }}"""
    return f"""    if let Some(ref v) = req.{fname} {{
        qb.push(", {fname} = ");
        qb.push_bind(v);
    }}"""


def push_filter(fname: str, ftype: str) -> str:
    if ftype == "i64":
        return f"""    if let Some(v) = params.{fname} {{
        qb.push(" AND {fname} = ");
        qb.push_bind(v);
    }}"""
    return f"""    if let Some(ref v) = params.{fname} {{
        qb.push(" AND {fname} = ");
        qb.push_bind(v);
    }}"""


def create_dto_field(fname, ftype, required, _default):
    inner = inner_type(ftype)
    if required:
        return f"    pub {fname}: {ftype},"
    return f"    pub {fname}: Option<{inner}>,"


def update_dto_field(fname, ftype, _required, _default):
    inner = inner_type(ftype) if not ftype.startswith("Option<") else inner_type(ftype)
    return f"    pub {fname}: Option<{inner}>,"


def tag_label(api_path: str) -> str:
    return api_path.replace("-", " ").title()


TITLE_OVERRIDE = {
    "blobs": "Blob Manager",
    "blob-references": "Blob References",
    "person-keys": "Managed Keys",
    "person-key-access": "Key Access",
    "server-service-accounts": "Service Accounts",
    "server-systemd-units": "Systemd Units",
}

FIELD_ENUMS = {
    "servers": {
        "status": ["active", "shutdown", "inactive", "deleted", "provisioning"],
    },
    "subscriptions": {
        "billing_cycle": ["weekly", "monthly", "quarterly", "yearly"],
        "status": ["active", "paused", "cancelled", "trial"],
    },
    "payouts": {
        "frequency": ["weekly", "biweekly", "monthly", "quarterly", "yearly", "one_time"],
        "status": ["active", "paused", "ended"],
    },
    "wallets": {
        "network": [
            "bitcoin", "litecoin", "dogecoin", "ethereum", "polygon", "arbitrum",
            "optimism", "base", "bsc", "avalanche", "solana", "tron", "ton",
            "sui", "cosmos", "near",
        ],
    },
    "wallet_transactions": {
        "direction": ["in", "out", "self", "unknown"],
        "status": ["confirmed", "pending", "failed"],
    },
}

FIELD_ENUM_SCHEMA_TYPES = {
    ("servers", "status"): "crate::server_status::ServerStatus",
    ("subscriptions", "billing_cycle"): "crate::subscription_fields::BillingCycle",
    ("subscriptions", "status"): "crate::subscription_fields::SubscriptionStatus",
    ("payouts", "frequency"): "crate::payout_fields::PayoutFrequency",
    ("payouts", "status"): "crate::payout_fields::PayoutStatus",
    ("wallets", "network"): "crate::wallet_networks::WalletNetwork",
    ("people", "wallet_network"): "crate::wallet_networks::WalletNetwork",
    ("wallet_transactions", "direction"): "crate::wallet_sync::TxDirection",
    ("wallet_transactions", "status"): "crate::wallet_sync::TxStatus",
}

FIELD_ENUM_VALIDATORS = {
    ("servers", "status"): "crate::server_status::validated",
    ("subscriptions", "billing_cycle"): "crate::subscription_fields::validated_billing_cycle",
    ("subscriptions", "status"): "crate::subscription_fields::validated_status",
    ("payouts", "frequency"): "crate::payout_fields::validated_frequency",
    ("payouts", "status"): "crate::payout_fields::validated_status",
    ("wallets", "network"): "crate::wallet_networks::validated",
    # Optional on people — only validate when provided (see resolve_create / update hooks).
    ("wallet_transactions", "direction"): "crate::wallet_sync::validated_direction",
    ("wallet_transactions", "status"): "crate::wallet_sync::validated_tx_status",
}

FRONTEND_GROUPS = [
    ("Core", ["providers", "provider-accounts", "cloudflare-accounts", "linode-accounts", "hetzner-accounts", "ovh-accounts", "azure-accounts", "arvan-accounts", "blobs", "projects"]),
    ("People", ["people"]),
    ("Websites", ["websites", "website-accounts"]),
    ("Domains", ["domains", "dns-records", "domain-activities", "porkbun-accounts"]),
    ("Servers", [
        "servers", "person-keys", "person-key-access", "server-access",
        "server-services", "server-service-accounts", "server-systemd-units",
        "server-activities",
    ]),
    ("Finance", [
        "domain-invoices", "server-invoices", "hetzner-invoices",
        "subscriptions", "subscription-invoices",
        "payouts",
        "wallets", "wallet-transactions",
        "exchange-rates",
    ]),
    ("Relations", ["server-projects", "project-people", "project-domains", "project-dns-records", "hetzner-invoice-items", "blob-references"]),
    ("Meta", ["tags", "tag-assignments"]),
]


def section_title(api_path: str) -> str:
    return TITLE_OVERRIDE.get(api_path, tag_label(api_path))


RELATION_FIELDS = {
    "provider_id": ("/api/v1/providers", ["name"]),
    "provider_account_id": ("/api/v1/provider-accounts", ["account_name", "account_email"]),
    "person_id": ("/api/v1/people", ["full_name", "email"]),
    "website_id": ("/api/v1/websites", ["name"]),
    "owner_person_id": ("/api/v1/people", ["full_name", "email"]),
    "purchased_for_person_id": ("/api/v1/people", ["full_name", "email"]),
    "purchased_from_website_id": ("/api/v1/websites", ["name"]),
    "managed_by_website_id": ("/api/v1/websites", ["name"]),
    "registrar_provider_account_id": ("/api/v1/provider-accounts", ["account_name", "account_email"]),
    "cloudflare_account_id": ("/api/v1/cloudflare-accounts", ["account_email"]),
    "porkbun_account_id": ("/api/v1/porkbun-accounts", ["account_email", "account_name"]),
    "linode_account_id": ("/api/v1/linode-accounts", ["account_email"]),
    "hetzner_account_id": ("/api/v1/hetzner-accounts", ["account_email", "account_name"]),
    "ovh_account_id": ("/api/v1/ovh-accounts", ["account_email", "account_name"]),
    "azure_account_id": ("/api/v1/azure-accounts", ["account_email", "account_name", "subscription_name"]),
    "arvan_account_id": ("/api/v1/arvan-accounts", ["account_email", "account_name"]),
    "hetzner_invoice_id": ("/api/v1/hetzner-invoices", ["invoice_number", "invoice_date", "total_incl_vat"]),
    "domain_id": ("/api/v1/domains", ["name"]),
    "dns_record_id": ("/api/v1/dns-records", ["full_hostname", "host", "value"]),
    "server_id": ("/api/v1/servers", ["name", "hostname"]),
    "project_id": ("/api/v1/projects", ["name"]),
    "key_id": ("/api/v1/person-keys", ["key_name", "key_type"]),
    "default_key_id": ("/api/v1/person-keys", ["key_name", "key_type"]),
    "server_service_id": ("/api/v1/server-services", ["service_name"]),
    "tag_id": ("/api/v1/tags", ["name"]),
    "blob_id": ("/api/v1/blobs", ["original_filename"]),
    "photo_blob_id": ("/api/v1/blobs", ["original_filename"]),
    "website_account_id": ("/api/v1/website-accounts", ["account_name", "username"]),
    "subscription_id": ("/api/v1/subscriptions", ["name", "category", "billing_cycle"]),
    "payout_id": ("/api/v1/payouts", ["name", "amount", "frequency"]),
    "wallet_id": ("/api/v1/wallets", ["name", "network", "address"]),
}

TAGGABLE_SKIP = {
    "tags",
    "tag-assignments",
    "server-projects",
    "project-people",
    "project-domains",
    "project-dns-records",
    "hetzner-invoice-items",
}

TAG_LABEL_FIELDS = {
    "providers": ["name"],
    "provider-accounts": ["account_name", "account_email"],
    "cloudflare-accounts": ["account_email"],
    "porkbun-accounts": ["account_email", "account_name"],
    "linode-accounts": ["account_email"],
    "hetzner-accounts": ["account_email", "account_name"],
    "ovh-accounts": ["account_email", "account_name"],
    "azure-accounts": ["account_email", "account_name", "subscription_name"],
    "arvan-accounts": ["account_email", "account_name"],
    "projects": ["name"],
    "people": ["full_name", "email"],
    "person-keys": ["key_name", "key_type"],
    "person-key-access": ["access_role"],
    "websites": ["name"],
    "website-accounts": ["account_name"],
    "domains": ["name"],
    "dns-records": ["full_hostname", "host", "value"],
    "domain-activities": ["action_type", "description"],
    "servers": ["name", "hostname"],
    "server-access": ["username", "access_method"],
    "server-services": ["service_name"],
    "server-service-accounts": ["account_name"],
    "server-systemd-units": ["unit_name"],
    "server-activities": ["action_type"],
    "domain-invoices": ["invoice_number", "description"],
    "server-invoices": ["invoice_number", "description"],
    "hetzner-invoices": ["invoice_number", "invoice_date", "total_incl_vat"],
    "hetzner-invoice-items": ["product_code", "description", "total_excl_vat"],
    "blobs": ["original_filename"],
    "blob-references": ["reference_type", "role"],
    "exchange-rates": ["from_currency", "to_currency"],
    "subscriptions": ["name", "category", "billing_cycle"],
    "subscription-invoices": ["invoice_number", "description"],
    "payouts": ["name", "amount", "frequency"],
    "wallets": ["name", "network", "address"],
    "wallet-transactions": ["tx_hash", "asset_symbol", "amount"],
}


def taggable_type_value(path: str) -> str | None:
    if path in TAGGABLE_SKIP:
        return None
    return path.replace("-", "_")


def build_taggable_types() -> list[tuple[str, str, list[str]]]:
    items = []
    for entity in ENTITIES:
        path = entity["path"]
        value = taggable_type_value(path)
        if value is None:
            continue
        labels = TAG_LABEL_FIELDS.get(path, ["name"])
        items.append((value, f"/api/v1/{path}", labels))
    return items


TAGGABLE_TYPES = build_taggable_types()


def gen_relations_ts() -> str:
    lines = [
        "export type RelationConfig = {",
        "  path: string",
        "  labelFields: string[]",
        "}",
        "",
        "export type TaggableType = {",
        "  value: string",
        "  label: string",
        "  path: string",
        "  labelFields: string[]",
        "}",
        "",
        "export const fieldRelations: Record<string, RelationConfig> = {",
    ]
    for field, (path, labels) in RELATION_FIELDS.items():
        label_json = ", ".join(f"'{label}'" for label in labels)
        lines.append(f"  {field}: {{ path: '{path}', labelFields: [{label_json}] }},")
    lines += [
        "}",
        "",
        "export const taggableTypes: TaggableType[] = [",
    ]
    for value, path, labels in TAGGABLE_TYPES:
        label_json = ", ".join(f"'{label}'" for label in labels)
        label = section_title(path.removeprefix("/api/v1/"))
        lines.append(
            f"  {{ value: '{value}', label: '{label}', "
            f"path: '{path}', labelFields: [{label_json}] }},"
        )
    lines += [
        "]",
        "",
        "export function isRelationField(name: string): boolean {",
        "  return name in fieldRelations || name === 'taggable_id'",
        "}",
        "",
    ]
    return "\n".join(lines)


def gen_sections_ts() -> str:
    api_paths = {e["path"] for e in ENTITIES + COMPOSITE}
    grouped_paths = [path for _, paths in FRONTEND_GROUPS for path in paths]
    if set(grouped_paths) != api_paths:
        missing = api_paths - set(grouped_paths)
        extra = set(grouped_paths) - api_paths
        raise RuntimeError(f"frontend section mismatch missing={missing} extra={extra}")

    lines = [
        "export type Section = {",
        "  id: string",
        "  title: string",
        "  path: string",
        "  group: string",
        "  taggableType?: string",
        "}",
        "",
        "export const sections: Section[] = [",
    ]
    for group, paths in FRONTEND_GROUPS:
        for path in paths:
            title = section_title(path)
            taggable = taggable_type_value(path)
            taggable_part = f", taggableType: '{taggable}'" if taggable else ""
            lines.append(
                f"  {{ id: '{path}', title: '{title}', path: '/api/v1/{path}', "
                f"group: '{group}'{taggable_part} }},"
            )
    lines += [
        "]",
        "",
        "export function findSection(id: string): Section | undefined {",
        "  return sections.find((section) => section.id === id)",
        "}",
        "",
        "export function findSectionByPath(path: string): Section | undefined {",
        "  return sections.find((section) => section.path === path)",
        "}",
        "",
        "export function groupedSections() {",
        "  const groups = [...new Set(sections.map((s) => s.group))]",
        "  return groups.map((group) => ({",
        "    group,",
        "    items: sections.filter((s) => s.group === group),",
        "  }))",
        "}",
        "",
    ]
    return "\n".join(lines)


def utoipa_query_params(filters) -> str:
    if not filters:
        return ""
    params = ",\n        ".join(
        f'("{f[0]}" = Option<{f[1]}>, Query, description = "Filter by {f[0]}")' for f in filters
    )
    return f"    params(\n        {params}\n    ),"


def key_arg_type(rust_type: str) -> str:
    return "&str" if rust_type == "String" else rust_type


def utoipa_path_params(keys) -> str:
    params = ",\n        ".join(
        f'("{k[0]}" = {k[1]}, Path, description = "{k[0]}")' for k in keys
    )
    return f"    params(\n        {params}\n    ),"


def upsert_update_field(fname: str, ftype: str, required: bool) -> str:
    if required and not ftype.startswith("Option<"):
        return f"{fname}: Some(req.{fname})"
    return f"{fname}: req.{fname}"


def upsert_key_resolve(fname: str, ftype: str, default) -> str:
    if default is not None and ftype == "String":
        return (
            f"let {fname} = req.{fname}.clone()"
            f'.unwrap_or_else(|| "{default}".to_string());'
        )
    if ftype.startswith("Option<"):
        return f"let {fname} = req.{fname}.clone();"
    return f"let {fname} = req.{fname}.clone();"


def gen_upsert_block(name: str, table: str, fields, upsert_key, create_vars, create_validations, create_binds, col_list, placeholders) -> str:
    key_field_map = {f[0]: f for f in fields}
    find_binds = "\n    ".join(f".bind({k})" for k in upsert_key)
    find_where = " AND ".join(f"{k} = ?" for k in upsert_key)
    key_resolves = "\n    ".join(
        upsert_key_resolve(k, key_field_map[k][1], key_field_map[k][3]) for k in upsert_key
    )
    non_key_fields = [f for f in fields if f[0] not in upsert_key]
    upsert_update_fields = ",\n                ".join(
        upsert_update_field(f[0], f[1], f[2]) for f in non_key_fields
    )
    return f"""pub async fn find_by_natural_key(
    pool: &SqlitePool,
    {", ".join(f"{k}: &str" for k in upsert_key)},
) -> AppResult<Option<{name}>> {{
    let row = sqlx::query(
        "SELECT * FROM {table} WHERE {find_where}",
    )
    {find_binds}
    .fetch_optional(pool)
    .await?;
    Ok(row.as_ref().map(from_row))
}}

async fn insert(pool: &SqlitePool, req: Create{name}) -> AppResult<{name}> {{
    {create_vars}{create_validations}    let id = ids::generate(pool, "{table}").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO {table} (id, {col_list}, created_at, updated_at) VALUES (?, {placeholders}, ?, ?)"
    )
        .bind(&id)
{create_binds}
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_id(pool, &id).await
}}

/// Creates a record, or updates the existing row for the same natural key.
pub async fn create(pool: &SqlitePool, req: Create{name}) -> AppResult<{name}> {{
    {key_resolves}

    if let Some(existing) = find_by_natural_key(
        pool,
        {", ".join(f"&{k}" for k in upsert_key)},
    )
    .await?
    {{
        return update(
            pool,
            &existing.id,
            Update{name} {{
                {upsert_update_fields},
                ..Default::default()
            }},
        )
        .await;
    }}

    insert(pool, req).await
}}"""


def gen_dns_record_list_body(list_sig: str, filter_build: str) -> str:
    return f"""async fn cleanup_orphan_server_dns_links(
    pool: &SqlitePool,
    server_id: &str,
) -> AppResult<()> {{
    let now = types::now();
    sqlx::query(
        "UPDATE dns_records SET server_id = NULL, updated_at = ?
         WHERE server_id = ?
           AND domain_id NOT IN (SELECT id FROM domains)",
    )
    .bind(&now)
    .bind(server_id)
    .execute(pool)
    .await?;
    Ok(())
}}

fn dedupe_server_dns_records(records: Vec<DnsRecord>) -> Vec<DnsRecord> {{
    use std::collections::HashMap;

    let mut best_by_key: HashMap<String, DnsRecord> = HashMap::new();
    for record in records {{
        let hostname = record
            .full_hostname
            .as_deref()
            .unwrap_or(&record.host)
            .trim()
            .to_lowercase();
        let key = format!("{{}}:{{}}", hostname, record.record_type.to_uppercase());
        match best_by_key.get(&key) {{
            None => {{
                best_by_key.insert(key, record);
            }}
            Some(existing) => {{
                if record.updated_at > existing.updated_at {{
                    best_by_key.insert(key, record);
                }}
            }}
        }}
    }}

    let mut out: Vec<DnsRecord> = best_by_key.into_values().collect();
    out.sort_by(|a, b| a.created_at.cmp(&b.created_at));
    out
}}

{list_sig} {{
    if let Some(ref server_id) = params.server_id {{
        cleanup_orphan_server_dns_links(pool, server_id).await?;
    }}

    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM dns_records WHERE 1=1");
{filter_build}
    if params.server_id.is_some() {{
        qb.push(" AND domain_id IN (SELECT id FROM domains)");
    }}
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    let mut records: Vec<DnsRecord> = rows.iter().map(from_row).collect();
    if params.server_id.is_some() {{
        records = dedupe_server_dns_records(records);
    }}
    Ok(records)
}}"""


def gen_entity(e: dict) -> str:
    name, table, path = e["name"], e["table"], e["path"]
    fields = e["fields"]
    filters = e.get("filters", [])
    upsert_key = e.get("upsert_key", [])
    list_server_dedupe = e.get("list_server_dedupe", False)
    col_list = ", ".join(f[0] for f in fields)
    placeholders = ", ".join("?" * len(fields))

    filter_struct = ""
    list_sig = f"pub async fn list(pool: &SqlitePool) -> AppResult<Vec<{name}>>"
    list_call = "list(&state.pool())"
    filter_build = ""
    list_utoipa_params = ""

    if filters:
        filter_struct = "#[derive(Debug, Deserialize, Default, ToSchema)]\npub struct {0}ListParams {{\n{1}\n}}\n\n".format(
            name, "\n".join(f"    pub {f[0]}: Option<{f[1]}>," for f in filters))
        list_sig = f"pub async fn list(pool: &SqlitePool, params: &{name}ListParams) -> AppResult<Vec<{name}>>"
        list_handler_sig = f"pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<{name}ListParams>)"
        list_call = "list(&state.pool(), &params)"
        filter_build = "\n".join(push_filter(f[0], f[1]) for f in filters)
        list_utoipa_params = utoipa_query_params(filters)
    else:
        list_handler_sig = "pub(crate) async fn list_handler(State(state): State<AppState>)"

    if list_server_dedupe:
        list_body = gen_dns_record_list_body(list_sig, filter_build)
    else:
        list_body = f"""{list_sig} {{
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM {table} WHERE 1=1");
{filter_build}
    qb.push(" ORDER BY created_at");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}}"""

    create_vars = "\n".join(
        resolve_create(f[0], f[1], f[3], table) for f in fields
    ) + ("\n" if fields else "")
    create_validations = "".join(
        enum_validate_after_assign(table, f[0]) for f in fields
    )
    create_binds = "\n".join(f"        {bind_create(f[0], f[1])}" for f in fields)
    update_pushes = "\n".join(push_update(f[0], f[1], table) for f in fields)
    if upsert_key:
        create_body = gen_upsert_block(
            name, table, fields, upsert_key, create_vars, create_validations, create_binds, col_list, placeholders
        )
    else:
        post_create = POST_SAVE_HOOKS.get(table, "")
        create_body = f"""pub async fn create(pool: &SqlitePool, req: Create{name}) -> AppResult<{name}> {{
    {create_vars}{create_validations}    let id = ids::generate(pool, "{table}").await?;
    let now = types::now();
    sqlx::query(
        "INSERT INTO {table} (id, {col_list}, created_at, updated_at) VALUES (?, {placeholders}, ?, ?)"
    )
        .bind(&id)
{create_binds}
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    let created = find_by_id(pool, &id).await?;
{post_create}    Ok(created)
}}"""

    query_import = ", Query" if filters else ""
    post_update = POST_SAVE_HOOKS.get(table, "")
    return f'''//! {name} entity — repository functions and HTTP handlers.

use axum::{{extract::{{Path{query_import}, State}}, routing::get as route_get, Json, Router}};
use serde::{{Deserialize, Serialize}};
use sqlx::{{QueryBuilder, Row, SqlitePool}};
use utoipa::ToSchema;

use crate::{{
    api::DeleteResponse,
    error::{{AppError, AppResult, ErrorBody}},
    ids,
    state::AppState,
    types,
}};

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct {name} {{
    pub id: String,
{chr(10).join(f"{model_field_attr(table, f[0])}    pub {f[0]}: {model_type(f[1])}," for f in fields)}
    pub created_at: String,
    pub updated_at: String,
}}

#[derive(Debug, Deserialize, ToSchema)]
pub struct Create{name} {{
{chr(10).join(f"{model_field_attr(table, f[0])}{create_dto_field(*f)}" for f in fields)}
}}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct Update{name} {{
{chr(10).join(f"{model_field_attr(table, f[0])}{update_dto_field(*f)}" for f in fields)}
}}

{filter_struct}fn from_row(row: &sqlx::sqlite::SqliteRow) -> {name} {{
    {name} {{
        id: row.get("id"),
        {", ".join(f"{f[0]}: {row_expr(f[0], f[1])}" for f in fields)},
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }}
}}

{list_body}

pub async fn find_by_id(pool: &SqlitePool, id: &str) -> AppResult<{name}> {{
    ids::validate_for_table(pool, "{table}", id).await?;
    let row = sqlx::query("SELECT * FROM {table} WHERE id = ?")
        .bind(id)
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("{snake(name)}", id))?;
    Ok(from_row(&row))
}}

{create_body}

pub async fn update(pool: &SqlitePool, id: &str, req: Update{name}) -> AppResult<{name}> {{
    let _existing = find_by_id(pool, id).await?;
    let mut qb = QueryBuilder::new("UPDATE {table} SET updated_at = ");
    qb.push_bind(types::now());
{update_pushes}
    qb.push(" WHERE id = ");
    qb.push_bind(id);
    qb.build().execute(pool).await?;
    let updated = find_by_id(pool, id).await?;
{post_update.replace("created", "updated") if post_update else ""}    Ok(updated)
}}

pub async fn delete(pool: &SqlitePool, id: &str) -> AppResult<()> {{
    let result = sqlx::query("DELETE FROM {table} WHERE id = ?")
        .bind(id)
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {{
        return Err(AppError::not_found("{snake(name)}", id));
    }}
    Ok(())
}}

#[utoipa::path(
    get,
    path = "/api/v1/{path}",
    tag = "{tag_label(path)}",
{list_utoipa_params}    responses(
        (status = 200, description = "List {tag_label(path)}", body = Vec<{name}>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
{list_handler_sig} -> AppResult<Json<Vec<{name}>>> {{
    Ok(Json({list_call}.await?))
}}

#[utoipa::path(
    get,
    path = "/api/v1/{path}/{{id}}",
    tag = "{tag_label(path)}",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Get by ID", body = {name}),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<{name}>> {{
    Ok(Json(find_by_id(&state.pool(), &id).await?))
}}

#[utoipa::path(
    post,
    path = "/api/v1/{path}",
    tag = "{tag_label(path)}",
    request_body = Create{name},
    responses(
        (status = 200, description = "Created", body = {name}),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<Create{name}>) -> AppResult<Json<{name}>> {{
    Ok(Json(create(&state.pool(), req).await?))
}}

#[utoipa::path(
    put,
    path = "/api/v1/{path}/{{id}}",
    tag = "{tag_label(path)}",
    params(("id" = String, Path, description = "Record ID")),
    request_body = Update{name},
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = {name}),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, Path(id): Path<String>, Json(req): Json<Update{name}>) -> AppResult<Json<{name}>> {{
    Ok(Json(update(&state.pool(), &id, req).await?))
}}

#[utoipa::path(
    delete,
    path = "/api/v1/{path}/{{id}}",
    tag = "{tag_label(path)}",
    params(("id" = String, Path, description = "Record ID")),
    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, Path(id): Path<String>) -> AppResult<Json<DeleteResponse>> {{
    delete(&state.pool(), &id).await?;
    Ok(Json(DeleteResponse {{ deleted: true, id: Some(id) }}))
}}

pub fn routes() -> Router<AppState> {{
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{{id}}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}}
'''


def gen_composite(e: dict) -> str:
    name, table, path = e["name"], e["table"], e["path"]
    keys, fields = e["keys"], e["fields"]
    filters = e.get("filters", [])
    key_names = [k[0] for k in keys]
    all_cols = key_names + [f[0] for f in fields]
    col_list = ", ".join(all_cols)
    placeholders = ", ".join("?" * len(all_cols))
    path_params = "/".join(f"{{{k[0]}}}" for k in keys)
    handler_params = f"Path(keys): Path<{name}Key>"
    where_clause = " AND ".join(f"{k[0]} = ?" for k in keys)
    get_args = ", ".join(f"{k[0]}: {key_arg_type(k[1])}" for k in keys)
    get_call = ", ".join(k[0] for k in keys)
    get_binds = "\n".join(f"        .bind({k[0]})" for k in keys)
    create_key_binds = "\n".join(
        f"        .bind(&req.{k[0]})" if k[1] == "String" else f"        .bind(req.{k[0]})"
        for k in keys
    )
    create_find_call = ", ".join(
        f"&req.{k[0]}" if k[1] == "String" else f"req.{k[0]}" for k in keys
    )
    handler_find_call = ", ".join(
        f"&keys.{k[0]}" if k[1] == "String" else f"keys.{k[0]}" for k in keys
    )
    delete_find_call = ", ".join(
        f"&keys.{k[0]}" if k[1] == "String" else f"keys.{k[0]}" for k in keys
    )
    update_pushes = "\n".join(push_update(f[0], f[1]) for f in fields)

    filter_struct = ""
    list_sig = f"pub async fn list(pool: &SqlitePool) -> AppResult<Vec<{name}>>"
    list_call = "list(&state.pool())"
    filter_build = ""
    list_utoipa_params = ""
    query_import = ", Query" if filters else ""
    composite_path = f"/api/v1/{path}/" + "/".join(f"{{{k[0]}}}" for k in keys)

    if filters:
        filter_struct = "#[derive(Debug, Deserialize, Default, ToSchema)]\npub struct {0}ListParams {{\n{1}\n}}\n\n".format(
            name, "\n".join(f"    pub {f[0]}: Option<{f[1]}>," for f in filters))
        list_sig = f"pub async fn list(pool: &SqlitePool, params: &{name}ListParams) -> AppResult<Vec<{name}>>"
        list_handler_sig = f"pub(crate) async fn list_handler(State(state): State<AppState>, Query(params): Query<{name}ListParams>)"
        list_call = "list(&state.pool(), &params)"
        filter_build = "\n".join(push_filter(f[0], f[1]) for f in filters)
        list_utoipa_params = utoipa_query_params(filters)
    else:
        list_handler_sig = "pub(crate) async fn list_handler(State(state): State<AppState>)"

    list_body = f"""{list_sig} {{
    let mut qb = sqlx::QueryBuilder::new("SELECT * FROM {table} WHERE 1=1");
{filter_build}
    qb.push(" ORDER BY {key_names[0]}");
    let rows = qb.build().fetch_all(pool).await?;
    Ok(rows.iter().map(from_row).collect())
}}"""

    return f'''//! {name} entity — repository functions and HTTP handlers.

use axum::{{extract::{{Path{query_import}, State}}, routing::get as route_get, Json, Router}};
use serde::{{Deserialize, Serialize}};
use sqlx::{{QueryBuilder, Row, SqlitePool}};
use utoipa::ToSchema;

use crate::{{
    api::DeleteResponse,
    error::{{AppError, AppResult, ErrorBody}},
    state::AppState,
    types,
}};

#[derive(Debug, Serialize, Deserialize, Clone, ToSchema)]
pub struct {name} {{
{chr(10).join(f"    pub {k[0]}: {k[1]}," for k in keys)}
{chr(10).join(f"    pub {f[0]}: {model_type(f[1])}," for f in fields)}
    pub created_at: String,
    pub updated_at: String,
}}

#[derive(Debug, Deserialize, ToSchema)]
pub struct Create{name} {{
{chr(10).join(f"    pub {k[0]}: {k[1]}," for k in keys)}
{chr(10).join(create_dto_field(*f) for f in fields)}
}}

#[derive(Debug, Deserialize, Default, ToSchema)]
pub struct Update{name} {{
{chr(10).join(update_dto_field(*f) for f in fields)}
}}

#[derive(Debug, Deserialize, ToSchema)]
pub struct {name}Key {{
{chr(10).join(f"    pub {k[0]}: {k[1]}," for k in keys)}
}}

{filter_struct}fn from_row(row: &sqlx::sqlite::SqliteRow) -> {name} {{
    {name} {{
        {", ".join(f"{k[0]}: row.get(\"{k[0]}\")" for k in keys)},
        {", ".join(f"{f[0]}: {row_expr(f[0], f[1])}" for f in fields)},
        created_at: row.get("created_at"),
        updated_at: row.get("updated_at"),
    }}
}}

{list_body}

pub async fn find_by_key(pool: &SqlitePool, {get_args}) -> AppResult<{name}> {{
    let row = sqlx::query("SELECT * FROM {table} WHERE {where_clause}")
{get_binds}
        .fetch_optional(pool)
        .await?
        .ok_or_else(|| AppError::not_found("{snake(name)}", {keys[0][0]}))?;
    Ok(from_row(&row))
}}

pub async fn create(pool: &SqlitePool, req: Create{name}) -> AppResult<{name}> {{
    {chr(10).join(resolve_create(f[0], f[1], f[3]) for f in fields)}
    let now = types::now();
    sqlx::query("INSERT INTO {table} ({col_list}, created_at, updated_at) VALUES ({placeholders}, ?, ?)")
{create_key_binds}
{chr(10).join(f"        {bind_create(f[0], f[1])}" for f in fields)}
        .bind(&now)
        .bind(&now)
        .execute(pool)
        .await?;
    find_by_key(pool, {create_find_call}).await
}}

pub async fn update(pool: &SqlitePool, {get_args}, req: Update{name}) -> AppResult<{name}> {{
    let _existing = find_by_key(pool, {get_call}).await?;
    let mut qb = QueryBuilder::new("UPDATE {table} SET updated_at = ");
    qb.push_bind(types::now());
{update_pushes}
{chr(10).join(f'    qb.push(" WHERE {k[0]} = ");\n    qb.push_bind({k[0]});' if i == 0 else f'    qb.push(" AND {k[0]} = ");\n    qb.push_bind({k[0]});' for i, k in enumerate(keys))}
    qb.build().execute(pool).await?;
    find_by_key(pool, {get_call}).await
}}

pub async fn delete(pool: &SqlitePool, {get_args}) -> AppResult<()> {{
    let result = sqlx::query("DELETE FROM {table} WHERE {where_clause}")
{get_binds}
        .execute(pool)
        .await?;
    if result.rows_affected() == 0 {{
        return Err(AppError::not_found("{snake(name)}", {keys[0][0]}));
    }}
    Ok(())
}}

#[utoipa::path(
    get,
    path = "/api/v1/{path}",
    tag = "{tag_label(path)}",
{list_utoipa_params}    responses(
        (status = 200, description = "List {tag_label(path)}", body = Vec<{name}>),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
{list_handler_sig} -> AppResult<Json<Vec<{name}>>> {{
    Ok(Json({list_call}.await?))
}}

#[utoipa::path(
    get,
    path = "{composite_path}",
    tag = "{tag_label(path)}",
{utoipa_path_params(keys)}    responses(
        (status = 200, description = "Get by composite key", body = {name}),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn get_handler(State(state): State<AppState>, {handler_params}) -> AppResult<Json<{name}>> {{
    Ok(Json(find_by_key(&state.pool(), {handler_find_call}).await?))
}}

#[utoipa::path(
    post,
    path = "/api/v1/{path}",
    tag = "{tag_label(path)}",
    request_body = Create{name},
    responses(
        (status = 200, description = "Created", body = {name}),
        (status = 400, description = "Bad request", body = ErrorBody),
        (status = 409, description = "Conflict", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn create_handler(State(state): State<AppState>, Json(req): Json<Create{name}>) -> AppResult<Json<{name}>> {{
    Ok(Json(create(&state.pool(), req).await?))
}}

#[utoipa::path(
    put,
    path = "{composite_path}",
    tag = "{tag_label(path)}",
{utoipa_path_params(keys)}    request_body = Update{name},
    responses(
        (status = 200, description = "Updated (PATCH also supported)", body = {name}),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn update_handler(State(state): State<AppState>, {handler_params}, Json(req): Json<Update{name}>) -> AppResult<Json<{name}>> {{
    Ok(Json(update(&state.pool(), {handler_find_call}, req).await?))
}}

#[utoipa::path(
    delete,
    path = "{composite_path}",
    tag = "{tag_label(path)}",
{utoipa_path_params(keys)}    responses(
        (status = 200, description = "Deleted", body = DeleteResponse),
        (status = 404, description = "Not found", body = ErrorBody),
        (status = 500, description = "Server error", body = ErrorBody),
    )
)]
pub(crate) async fn delete_handler(State(state): State<AppState>, {handler_params}) -> AppResult<Json<DeleteResponse>> {{
    delete(&state.pool(), {delete_find_call}).await?;
    Ok(Json(DeleteResponse {{ deleted: true, id: None }}))
}}

pub fn routes() -> Router<AppState> {{
    Router::new()
        .route("/", route_get(list_handler).post(create_handler))
        .route("/{path_params}", route_get(get_handler).put(update_handler).patch(update_handler).delete(delete_handler))
}}
'''


def gen_openapi_rs() -> str:
    paths = ["crate::app::health"]
    schemas = [
        "crate::api::HealthResponse",
        "crate::api::DeleteResponse",
        "crate::error::ErrorBody",
    ]
    tags = ['(name = "Health", description = "Service health")']

    for e in ENTITIES:
        mod = snake(e["name"])
        name = e["name"]
        paths += [
            f"crate::entities::{mod}::list_handler",
            f"crate::entities::{mod}::get_handler",
            f"crate::entities::{mod}::create_handler",
            f"crate::entities::{mod}::update_handler",
            f"crate::entities::{mod}::delete_handler",
        ]
        schemas += [
            f"crate::entities::{mod}::{name}",
            f"crate::entities::{mod}::Create{name}",
            f"crate::entities::{mod}::Update{name}",
        ]
        if e.get("filters"):
            schemas.append(f"crate::entities::{mod}::{name}ListParams")
        tags.append(f'(name = "{tag_label(e["path"])}", description = "{tag_label(e["path"])} API")')

    for e in COMPOSITE:
        mod = snake(e["name"])
        name = e["name"]
        paths += [
            f"crate::entities::{mod}::list_handler",
            f"crate::entities::{mod}::get_handler",
            f"crate::entities::{mod}::create_handler",
            f"crate::entities::{mod}::update_handler",
            f"crate::entities::{mod}::delete_handler",
        ]
        schemas += [
            f"crate::entities::{mod}::{name}",
            f"crate::entities::{mod}::Create{name}",
            f"crate::entities::{mod}::Update{name}",
            f"crate::entities::{mod}::{name}Key",
        ]
        if e.get("filters"):
            schemas.append(f"crate::entities::{mod}::{name}ListParams")
        tags.append(f'(name = "{tag_label(e["path"])}", description = "{tag_label(e["path"])} API")')

    paths_block = ",\n        ".join(paths)
    schemas_block = ",\n        ".join(schemas)
    tags_block = ",\n        ".join(tags)

    return f'''//! OpenAPI specification for the SelfOS HTTP API.

use utoipa::OpenApi;

#[derive(OpenApi)]
#[openapi(
    info(
        title = "SelfOS API",
        version = "0.1.0",
        description = "Personal Life Management App — infrastructure, domains, billing, and people API.",
    ),
    paths(
        {paths_block}
    ),
    components(
        schemas(
            {schemas_block}
        )
    ),
    tags(
        {tags_block}
    )
)]
pub struct ApiDoc;
'''


def main():
    """Write generated Rust entity modules and frontend registry files."""
    OUT.mkdir(parents=True, exist_ok=True)
    mods = []
    for e in ENTITIES:
        fname = snake(e["name"]) + ".rs"
        (OUT / fname).write_text(gen_entity(e))
        mods.append(fname.replace(".rs", ""))
    for e in COMPOSITE:
        fname = snake(e["name"]) + ".rs"
        (OUT / fname).write_text(gen_composite(e))
        mods.append(fname.replace(".rs", ""))

    mod_rs = "//! Generated entity modules — one per database table.\n\n"
    mod_rs += "pub mod " + ";\npub mod ".join(mods) + ";\n\n"
    mod_rs += "use axum::Router;\n\nuse crate::state::AppState;\n\n"
    mod_rs += "pub fn routes() -> Router<AppState> {\n    Router::new()\n"
    for e in ENTITIES:
        mod_rs += f'        .nest("/{e["path"]}", {snake(e["name"])}::routes())\n'
    for e in COMPOSITE:
        mod_rs += f'        .nest("/{e["path"]}", {snake(e["name"])}::routes())\n'
    mod_rs += "}\n"
    (OUT / "mod.rs").write_text(mod_rs)
    openapi_path = Path(__file__).parent.parent / "src" / "openapi.rs"
    openapi_path.write_text(gen_openapi_rs())
    sections_path = Path(__file__).parent.parent / "frontend" / "src" / "sections.ts"
    sections_path.write_text(gen_sections_ts())
    relations_path = Path(__file__).parent.parent / "frontend" / "src" / "relations.ts"
    relations_path.write_text(gen_relations_ts())
    print(f"Generated {len(mods)} modules + openapi.rs + frontend sections.ts + relations.ts")


if __name__ == "__main__":
    main()
