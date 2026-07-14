//! SelfOS backend — personal infrastructure and life-management API.
//!
//! The crate exposes an Axum application builder, SQLite connectivity, and
//! generated CRUD handlers for every entity in the domain schema.

pub mod account_project;
pub mod api;
pub mod app;
pub mod arvan_account_delete;
pub mod arvan_dns;
pub mod arvan_manager;
pub mod arvan_wizard;
pub mod azure_account_delete;
pub mod azure_wizard;
pub mod background_jobs;
pub mod blobs;
pub mod cloudflare_account_delete;
pub mod cloudflare_dns;
pub mod cloudflare_wizard;
pub mod config;
pub mod crypto_prices;
pub mod database_admin;
pub mod db;
pub mod deployment;
pub mod dns_server_link;
pub mod entities;
pub mod error;
pub mod exchange_rate_sync;
#[cfg(feature = "embed-frontend")]
pub mod frontend;
pub mod global_search;
pub mod hetzner_account_delete;
pub mod hetzner_wizard;
pub mod ids;
pub mod ip_geolocation;
pub mod linode_account_delete;
pub mod linode_manager;
pub mod linode_wizard;
pub mod me_person;
pub mod openapi;
pub mod ovh_account_delete;
pub mod ovh_wizard;
pub mod person_default_key;
pub mod porkbun_account_delete;
pub mod porkbun_dns;
pub mod porkbun_webhook;
pub mod porkbun_wizard;
pub mod provider_favicon;
pub mod server_delete_dns;
pub mod server_introspect;
pub mod server_local_ssh;
pub mod server_status;
pub mod ssh;
pub mod state;
pub mod payout_fields;
pub mod subscription_fields;
pub mod tui;
pub mod types;
pub mod wallet_networks;
pub mod wallet_sync;

pub use app::build_app;
pub use config::Config;
pub use db::connect;
pub use error::{AppError, AppResult};
pub use state::AppState;
