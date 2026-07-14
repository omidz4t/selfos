use sqlx::sqlite::{SqliteConnectOptions, SqliteJournalMode, SqlitePool, SqlitePoolOptions};
use std::str::FromStr;
use std::time::Duration;

pub async fn connect(database_url: &str) -> Result<SqlitePool, sqlx::Error> {
    tracing::info!(database_url, "connecting to database");

    let options = SqliteConnectOptions::from_str(database_url)?
        .create_if_missing(true)
        .foreign_keys(true)
        .journal_mode(SqliteJournalMode::Wal)
        .busy_timeout(Duration::from_secs(5));

    let pool = SqlitePoolOptions::new()
        .max_connections(5)
        .connect_with(options)
        .await?;

    sqlx::migrate!("./migrations").run(&pool).await?;
    tracing::info!("database migrations applied");

    if let Err(error) = crate::me_person::bootstrap_default_identity(&pool).await {
        tracing::warn!(error = %error, "default identity bootstrap failed");
    }

    if let Err(error) = crate::hetzner_wizard::legacy_pdf::migrate_legacy_invoice_pdfs(&pool).await
    {
        tracing::warn!(error = %error, "legacy Hetzner invoice PDF migration failed");
    }

    Ok(pool)
}
