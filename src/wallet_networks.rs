//! Supported blockchain networks for wallet asset management.

use serde::{Deserialize, Serialize};
use utoipa::ToSchema;

use crate::error::{AppError, AppResult};

pub const BITCOIN: &str = "bitcoin";
pub const BITCOIN_CASH: &str = "bitcoin-cash";
pub const LITECOIN: &str = "litecoin";
pub const DOGECOIN: &str = "dogecoin";
pub const ETHEREUM: &str = "ethereum";
pub const POLYGON: &str = "polygon";
pub const ARBITRUM: &str = "arbitrum";
pub const OPTIMISM: &str = "optimism";
pub const BASE: &str = "base";
pub const BSC: &str = "bsc";
pub const AVALANCHE: &str = "avalanche";
pub const SOLANA: &str = "solana";
pub const TRON: &str = "tron";
pub const TON: &str = "ton";
pub const SUI: &str = "sui";
pub const COSMOS: &str = "cosmos";
pub const NEAR: &str = "near";

pub const ALL: &[&str] = &[
    BITCOIN, BITCOIN_CASH, LITECOIN, DOGECOIN, ETHEREUM, POLYGON, ARBITRUM, OPTIMISM, BASE, BSC,
    AVALANCHE, SOLANA, TRON, TON, SUI, COSMOS, NEAR,
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, ToSchema)]
#[serde(rename_all = "snake_case")]
pub enum WalletNetwork {
    Bitcoin,
    #[serde(rename = "bitcoin-cash")]
    BitcoinCash,
    Litecoin,
    Dogecoin,
    Ethereum,
    Polygon,
    Arbitrum,
    Optimism,
    Base,
    Bsc,
    Avalanche,
    Solana,
    Tron,
    Ton,
    Sui,
    Cosmos,
    Near,
}

pub fn normalize(network: &str) -> String {
    match network.trim().to_lowercase().as_str() {
        "btc" | "bitcoin" => BITCOIN.to_string(),
        "bch" | "bitcoin-cash" | "bitcoincash" | "bitcoin_cash" | "bcash" => {
            BITCOIN_CASH.to_string()
        }
        "ltc" | "litecoin" => LITECOIN.to_string(),
        "doge" | "dogecoin" => DOGECOIN.to_string(),
        "eth" | "ethereum" | "mainnet" => ETHEREUM.to_string(),
        "matic" | "polygon" | "pol" => POLYGON.to_string(),
        "arb" | "arbitrum" | "arbitrum-one" => ARBITRUM.to_string(),
        "op" | "optimism" => OPTIMISM.to_string(),
        "base" => BASE.to_string(),
        "bnb" | "bsc" | "binance" | "binance-smart-chain" => BSC.to_string(),
        "avax" | "avalanche" | "avalanche-c" | "avalanche-c-chain" => AVALANCHE.to_string(),
        "sol" | "solana" => SOLANA.to_string(),
        "trx" | "tron" => TRON.to_string(),
        "ton" | "toncoin" => TON.to_string(),
        "sui" => SUI.to_string(),
        "atom" | "cosmos" => COSMOS.to_string(),
        "near" => NEAR.to_string(),
        s if ALL.contains(&s) => s.to_string(),
        other => other.to_string(),
    }
}

pub fn validated(network: &str) -> AppResult<String> {
    let normalized = normalize(network);
    if ALL.contains(&normalized.as_str()) {
        Ok(normalized)
    } else {
        Err(AppError::BadRequest(format!(
            "invalid wallet network `{network}` (expected one of: {})",
            ALL.join(", ")
        )))
    }
}

pub fn native_symbol(network: &str) -> &'static str {
    match normalize(network).as_str() {
        BITCOIN => "BTC",
        BITCOIN_CASH => "BCH",
        LITECOIN => "LTC",
        DOGECOIN => "DOGE",
        ETHEREUM => "ETH",
        POLYGON => "POL",
        ARBITRUM | OPTIMISM | BASE => "ETH",
        BSC => "BNB",
        AVALANCHE => "AVAX",
        SOLANA => "SOL",
        TRON => "TRX",
        TON => "TON",
        SUI => "SUI",
        COSMOS => "ATOM",
        NEAR => "NEAR",
        _ => "UNKNOWN",
    }
}

pub fn explorer_address_url(network: &str, address: &str) -> String {
    let addr = address.trim();
    match normalize(network).as_str() {
        BITCOIN => format!("https://mempool.space/address/{addr}"),
        BITCOIN_CASH => format!("https://blockchair.com/bitcoin-cash/address/{addr}"),
        LITECOIN => format!("https://blockchair.com/litecoin/address/{addr}"),
        DOGECOIN => format!("https://blockchair.com/dogecoin/address/{addr}"),
        ETHEREUM => format!("https://etherscan.io/address/{addr}"),
        POLYGON => format!("https://polygonscan.com/address/{addr}"),
        ARBITRUM => format!("https://arbiscan.io/address/{addr}"),
        OPTIMISM => format!("https://optimistic.etherscan.io/address/{addr}"),
        BASE => format!("https://basescan.org/address/{addr}"),
        BSC => format!("https://bscscan.com/address/{addr}"),
        AVALANCHE => format!("https://snowtrace.io/address/{addr}"),
        SOLANA => format!("https://solscan.io/account/{addr}"),
        TRON => format!("https://tronscan.org/#/address/{addr}"),
        TON => format!("https://tonviewer.com/{addr}"),
        SUI => format!("https://suiscan.xyz/mainnet/account/{addr}"),
        COSMOS => format!("https://www.mintscan.io/cosmos/address/{addr}"),
        NEAR => format!("https://nearblocks.io/address/{addr}"),
        _ => String::new(),
    }
}

