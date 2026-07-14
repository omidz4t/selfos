//! Sync public wallet transaction history from explorers / public APIs.

pub mod api;
mod service;

pub use service::{
    ensure_wallet_for_person, sync_wallet, validated_direction, validated_tx_status,
    SyncWalletResult, TxDirection, TxStatus,
};
