//! Sync live crypto/USD rates into the `exchange_rates` table.

pub mod api;
pub mod service;

pub use service::sync_crypto_usd_rates;