pub fn explorer_tx_url(network: &str, tx_hash: &str) -> String {
    let hash = tx_hash.trim();
    match normalize(network).as_str() {
        BITCOIN => format!("https://mempool.space/tx/{hash}"),
        BITCOIN_CASH => format!("https://blockchair.com/bitcoin-cash/transaction/{hash}"),
        LITECOIN => format!("https://blockchair.com/litecoin/transaction/{hash}"),
        DOGECOIN => format!("https://blockchair.com/dogecoin/transaction/{hash}"),
        ETHEREUM => format!("https://etherscan.io/tx/{hash}"),
        POLYGON => format!("https://polygonscan.com/tx/{hash}"),
        ARBITRUM => format!("https://arbiscan.io/tx/{hash}"),
        OPTIMISM => format!("https://optimistic.etherscan.io/tx/{hash}"),
        BASE => format!("https://basescan.org/tx/{hash}"),
        BSC => format!("https://bscscan.com/tx/{hash}"),
        AVALANCHE => format!("https://snowtrace.io/tx/{hash}"),
        SOLANA => format!("https://solscan.io/tx/{hash}"),
        TRON => format!("https://tronscan.org/#/transaction/{hash}"),
        TON => format!("https://tonviewer.com/transaction/{hash}"),
        SUI => format!("https://suiscan.xyz/mainnet/tx/{hash}"),
        COSMOS => format!("https://www.mintscan.io/cosmos/tx/{hash}"),
        NEAR => format!("https://nearblocks.io/txns/{hash}"),
        _ => String::new(),
    }
}

/// Very lightweight address shape checks (not full checksum validation).
pub fn validate_address_shape(network: &str, address: &str) -> AppResult<()> {
    let addr = address.trim();
    if addr.is_empty() {
        return Err(AppError::BadRequest("wallet address is required".into()));
    }
    if addr.len() < 8 || addr.len() > 128 {
        return Err(AppError::BadRequest(
            "wallet address length looks invalid".into(),
        ));
    }

    match normalize(network).as_str() {
        BITCOIN | LITECOIN | DOGECOIN => {
            if !(addr.starts_with('1')
                || addr.starts_with('3')
                || addr.starts_with("bc1")
                || addr.starts_with("ltc1")
                || addr.starts_with('L')
                || addr.starts_with('M')
                || addr.starts_with('D')
                || addr.starts_with("tb1"))
            {
                return Err(AppError::BadRequest(format!(
                    "address does not look like a {network} address"
                )));
            }
        }
        BITCOIN_CASH => {
            // CashAddr (preferred) or legacy Base58.
            let lower = addr.to_ascii_lowercase();
            let cashaddr = lower
                .strip_prefix("bitcoincash:")
                .unwrap_or(lower.as_str());
            let looks_cash = cashaddr.starts_with('q')
                || cashaddr.starts_with('p')
                || cashaddr.starts_with('r');
            let looks_legacy = addr.starts_with('1') || addr.starts_with('3');
            if !(looks_cash || looks_legacy) {
                return Err(AppError::BadRequest(
                    "Bitcoin Cash address should be CashAddr (bitcoincash:q… / q…) or legacy 1…/3…"
                        .into(),
                ));
            }
        }
        ETHEREUM | POLYGON | ARBITRUM | OPTIMISM | BASE | BSC | AVALANCHE => {
            if !(addr.starts_with("0x") && addr.len() == 42) {
                return Err(AppError::BadRequest(
                    "EVM address must be 0x-prefixed 42-character hex".into(),
                ));
            }
        }
        SOLANA | NEAR | SUI | TON | COSMOS => {
            // base58 / bech32 / account ids — accept non-empty printable
            if addr.contains(' ') {
                return Err(AppError::BadRequest(
                    "wallet address must not contain spaces".into(),
                ));
            }
        }
        TRON => {
            // Accept base58 (T…), hex (41…), or EVM-style 0x… (20-byte payload).
            let ok = (addr.starts_with('T') && addr.len() >= 30)
                || (addr.starts_with("41")
                    && addr.len() == 42
                    && addr.chars().all(|c| c.is_ascii_hexdigit()))
                || (addr.starts_with("0x")
                    && addr.len() == 42
                    && addr[2..].chars().all(|c| c.is_ascii_hexdigit()));
            if !ok {
                return Err(AppError::BadRequest(
                    "Tron address should be base58 (T…), hex (41…), or 0x-prefixed 20-byte hex"
                        .into(),
                ));
            }
        }
        _ => {}
    }
    Ok(())
}
