//! Generated entity modules — one per database table.

pub mod provider;
pub mod provider_account;
pub mod cloudflare_account;
pub mod porkbun_account;
pub mod linode_account;
pub mod hetzner_account;
pub mod ovh_account;
pub mod azure_account;
pub mod arvan_account;
pub mod project;
pub mod person;
pub mod person_key;
pub mod person_key_access;
pub mod website;
pub mod website_account;
pub mod server;
pub mod domain;
pub mod dns_record;
pub mod domain_activity;
pub mod domain_invoice;
pub mod server_access;
pub mod server_service;
pub mod server_service_account;
pub mod server_systemd_unit;
pub mod server_invoice;
pub mod hetzner_invoice;
pub mod hetzner_invoice_item;
pub mod blob;
pub mod blob_reference;
pub mod exchange_rate;
pub mod subscription;
pub mod subscription_invoice;
pub mod wallet;
pub mod payout;
pub mod wallet_transaction;
pub mod server_activity;
pub mod tag;
pub mod tag_assignment;
pub mod server_project;
pub mod project_person;
pub mod project_domain;
pub mod project_dns_record;

use axum::Router;

use crate::state::AppState;

pub fn routes() -> Router<AppState> {
    Router::new()
        .nest("/providers", provider::routes())
        .nest("/provider-accounts", provider_account::routes())
        .nest("/cloudflare-accounts", cloudflare_account::routes())
        .nest("/porkbun-accounts", porkbun_account::routes())
        .nest("/linode-accounts", linode_account::routes())
        .nest("/hetzner-accounts", hetzner_account::routes())
        .nest("/ovh-accounts", ovh_account::routes())
        .nest("/azure-accounts", azure_account::routes())
        .nest("/arvan-accounts", arvan_account::routes())
        .nest("/projects", project::routes())
        .nest("/people", person::routes())
        .nest("/person-keys", person_key::routes())
        .nest("/person-key-access", person_key_access::routes())
        .nest("/websites", website::routes())
        .nest("/website-accounts", website_account::routes())
        .nest("/servers", server::routes())
        .nest("/domains", domain::routes())
        .nest("/dns-records", dns_record::routes())
        .nest("/domain-activities", domain_activity::routes())
        .nest("/domain-invoices", domain_invoice::routes())
        .nest("/server-access", server_access::routes())
        .nest("/server-services", server_service::routes())
        .nest("/server-service-accounts", server_service_account::routes())
        .nest("/server-systemd-units", server_systemd_unit::routes())
        .nest("/server-invoices", server_invoice::routes())
        .nest("/hetzner-invoices", hetzner_invoice::routes())
        .nest("/hetzner-invoice-items", hetzner_invoice_item::routes())
        .nest("/blobs", blob::routes())
        .nest("/blob-references", blob_reference::routes())
        .nest("/exchange-rates", exchange_rate::routes())
        .nest("/subscriptions", subscription::routes())
        .nest("/subscription-invoices", subscription_invoice::routes())
        .nest("/wallets", wallet::routes())
        .nest("/payouts", payout::routes())
        .nest("/wallet-transactions", wallet_transaction::routes())
        .nest("/server-activities", server_activity::routes())
        .nest("/tags", tag::routes())
        .nest("/tag-assignments", tag_assignment::routes())
        .nest("/server-projects", server_project::routes())
        .nest("/project-people", project_person::routes())
        .nest("/project-domains", project_domain::routes())
        .nest("/project-dns-records", project_dns_record::routes())
}
