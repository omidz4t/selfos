mod common;

use axum::http::StatusCode;
use common::{get, post, test_app};
use serde_json::json;

const EXPECTED_TABLES: &[&str] = &[
    "providers",
    "provider_accounts",
    "cloudflare_accounts",
    "cloudflare_wizard_previews",
    "linode_accounts",
    "linode_wizard_previews",
    "hetzner_accounts",
    "ovh_accounts",
    "ovh_wizard_previews",
    "azure_accounts",
    "azure_wizard_previews",
    "arvan_accounts",
    "arvan_wizard_previews",
    "porkbun_accounts",
    "porkbun_wizard_previews",
    "porkbun_webhook_events",
    "hetzner_invoices",
    "hetzner_invoice_items",
    "blobs",
    "blob_references",
    "hetzner_wizard_previews",
    "projects",
    "people",
    "person_keys",
    "person_key_access",
    "websites",
    "website_accounts",
    "servers",
    "domains",
    "dns_records",
    "domain_activities",
    "domain_invoices",
    "server_projects",
    "project_people",
    "project_domains",
    "project_dns_records",
    "server_access",
    "server_services",
    "server_service_accounts",
    "server_systemd_units",
    "server_invoices",
    "exchange_rates",
    "subscriptions",
    "subscription_invoices",
    "payouts",
    "wallets",
    "wallet_transactions",
    "server_activities",
    "tags",
    "tag_assignments",
    "entity_id_types",
    "entity_ids",
    "ssh_sessions",
    "ssh_session_output",
    "background_jobs",
];

const EXPECTED_INDEXES: &[&str] = &[
    "idx_websites_type",
    "idx_website_accounts_website_id",
    "idx_domains_purchased_from",
    "idx_domains_managed_by",
    "idx_domains_purchased_for",
    "idx_domain_invoices_domain_id",
    "idx_domain_invoices_status",
    "idx_subscriptions_status",
    "idx_subscriptions_next_billing_date",
    "idx_subscriptions_cancel_reminder_date",
    "idx_subscriptions_website_id",
    "idx_subscriptions_category",
    "idx_subscription_invoices_subscription_id",
    "idx_subscription_invoices_status",
    "idx_subscription_invoices_due_date",
    "idx_subscriptions_person_id",
    "idx_subscription_invoices_person_id",
    "idx_domain_invoices_person_id",
    "idx_server_invoices_person_id",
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
    "idx_servers_status",
    "idx_servers_linode_account_id",
    "idx_servers_linode_instance_id",
    "idx_servers_hetzner_account_id",
    "idx_servers_hetzner_server_id",
    "idx_servers_ovh_account_id",
    "idx_servers_ovh_server_id",
    "idx_ovh_accounts_project_id",
    "idx_servers_azure_account_id",
    "idx_servers_azure_vm_id",
    "idx_azure_accounts_project_id",
    "idx_azure_wizard_previews_created_at",
    "idx_server_service_accounts_service_id",
    "idx_project_people_project_id",
    "idx_project_domains_project_id",
    "idx_project_dns_records_project_id",
    "idx_domains_expiry_date",
    "idx_dns_records_server_id",
    "idx_tag_assignments_taggable",
    "idx_people_wallet_network",
    "idx_people_photo_blob_id",
    "idx_entity_ids_table",
    "idx_entity_ids_flake",
    "idx_ssh_session_output_session",
    "idx_ssh_sessions_active",
    "idx_background_jobs_status",
    "idx_background_jobs_created_at",
    "idx_background_jobs_job_type",
];

const EXPECTED_API_ROUTES: &[&str] = &[
    "/api/v1/providers",
    "/api/v1/provider-accounts",
    "/api/v1/cloudflare-accounts",
    "/api/v1/linode-accounts",
    "/api/v1/hetzner-accounts",
    "/api/v1/ovh-accounts",
    "/api/v1/azure-accounts",
    "/api/v1/projects",
    "/api/v1/people",
    "/api/v1/person-keys",
    "/api/v1/websites",
    "/api/v1/website-accounts",
    "/api/v1/servers",
    "/api/v1/domains",
    "/api/v1/dns-records",
    "/api/v1/domain-activities",
    "/api/v1/domain-invoices",
    "/api/v1/server-projects",
    "/api/v1/project-people",
    "/api/v1/project-domains",
    "/api/v1/project-dns-records",
    "/api/v1/server-access",
    "/api/v1/server-services",
    "/api/v1/server-service-accounts",
    "/api/v1/server-systemd-units",
    "/api/v1/server-invoices",
    "/api/v1/hetzner-invoices",
    "/api/v1/blobs",
    "/api/v1/blob-references",
    "/api/v1/exchange-rates",
    "/api/v1/subscriptions",
    "/api/v1/subscription-invoices",
    "/api/v1/payouts",
    "/api/v1/wallets",
    "/api/v1/wallet-transactions",
    "/api/v1/server-activities",
    "/api/v1/tags",
    "/api/v1/tag-assignments",
];

