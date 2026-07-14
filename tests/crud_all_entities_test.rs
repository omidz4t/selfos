mod common;

use axum::http::StatusCode;
use common::{delete, get, id_from, patch, post, put, test_app};
use serde_json::json;

#[tokio::test]
async fn crud_all_entities_in_dependency_order() {
    let app = test_app().await;

    // providers
    let (s, p) = post(&app, "/api/v1/providers", json!({"name": "Hetzner"})).await;
    assert_eq!(s, StatusCode::OK);
    let provider_id = id_from(&p);

    // provider_accounts
    let (s, pa) = post(
        &app,
        "/api/v1/provider-accounts",
        json!({"provider_id": provider_id, "account_email": "me@hetzner.test"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let provider_account_id = id_from(&pa);

    // cloudflare_accounts
    let (s, cf) = post(
        &app,
        "/api/v1/cloudflare-accounts",
        json!({"account_email": "cf@test.com", "account_id": "abc123"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let cloudflare_account_id = id_from(&cf);

    // linode_accounts
    let (s, la) = post(
        &app,
        "/api/v1/linode-accounts",
        json!({"account_email": "linode@test.com", "linode_user_id": "123456"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let linode_account_id = id_from(&la);

    // hetzner_accounts
    let (s, hz) = post(
        &app,
        "/api/v1/hetzner-accounts",
        json!({"account_email": "hetzner@test.com", "account_name": "Production"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let hetzner_account_id = id_from(&hz);

    // projects
    let (s, proj) = post(&app, "/api/v1/projects", json!({"name": "SelfOS"})).await;
    assert_eq!(s, StatusCode::OK);
    let project_id = id_from(&proj);

    // people
    let (s, person) = post(
        &app,
        "/api/v1/people",
        json!({"full_name": "Alice Dev", "email": "alice@test.com"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let person_id = id_from(&person);

    // person_keys
    let (s, pk) = post(
        &app,
        "/api/v1/person-keys",
        json!({"person_id": person_id, "key_name": "laptop", "key_type": "ssh"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let person_key_id = id_from(&pk);

    // person_key_access
    let (s, pka) = post(
        &app,
        "/api/v1/person-key-access",
        json!({"key_id": person_key_id, "person_id": person_id, "access_role": "use"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let person_key_access_id = id_from(&pka);

    // websites
    let (s, web) = post(
        &app,
        "/api/v1/websites",
        json!({"name": "Sav.com", "site_type": "registrar", "url": "https://sav.com"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let website_id = id_from(&web);

    let (s, web2) = post(
        &app,
        "/api/v1/websites",
        json!({"name": "Cloudflare", "site_type": "cloudflare", "is_cloudflare": true}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let website_cf_id = id_from(&web2);

    // website_accounts
    let (s, wa) = post(
        &app,
        "/api/v1/website-accounts",
        json!({"website_id": website_id, "account_name": "main", "username": "admin"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let website_account_id = id_from(&wa);

    // servers
    let (s, srv) = post(
        &app,
        "/api/v1/servers",
        json!({
            "provider_account_id": provider_account_id,
            "linode_account_id": linode_account_id,
            "hetzner_account_id": hetzner_account_id,
            "name": "prod-1",
            "ipv4": "1.2.3.4"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_id = id_from(&srv);

    // domains
    let (s, dom) = post(
        &app,
        "/api/v1/domains",
        json!({
            "name": "example.test",
            "owner_person_id": person_id,
            "purchased_for_person_id": person_id,
            "purchased_from_website_id": website_id,
            "managed_by_website_id": website_cf_id,
            "cloudflare_account_id": cloudflare_account_id,
            "registrar_provider_account_id": provider_account_id
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let domain_id = id_from(&dom);

    // dns_records
    let (s, dns) = post(
        &app,
        "/api/v1/dns-records",
        json!({
            "domain_id": domain_id,
            "server_id": server_id,
            "record_type": "A",
            "host": "@",
            "value": "1.2.3.4"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let dns_id = id_from(&dns);

    // domain_activities
    let (s, da) = post(
        &app,
        "/api/v1/domain-activities",
        json!({"domain_id": domain_id, "action_type": "dns_update", "description": "added A record"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let domain_activity_id = id_from(&da);

    // domain_invoices
    let (s, di) = post(
        &app,
        "/api/v1/domain-invoices",
        json!({"domain_id": domain_id, "amount": 12.99, "status": "pending"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let domain_invoice_id = id_from(&di);

    // server_projects (composite)
    let (s, sp) = post(
        &app,
        "/api/v1/server-projects",
        json!({"server_id": server_id, "project_id": project_id, "role": "production"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "server-projects create failed: {sp}");
    assert_eq!(sp["server_id"], server_id);
    assert_eq!(sp["project_id"], project_id);

    // project_people (composite)
    let (s, pp) = post(
        &app,
        "/api/v1/project-people",
        json!({"project_id": project_id, "person_id": person_id, "role": "lead"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(pp["project_id"], project_id);
    assert_eq!(pp["person_id"], person_id);

    // project_domains (composite)
    let (s, pd) = post(
        &app,
        "/api/v1/project-domains",
        json!({"project_id": project_id, "domain_id": domain_id, "role": "primary"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(pd["project_id"], project_id);
    assert_eq!(pd["domain_id"], domain_id);

    // project_dns_records (composite)
    let (s, pdr) = post(
        &app,
        "/api/v1/project-dns-records",
        json!({"project_id": project_id, "dns_record_id": dns_id, "role": "web"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(pdr["project_id"], project_id);
    assert_eq!(pdr["dns_record_id"], dns_id);

    // server_access
    let (s, sa) = post(
        &app,
        "/api/v1/server-access",
        json!({
            "server_id": server_id,
            "person_id": person_id,
            "key_id": person_key_id,
            "access_method": "ssh_key"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_access_id = id_from(&sa);

    // server_services
    let (s, ss) = post(
        &app,
        "/api/v1/server-services",
        json!({"server_id": server_id, "service_name": "nginx", "port_start": 80}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_service_id = id_from(&ss);

    // server_service_accounts
    let (s, ssa) = post(
        &app,
        "/api/v1/server-service-accounts",
        json!({"server_service_id": server_service_id, "account_name": "admin"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_service_account_id = id_from(&ssa);

    // server_systemd_units
    let (s, su) = post(
        &app,
        "/api/v1/server-systemd-units",
        json!({"server_id": server_id, "unit_name": "nginx.service", "is_enabled": true}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let systemd_unit_id = id_from(&su);

    // server_invoices
    let (s, si) = post(
        &app,
        "/api/v1/server-invoices",
        json!({"server_id": server_id, "amount": 5.99, "status": "pending"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_invoice_id = id_from(&si);

    // hetzner_invoices
    let (s, hi) = post(
        &app,
        "/api/v1/hetzner-invoices",
        json!({
            "hetzner_account_id": hetzner_account_id,
            "invoice_number": "084000661619",
            "invoice_date": "2026-02-01",
            "total_incl_vat": 93.12,
            "extracted_data": "{\"invoice\":{\"number\":\"084000661619\"}}"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let hetzner_invoice_id = id_from(&hi);

    // blobs
    let (s, fil) = post(
        &app,
        "/api/v1/blobs",
        json!({
            "storage_path": "data/blobs/fil_test/invoice.pdf",
            "original_filename": "invoice.pdf",
            "mime_type": "application/pdf",
            "size_bytes": 1024,
            "sha256": "abc123"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let blob_id = id_from(&fil);

    // blob_references
    let (s, fre) = post(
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
    assert_eq!(s, StatusCode::OK);
    let blob_reference_id = id_from(&fre);

    // exchange_rates
    let (s, er) = post(
        &app,
        "/api/v1/exchange-rates",
        json!({"from_currency": "USD", "to_currency": "EUR", "rate": 0.92, "rate_date": "2026-06-18"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let exchange_rate_id = id_from(&er);

    // subscriptions — create auto-ensures a pending next-billing invoice
    let (s, sub) = post(
        &app,
        "/api/v1/subscriptions",
        json!({
            "name": "GitHub Pro",
            "amount": 4.0,
            "currency": "USD",
            "billing_cycle": "monthly",
            "status": "active",
            "start_date": "2026-07-01",
            "next_billing_date": "2026-08-01",
            "category": "software",
            "website_id": website_id
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create subscription failed: {sub}");
    let subscription_id = id_from(&sub);

    // Auto bills: paid upfront on start_date + pending on next_billing_date
    let (s, auto_invoices) = get(
        &app,
        &format!("/api/v1/subscription-invoices?subscription_id={subscription_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "list subscription invoices: {auto_invoices}");
    let auto_list = auto_invoices
        .as_array()
        .expect("subscription invoices should be an array");
    assert!(
        auto_list.len() >= 2,
        "expected upfront + next bills, got {auto_invoices}"
    );

    // Extra manual subscription invoice for a later period
    let (s, subi) = post(
        &app,
        "/api/v1/subscription-invoices",
        json!({
            "subscription_id": subscription_id,
            "amount": 4.0,
            "currency": "USD",
            "due_date": "2026-09-01",
            "status": "pending",
            "description": "September charge"
        }),
    )
    .await;
    assert_eq!(
        s,
        StatusCode::OK,
        "create subscription invoice failed: {subi}"
    );
    let subscription_invoice_id = id_from(&subi);

    // payouts
    let (s, payout) = post(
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
            "next_payment_date": "2026-07-06"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create payout failed: {payout}");
    let payout_id = id_from(&payout);

    // wallets
    let (s, wal) = post(
        &app,
        "/api/v1/wallets",
        json!({
            "name": "Cold BTC",
            "network": "bitcoin",
            "address": "bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create wallet failed: {wal}");
    let wallet_id = id_from(&wal);

    // wallet_transactions
    let (s, wtx) = post(
        &app,
        "/api/v1/wallet-transactions",
        json!({
            "wallet_id": wallet_id,
            "payout_id": payout_id,
            "tx_hash": "deadbeef",
            "direction": "out",
            "amount": "0.01",
            "asset_symbol": "BTC",
            "notes": "payout settlement"
        }),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "create wallet tx failed: {wtx}");
    let wallet_tx_id = id_from(&wtx);

    // server_activities
    let (s, sact) = post(
        &app,
        "/api/v1/server-activities",
        json!({"server_id": server_id, "action_type": "reboot", "ip_address": "1.2.3.4"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let server_activity_id = id_from(&sact);

    // tags
    let (s, tag) = post(
        &app,
        "/api/v1/tags",
        json!({"name": "production", "color": "#ff0000"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let tag_id = id_from(&tag);

    // tag_assignments
    let (s, ta) = post(
        &app,
        "/api/v1/tag-assignments",
        json!({"tag_id": tag_id, "taggable_type": "server", "taggable_id": server_id}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let tag_assignment_id = id_from(&ta);

    // --- LIST endpoints ---
    for path in [
        "/api/v1/providers",
        "/api/v1/provider-accounts",
        "/api/v1/cloudflare-accounts",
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
    ] {
        let (s, list) = get(&app, path).await;
        assert_eq!(s, StatusCode::OK, "list failed for {path}");
        assert!(list.is_array(), "expected array for {path}");
        assert!(
            !list.as_array().unwrap().is_empty(),
            "expected non-empty list for {path}"
        );
    }

    // --- FILTER endpoints ---
    let (s, _) = get(
        &app,
        &format!("/api/v1/provider-accounts?provider_id={provider_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let (s, _) = get(&app, &format!("/api/v1/person-keys?person_id={person_id}")).await;
    assert_eq!(s, StatusCode::OK);
    let (s, _) = get(&app, "/api/v1/websites?site_type=registrar").await;
    assert_eq!(s, StatusCode::OK);
    let (s, _) = get(
        &app,
        &format!("/api/v1/domains?owner_person_id={person_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    let (s, _) = get(
        &app,
        &format!("/api/v1/tag-assignments?tag_id={tag_id}&taggable_type=server"),
    )
    .await;
    assert_eq!(s, StatusCode::OK);

    // --- GET by id ---
    let (s, got) = get(&app, &format!("/api/v1/providers/{provider_id}")).await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(got["name"], "Hetzner");

    // --- PATCH update ---
    let (s, updated) = patch(
        &app,
        &format!("/api/v1/providers/{provider_id}"),
        json!({"website": "https://hetzner.com"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(updated["website"], "https://hetzner.com");

    // --- PUT update ---
    let (s, updated) = put(
        &app,
        &format!("/api/v1/projects/{project_id}"),
        json!({"name": "SelfOS v2", "status": "active"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(updated["name"], "SelfOS v2");

    // --- composite GET/UPDATE ---
    let (s, got) = get(
        &app,
        &format!("/api/v1/server-projects/{server_id}/{project_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(got["role"], "production");

    let (s, updated) = patch(
        &app,
        &format!("/api/v1/server-projects/{server_id}/{project_id}"),
        json!({"role": "staging"}),
    )
    .await;
    assert_eq!(s, StatusCode::OK);
    assert_eq!(updated["role"], "staging");

    // --- 404 (valid id shape, unknown record) ---
    let (s, _) = get(&app, "/api/v1/providers/prv_00000000000000000000").await;
    assert_eq!(s, StatusCode::NOT_FOUND);

    // --- DELETE (reverse dependency order) ---
    let (s, body) = delete(
        &app,
        &format!("/api/v1/project-dns-records/{project_id}/{dns_id}"),
    )
    .await;
    assert_eq!(
        s,
        StatusCode::OK,
        "project-dns-records delete failed: {body}"
    );
    assert_eq!(body["deleted"], true);

    let (s, body) = delete(
        &app,
        &format!("/api/v1/project-domains/{project_id}/{domain_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "project-domains delete failed: {body}");
    assert_eq!(body["deleted"], true);

    let (s, body) = delete(
        &app,
        &format!("/api/v1/project-people/{project_id}/{person_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "project-people delete failed: {body}");
    assert_eq!(body["deleted"], true);

    let (s, body) = delete(
        &app,
        &format!("/api/v1/server-projects/{server_id}/{project_id}"),
    )
    .await;
    assert_eq!(s, StatusCode::OK, "server-projects delete failed: {body}");
    assert_eq!(body["deleted"], true);

    let deletions: Vec<(String, String)> = vec![
        ("/api/v1/tag-assignments".into(), tag_assignment_id),
        ("/api/v1/tags".into(), tag_id),
        ("/api/v1/server-activities".into(), server_activity_id),
        ("/api/v1/exchange-rates".into(), exchange_rate_id),
        ("/api/v1/wallet-transactions".into(), wallet_tx_id),
        ("/api/v1/payouts".into(), payout_id),
        ("/api/v1/wallets".into(), wallet_id),
        (
            "/api/v1/subscription-invoices".into(),
            subscription_invoice_id,
        ),
        ("/api/v1/subscriptions".into(), subscription_id),
        ("/api/v1/server-invoices".into(), server_invoice_id),
        ("/api/v1/hetzner-invoices".into(), hetzner_invoice_id),
        ("/api/v1/blob-references".into(), blob_reference_id),
        ("/api/v1/blobs".into(), blob_id),
        ("/api/v1/server-systemd-units".into(), systemd_unit_id),
        (
            "/api/v1/server-service-accounts".into(),
            server_service_account_id,
        ),
        ("/api/v1/server-services".into(), server_service_id),
        ("/api/v1/server-access".into(), server_access_id),
        ("/api/v1/domain-invoices".into(), domain_invoice_id),
        ("/api/v1/domain-activities".into(), domain_activity_id),
        ("/api/v1/dns-records".into(), dns_id),
        ("/api/v1/domains".into(), domain_id),
        ("/api/v1/website-accounts".into(), website_account_id),
        ("/api/v1/person-key-access".into(), person_key_access_id),
        ("/api/v1/person-keys".into(), person_key_id),
        ("/api/v1/servers".into(), server_id),
    ];

    for (path, id) in deletions {
        let (s, body) = delete(&app, &format!("{path}/{id}")).await;
        assert_eq!(s, StatusCode::OK, "delete failed for {path}/{id}: {body}");
        assert_eq!(body["deleted"], true);
    }

    // cleanup remaining
    for (path, id) in [
        ("/api/v1/websites", website_cf_id),
        ("/api/v1/websites", website_id),
        ("/api/v1/people", person_id),
        ("/api/v1/projects", project_id),
        ("/api/v1/cloudflare-accounts", cloudflare_account_id),
        ("/api/v1/provider-accounts", provider_account_id),
        ("/api/v1/providers", provider_id),
    ] {
        let (s, _) = delete(&app, &format!("{path}/{id}")).await;
        assert_eq!(s, StatusCode::OK, "cleanup failed for {path}/{id}");
    }
}
