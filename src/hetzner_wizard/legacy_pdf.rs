//! One-time migration of legacy `pdf_path` invoice files into blob storage.

use sqlx::{Row, SqlitePool};

use crate::blobs::store::{self, StoredBlobInput};
use crate::entities::hetzner_invoice::{self, UpdateHetznerInvoice};
use crate::error::AppResult;

const INVOICE_BLOB_ROLE: &str = "source_pdf";
const HETZNER_INVOICE_REFERENCE_TYPE: &str = "hetzner_invoices";

pub async fn migrate_legacy_invoice_pdfs(pool: &SqlitePool) -> AppResult<()> {
    if !table_has_column(pool, "hetzner_invoices", "pdf_path").await? {
        return Ok(());
    }

    let rows = sqlx::query(
        "SELECT id, pdf_path, source_filename
         FROM hetzner_invoices
         WHERE (blob_id IS NULL OR blob_id = '')
           AND pdf_path IS NOT NULL
           AND trim(pdf_path) != ''",
    )
    .fetch_all(pool)
    .await?;

    for row in rows {
        let invoice_id: String = row.get("id");
        let pdf_path: String = row.get("pdf_path");
        let source_filename: Option<String> = row.get("source_filename");

        let bytes = match std::fs::read(&pdf_path) {
            Ok(bytes) => bytes,
            Err(error) => {
                tracing::warn!(
                    invoice_id = %invoice_id,
                    pdf_path = %pdf_path,
                    error = %error,
                    "skipping legacy Hetzner invoice PDF migration; file missing"
                );
                continue;
            }
        };

        if bytes.is_empty() {
            continue;
        }

        let filename = source_filename
            .filter(|value| !value.trim().is_empty())
            .unwrap_or_else(|| {
                std::path::Path::new(&pdf_path)
                    .file_name()
                    .and_then(|value| value.to_str())
                    .unwrap_or("invoice.pdf")
                    .to_string()
            });

        let stored_blob = store::store_new_blob(
            pool,
            StoredBlobInput {
                filename: &filename,
                mime_type: "application/pdf",
                bytes: &bytes,
            },
        )
        .await?;

        hetzner_invoice::update(
            pool,
            &invoice_id,
            UpdateHetznerInvoice {
                blob_id: Some(stored_blob.id.clone()),
                ..Default::default()
            },
        )
        .await?;

        store::attach_blob_reference(
            pool,
            &stored_blob.id,
            HETZNER_INVOICE_REFERENCE_TYPE,
            &invoice_id,
            INVOICE_BLOB_ROLE,
        )
        .await?;

        sqlx::query("UPDATE hetzner_invoices SET pdf_path = NULL WHERE id = ?")
            .bind(&invoice_id)
            .execute(pool)
            .await?;

        tracing::info!(
            invoice_id = %invoice_id,
            blob_id = %stored_blob.id,
            "migrated legacy Hetzner invoice PDF to blob storage"
        );
    }

    Ok(())
}

async fn table_has_column(pool: &SqlitePool, table: &str, column: &str) -> AppResult<bool> {
    let rows = sqlx::query(&format!("PRAGMA table_info({table})"))
        .fetch_all(pool)
        .await?;

    Ok(rows
        .iter()
        .any(|row| row.get::<String, _>("name") == column))
}