#[tokio::test]
async fn sqlite_has_all_schema_tables_and_indexes() {
    let pool = common::test_pool().await;

    let tables: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name != '_sqlx_migrations' ORDER BY name",
    )
    .fetch_all(&pool)
    .await
    .unwrap();

    for expected in EXPECTED_TABLES {
        assert!(
            tables.iter().any(|t| t == expected),
            "missing table: {expected}"
        );
    }
    assert_eq!(
        tables.len(),
        EXPECTED_TABLES.len(),
        "unexpected extra tables: {tables:?}"
    );

    let indexes: Vec<String> = sqlx::query_scalar(
        "SELECT name FROM sqlite_master WHERE type='index' AND name NOT LIKE 'sqlite_%' ORDER BY name",
    )
    .fetch_all(&pool)
    .await
    .unwrap();

    for expected in EXPECTED_INDEXES {
        assert!(
            indexes.iter().any(|i| i == expected),
            "missing index: {expected}"
        );
    }
}

#[tokio::test]
async fn create_full_graph_with_all_relationships() {
    let app = test_app().await;

    let (_, provider) = post(
        &app,
        "/api/v1/providers",
        json!({"name": "Hetzner", "website": "https://hetzner.com", "api_base_url": "https://api.hetzner.cloud/v1"}),
    )
    .await;
    let provider_id = provider["id"].as_str().unwrap().to_owned();

    let (_, pa) = post(
        &app,
        "/api/v1/provider-accounts",
        json!({
            "provider_id": provider_id,
            "account_email": "ops@hetzner.test",
            "account_name": "main",
            "api_key": "key",
            "api_secret": "secret",
            "totp_secret": "totp",
            "totp_enabled": true,
            "is_active": true,
            "notes": "primary"
        }),
    )
    .await;
    let provider_account_id = pa["id"].as_str().unwrap().to_owned();

    let (_, cf) = post(
        &app,
        "/api/v1/cloudflare-accounts",
        json!({
            "account_email": "cf@ops.test",
            "api_token": "cf-token",
            "api_key": "cf-key",
            "account_id": "cf-acc-1",
            "is_active": true,
            "notes": "main cf"
        }),
    )
    .await;
    let cloudflare_account_id = cf["id"].as_str().unwrap().to_owned();

    let (_, la) = post(
        &app,
        "/api/v1/linode-accounts",
        json!({
            "account_email": "linode@ops.test",
            "api_token": "linode-token",
            "account_username": "ops",
            "linode_user_id": "3763825",
            "is_active": true,
            "notes": "main linode"
        }),
    )
    .await;
    let linode_account_id = la["id"].as_str().unwrap().to_owned();

    let (_, ha) = post(
        &app,
        "/api/v1/hetzner-accounts",
        json!({
            "account_email": "hetzner@ops.test",
            "api_token": "hetzner-token",
            "account_name": "Production",
            "is_active": true,
            "notes": "main hetzner"
        }),
    )
    .await;
    let hetzner_account_id = ha["id"].as_str().unwrap().to_owned();

    let (_, oa) = post(
        &app,
        "/api/v1/ovh-accounts",
        json!({
            "account_email": "ovh@ops.test",
            "application_key": "ak_test",
            "application_secret": "as_test",
            "consumer_key": "ck_test",
            "consumer_key_expires_at": "2027-06-22T00:00:00Z",
            "endpoint": "ovh-ca",
            "account_name": "OVH CA",
            "is_active": true,
            "notes": "main ovh"
        }),
    )
    .await;
    let _ovh_account_id = oa["id"].as_str().unwrap().to_owned();

    let (_, aa) = post(
        &app,
        "/api/v1/azure-accounts",
        json!({
            "account_email": "sub-ops@azure.selfos",
            "tenant_id": "tenant-test",
            "client_id": "client-test",
            "client_secret": "secret-test",
            "subscription_id": "sub-ops",
            "subscription_name": "Ops Subscription",
            "account_name": "Azure Ops",
            "is_active": true,
            "notes": "main azure"
        }),
    )
    .await;
    let _azure_account_id = aa["id"].as_str().unwrap().to_owned();

    let (_, project) = post(
        &app,
        "/api/v1/projects",
        json!({
            "name": "SelfOS Platform",
            "description": "Life mgmt",
            "status": "active",
            "start_date": "2026-01-01",
            "end_date": "2026-12-31",
            "notes": "core"
        }),
    )
    .await;
    let project_id = project["id"].as_str().unwrap().to_owned();

    let (_, person) = post(
        &app,
        "/api/v1/people",
        json!({
            "full_name": "Alice Example",
            "email": "alice@example.test",
            "phone": "+10000000000",
            "role": "owner",
            "notes": "me"
        }),
    )
    .await;
    let person_id = person["id"].as_str().unwrap().to_owned();

    let (_, customer) = post(
        &app,
        "/api/v1/people",
        json!({"full_name": "Customer Bob", "email": "bob@client.test", "role": "client"}),
    )
    .await;
    let customer_id = customer["id"].as_str().unwrap().to_owned();

    let (_, pk) = post(
        &app,
        "/api/v1/person-keys",
        json!({
            "person_id": person_id,
            "key_name": "laptop-ed25519",
            "key_type": "ssh",
            "key_value": "ssh-ed25519 AAAA...",
            "fingerprint": "SHA256:abc",
            "is_active": true,
            "expires_at": "2027-01-01T00:00:00Z",
            "notes": "primary ssh"
        }),
    )
    .await;
    let person_key_id = pk["id"].as_str().unwrap().to_owned();

    let (_, registrar) = post(
        &app,
        "/api/v1/websites",
        json!({
            "name": "Sav.com",
            "site_type": "registrar",
            "url": "https://sav.com",
            "is_cloudflare": false,
            "api_base_url": "https://api.sav.com",
            "notes": "domain registrar"
        }),
    )
    .await;
    let registrar_id = registrar["id"].as_str().unwrap().to_owned();

    let (_, dns_panel) = post(
        &app,
        "/api/v1/websites",
        json!({
            "name": "Cloudflare Dashboard",
            "site_type": "cloudflare",
            "url": "https://dash.cloudflare.com",
            "is_cloudflare": true,
            "notes": "dns manager"
        }),
    )
    .await;
    let dns_panel_id = dns_panel["id"].as_str().unwrap().to_owned();

    let (_, wa) = post(
        &app,
        "/api/v1/website-accounts",
        json!({
            "website_id": registrar_id,
            "account_name": "main",
            "username": "alice",
            "password_hash": "hash",
            "api_key": "wa-key",
            "api_secret": "wa-secret",
            "totp_secret": "wa-totp",
            "role": "owner",
            "is_active": true,
            "notes": "registrar login"
        }),
    )
    .await;
    assert_eq!(wa["website_id"], registrar_id);

    let (_, server) = post(
        &app,
        "/api/v1/servers",
        json!({
            "provider_account_id": provider_account_id,
            "linode_account_id": linode_account_id,
            "hetzner_account_id": hetzner_account_id,
            "hetzner_server_id": "12345678",
            "name": "prod-eu-1",
            "hostname": "prod1.example.test",
            "ipv4": "203.0.113.10",
            "ipv6": "2001:db8::10",
            "region": "fsn1",
            "country_code": "DE",
            "latitude": 50.1109,
            "longitude": 8.6821,
            "server_type": "vps",
            "cpu_cores": 4,
            "ram_gb": 8,
            "storage_gb": 160,
            "bandwidth_gb": 20000,
            "os_name": "Ubuntu",
            "os_version": "24.04",
            "init_system": "systemd",
            "ssh_user": "root",
            "ssh_port": 22,
            "ssh_key_path": "/home/alice/.ssh/id_ed25519",
            "purchase_date": "2026-01-15",
            "renewal_date": "2026-02-15",
            "billing_period": "monthly",
            "monthly_cost": 12.50,
            "currency": "EUR",
            "status": "active",
            "tags": "[\"prod\",\"web\"]",
            "notes": "main prod",
            "last_backup_at": "2026-06-17T12:00:00Z"
        }),
    )
    .await;
    let server_id = server["id"].as_str().unwrap().to_owned();

    let (_, domain) = post(
        &app,
        "/api/v1/domains",
        json!({
            "name": "example-platform.test",
            "owner_person_id": person_id,
            "purchased_for_person_id": customer_id,
            "purchased_from_website_id": registrar_id,
            "managed_by_website_id": dns_panel_id,
            "registrar": "Sav.com",
            "registrar_account": "alice",
            "registrar_provider_account_id": provider_account_id,
            "purchase_date": "2025-06-18",
            "purchase_price": 9.99,
            "purchase_currency": "USD",
            "renewal_price": 12.99,
            "renewal_currency": "USD",
            "expiry_date": "2026-06-18",
            "auto_renew": true,
            "registration_years": 1,
            "nameservers": "[\"ns1.cloudflare.com\",\"ns2.cloudflare.com\"]",
            "cloudflare_account_id": cloudflare_account_id,
            "cloudflare_zone_id": "zone-abc123",
            "dns_provider": "Cloudflare",
            "whois_privacy": true,
            "status": "active",
            "notes": "client domain"
        }),
    )
    .await;
    let domain_id = domain["id"].as_str().unwrap().to_owned();

    assert_eq!(domain["purchased_for_person_id"], customer_id);
    assert_eq!(domain["purchased_from_website_id"], registrar_id);
    assert_eq!(domain["managed_by_website_id"], dns_panel_id);

    let (_, dns) = post(
        &app,
        "/api/v1/dns-records",
        json!({
            "domain_id": domain_id,
            "server_id": server_id,
            "record_type": "A",
            "host": "@",
            "full_hostname": "example-platform.test",
            "value": "203.0.113.10",
            "ttl": 300,
            "priority": null,
            "proxied": true,
            "notes": "apex"
        }),
    )
    .await;
    assert_eq!(dns["domain_id"], domain_id);
    assert_eq!(dns["server_id"], server_id);
    let dns_id = dns["id"].as_str().unwrap().to_owned();

    let (_, da) = post(
        &app,
        "/api/v1/domain-activities",
        json!({
            "domain_id": domain_id,
            "action_type": "dns_update",
            "description": "Added A record",
            "metadata": "{\"record\":\"A\"}",
            "performed_by": "alice"
        }),
    )
    .await;
    assert_eq!(da["domain_id"], domain_id);

    let (_, di) = post(
        &app,
        "/api/v1/domain-invoices",
        json!({
            "domain_id": domain_id,
            "period_start": "2026-06-18",
            "period_end": "2027-06-18",
            "amount": 12.99,
            "currency": "USD",
            "due_date": "2026-06-18",
            "paid_date": "2026-06-18",
            "status": "paid",
            "description": "Annual renewal",
            "invoice_number": "DOM-2026-001",
            "invoice_url": "https://sav.com/invoices/1"
        }),
    )
    .await;
    assert_eq!(di["domain_id"], domain_id);

    let (_, sp) = post(
        &app,
        "/api/v1/server-projects",
        json!({"server_id": server_id, "project_id": project_id, "role": "production"}),
    )
    .await;
    assert_eq!(sp["server_id"], server_id);
    assert_eq!(sp["project_id"], project_id);

    let (_, pp) = post(
        &app,
        "/api/v1/project-people",
        json!({"project_id": project_id, "person_id": person_id, "role": "lead", "notes": "owner"}),
    )
    .await;
    assert_eq!(pp["project_id"], project_id);
    assert_eq!(pp["person_id"], person_id);

    let (_, pd) = post(
        &app,
        "/api/v1/project-domains",
        json!({"project_id": project_id, "domain_id": domain_id, "role": "primary"}),
    )
    .await;
    assert_eq!(pd["project_id"], project_id);
    assert_eq!(pd["domain_id"], domain_id);

    let (_, pdr) = post(
        &app,
        "/api/v1/project-dns-records",
        json!({"project_id": project_id, "dns_record_id": dns_id, "role": "web"}),
    )
    .await;
    assert_eq!(pdr["project_id"], project_id);
    assert_eq!(pdr["dns_record_id"], dns_id);

    let (_, sa) = post(
        &app,
        "/api/v1/server-access",
        json!({
            "server_id": server_id,
            "person_id": person_id,
            "key_id": person_key_id,
            "username": "alice",
            "access_method": "ssh_key",
            "access_type": "admin",
            "notes": "full ssh"
        }),
    )
    .await;
    assert_eq!(sa["server_id"], server_id);

    let (_, ss) = post(
        &app,
        "/api/v1/server-services",
        json!({
            "server_id": server_id,
            "service_name": "nginx",
            "version": "1.26",
            "port_start": 80,
            "port_end": 443,
            "web_ui_url": null,
            "is_web": true,
            "is_running": true,
            "notes": "reverse proxy"
        }),
    )
    .await;
    let server_service_id = ss["id"].as_str().unwrap().to_owned();

    let (_, ssa) = post(
        &app,
        "/api/v1/server-service-accounts",
        json!({
            "server_service_id": server_service_id,
            "account_name": "grafana-admin",
            "username": "admin",
            "password_hash": "hash",
            "totp_secret": "totp",
            "access_url": "https://grafana.example.test",
            "role_in_service": "admin",
            "is_active": true,
            "expires_at": "2027-01-01T00:00:00Z",
            "notes": "monitoring"
        }),
    )
    .await;
    assert_eq!(ssa["server_service_id"], server_service_id);

    let (_, su) = post(
        &app,
        "/api/v1/server-systemd-units",
        json!({
            "server_id": server_id,
            "unit_name": "nginx.service",
            "unit_type": "service",
            "is_enabled": true,
            "is_active": true,
            "description": "nginx web server",
            "notes": "enabled on boot"
        }),
    )
    .await;
    assert_eq!(su["server_id"], server_id);

    let (_, si) = post(
        &app,
        "/api/v1/server-invoices",
        json!({
            "server_id": server_id,
            "period_start": "2026-06-01",
            "period_end": "2026-06-30",
            "amount": 12.50,
            "currency": "EUR",
            "due_date": "2026-06-15",
            "paid_date": "2026-06-14",
            "status": "paid",
            "description": "June hosting",
            "invoice_number": "SRV-2026-06",
            "invoice_url": "https://hetzner.com/invoice/1"
        }),
    )
    .await;
    assert_eq!(si["server_id"], server_id);

    let (_, hi) = post(
        &app,
        "/api/v1/hetzner-invoices",
        json!({
            "hetzner_account_id": hetzner_account_id,
            "invoice_number": "084000661619",
            "invoice_date": "2026-02-01",
            "customer_id": "K0557052823",
            "currency": "EUR",
            "subtotal_excl_vat": 77.6,
            "tax_rate": 20.0,
            "tax_amount": 15.52,
            "tax_code": "SA",
            "total_incl_vat": 93.12,
            "payment_note": "The invoice amount will soon be debited from your credit card.",
            "source_filename": "Hetzner_2026-02-01_084000661619.pdf",
            "extracted_data": "{\"invoice\":{\"number\":\"084000661619\"}}",
            "status": "imported"
        }),
    )
    .await;
    assert_eq!(hi["hetzner_account_id"], hetzner_account_id);
    let hetzner_invoice_id = hi["id"].as_str().unwrap().to_owned();

    let (_, fil) = post(
        &app,
        "/api/v1/blobs",
        json!({
            "storage_path": "data/blobs/fil_schema/invoice.pdf",
            "original_filename": "invoice.pdf",
            "mime_type": "application/pdf",
            "size_bytes": 2048,
            "sha256": "deadbeef"
        }),
    )
    .await;
    let blob_id = fil["id"].as_str().unwrap().to_owned();

    let (_, fre) = post(
        &app,
        "/api/v1/blob-references",
        json!({
            "blob_id": blob_id,
            "reference_type": "hetzner_invoices",
            "reference_id": hetzner_invoice_id,
            "role": "source_pdf"
        }),
    )
    .await;
    assert_eq!(fre["blob_id"], blob_id);

    let (_, er) = post(
        &app,
        "/api/v1/exchange-rates",
        json!({
            "from_currency": "EUR",
            "to_currency": "USD",
            "rate": 1.08,
            "rate_date": "2026-06-18",
            "source": "ecb",
            "notes": "daily"
        }),
    )
    .await;
    assert_eq!(er["from_currency"], "EUR");

    let (_, sub) = post(
        &app,
        "/api/v1/subscriptions",
        json!({
            "name": "GitHub Pro",
            "description": "Team plan",
            "amount": 4.0,
            "currency": "USD",
            "billing_cycle": "monthly",
            "status": "active",
            "next_billing_date": "2026-08-01",
            "auto_renew": true,
            "category": "software",
            "website_id": dns_panel_id,
            "url": "https://github.com/settings/billing"
        }),
    )
    .await;
    assert_eq!(sub["name"], "GitHub Pro");
    assert_eq!(sub["website_id"], dns_panel_id);
    let subscription_id = sub["id"].as_str().unwrap().to_owned();

    let (_, subi) = post(
        &app,
        "/api/v1/subscription-invoices",
        json!({
            "subscription_id": subscription_id,
            "period_start": "2026-07-01",
            "period_end": "2026-07-31",
            "amount": 4.0,
            "currency": "USD",
            "due_date": "2026-07-01",
            "paid_date": "2026-07-01",
            "status": "paid",
            "description": "July billing",
            "invoice_number": "SUB-2026-07"
        }),
    )
    .await;
    assert_eq!(subi["subscription_id"], subscription_id);

    let (_, payout) = post(
        &app,
        "/api/v1/payouts",
        json!({
            "name": "Monthly payout",
            "person_id": person_id,
            "project_id": project_id,
            "amount": 2000.0,
            "currency": "USD",
            "frequency": "monthly",
            "payment_day": 6,
            "status": "active",
            "next_payment_date": "2026-07-06",
            "description": "Project stipend"
        }),
    )
    .await;
    assert_eq!(payout["name"], "Monthly payout");
    assert_eq!(payout["person_id"], person_id);
    assert_eq!(payout["amount"], 2000.0);
    let payout_id = payout["id"].as_str().unwrap().to_owned();

    let (_, wal) = post(
        &app,
        "/api/v1/wallets",
        json!({
            "name": "Treasury ETH",
            "network": "ethereum",
            "address": "0x000000000000000000000000000000000000dEaD",
            "notes": "burn address for tests"
        }),
    )
    .await;
    assert_eq!(wal["network"], "ethereum");
    let wallet_id = wal["id"].as_str().unwrap().to_owned();

    let (_, wtx) = post(
        &app,
        "/api/v1/wallet-transactions",
        json!({
            "wallet_id": wallet_id,
            "payout_id": payout_id,
            "tx_hash": "0xabc123test",
            "direction": "out",
            "amount": "1.5",
            "asset_symbol": "ETH",
            "amount_usd": 2000.0,
            "status": "confirmed",
            "notes": "payout settlement"
        }),
    )
    .await;
    assert_eq!(wtx["wallet_id"], wallet_id);
    assert_eq!(wtx["payout_id"], payout_id);

    let (_, sact) = post(
        &app,
        "/api/v1/server-activities",
        json!({
            "server_id": server_id,
            "action_type": "deploy",
            "description": "Deployed v1.2",
            "metadata": "{\"version\":\"1.2\"}",
            "performed_by": "alice",
            "ip_address": "203.0.113.10",
            "user_agent": "deploy-bot/1.0"
        }),
    )
    .await;
    assert_eq!(sact["server_id"], server_id);

    let (_, tag) = post(
        &app,
        "/api/v1/tags",
        json!({"name": "production", "color": "#ff0000", "description": "prod workloads"}),
    )
    .await;
    let tag_id = tag["id"].as_str().unwrap().to_owned();

    let (_, ta) = post(
        &app,
        "/api/v1/tag-assignments",
        json!({
            "tag_id": tag_id,
            "taggable_type": "server",
            "taggable_id": server_id,
            "assigned_by": "alice",
            "notes": "tag prod server"
        }),
    )
    .await;
    assert_eq!(ta["tag_id"], tag_id);
    assert_eq!(ta["taggable_type"], "server");
    assert_eq!(ta["taggable_id"], server_id);

    for route in EXPECTED_API_ROUTES {
        let (status, body) = get(&app, route).await;
        assert_eq!(status, StatusCode::OK, "list failed for {route}");
        assert!(body.is_array(), "expected array for {route}");
        assert!(
            !body.as_array().unwrap().is_empty(),
            "expected at least one row for {route}"
        );
    }
}
