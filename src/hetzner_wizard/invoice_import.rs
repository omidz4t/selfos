//! Import Hetzner invoice PDFs for an account.

use serde::Serialize;
use sqlx::{Row, SqlitePool};

use crate::blobs::store::{self, StoredBlobInput};
use crate::entities::hetzner_account;
use crate::entities::hetzner_invoice::{
    self, CreateHetznerInvoice, HetznerInvoice, UpdateHetznerInvoice,
};
use crate::error::{AppError, AppResult};

use super::invoice_items::sync_invoice_items;
use super::invoice_pdf::{self, HetznerInvoiceExtract};

const INVOICE_BLOB_ROLE: &str = "source_pdf";
const HETZNER_INVOICE_REFERENCE_TYPE: &str = "hetzner_invoices";

#[derive(Debug, Serialize)]
pub struct ImportHetznerInvoiceResponse {
    pub invoice: HetznerInvoice,
    pub extracted: HetznerInvoiceExtract,
    pub created: bool,
}

pub async fn import_invoice_pdf(
    pool: &SqlitePool,
    hetzner_account_id: &str,
    filename: &str,
    pdf_bytes: &[u8],
) -> AppResult<ImportHetznerInvoiceResponse> {
    hetzner_account::find_by_id(pool, hetzner_account_id).await?;

    let extracted = invoice_pdf::parse_invoice_pdf(pdf_bytes).map_err(|error| {
        AppError::BadRequest(format!("failed to parse Hetzner invoice PDF: {error}"))
    })?;

    let extracted_json = serde_json::to_string(&extracted)
        .map_err(|error| AppError::BadRequest(error.to_string()))?;

    let existing = existing_invoice(pool, hetzner_account_id, &extracted.invoice.number).await?;

    let (invoice, created) = if let Some((invoice_id, blob_id)) = existing {
        let stored_blob = if let Some(blob_id) = blob_id {
            store::replace_blob_bytes(
                pool,
                &blob_id,
                StoredBlobInput {
                    filename,
                    mime_type: "application/pdf",
                    bytes: pdf_bytes,
                },
            )
            .await?
        } else {
            store::store_new_blob(
                pool,
                StoredBlobInput {
                    filename,
                    mime_type: "application/pdf",
                    bytes: pdf_bytes,
                },
            )
            .await?
        };

        let updated = hetzner_invoice::update(
            pool,
            &invoice_id,
            UpdateHetznerInvoice {
                hetzner_account_id: Some(hetzner_account_id.to_string()),
                invoice_number: Some(extracted.invoice.number.clone()),
                invoice_date: Some(extracted.invoice.date.clone()),
                customer_id: Some(extracted.invoice.customer_id.clone()),
                currency: Some(extracted.currency.clone()),
                subtotal_excl_vat: Some(extracted.summary.subtotal_excl_vat),
                tax_rate: Some(extracted.summary.tax.rate),
                tax_amount: Some(extracted.summary.tax.amount),
                tax_code: Some(extracted.summary.tax.code.clone()),
                total_incl_vat: Some(extracted.summary.total_incl_vat),
                payment_note: extracted.payment_note.clone(),
                source_filename: Some(filename.to_string()),
                blob_id: Some(stored_blob.id.clone()),
                extracted_data: Some(extracted_json),
                status: Some("imported".to_string()),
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

        sync_invoice_items(pool, &invoice_id, hetzner_account_id, &extracted).await?;

        (updated, false)
    } else {
        let stored_blob = store::store_new_blob(
            pool,
            StoredBlobInput {
                filename,
                mime_type: "application/pdf",
                bytes: pdf_bytes,
            },
        )
        .await?;

        let created_invoice = hetzner_invoice::create(
            pool,
            CreateHetznerInvoice {
                hetzner_account_id: hetzner_account_id.to_string(),
                invoice_number: extracted.invoice.number.clone(),
                invoice_date: Some(extracted.invoice.date.clone()),
                customer_id: Some(extracted.invoice.customer_id.clone()),
                currency: Some(extracted.currency.clone()),
                subtotal_excl_vat: Some(extracted.summary.subtotal_excl_vat),
                tax_rate: Some(extracted.summary.tax.rate),
                tax_amount: Some(extracted.summary.tax.amount),
                tax_code: Some(extracted.summary.tax.code.clone()),
                total_incl_vat: extracted.summary.total_incl_vat,
                payment_note: extracted.payment_note.clone(),
                source_filename: Some(filename.to_string()),
                blob_id: Some(stored_blob.id.clone()),
                extracted_data: extracted_json,
                status: Some("imported".to_string()),
            },
        )
        .await?;

        store::attach_blob_reference(
            pool,
            &stored_blob.id,
            HETZNER_INVOICE_REFERENCE_TYPE,
            &created_invoice.id,
            INVOICE_BLOB_ROLE,
        )
        .await?;

        sync_invoice_items(pool, &created_invoice.id, hetzner_account_id, &extracted).await?;

        (created_invoice, true)
    };

    Ok(ImportHetznerInvoiceResponse {
        invoice,
        extracted,
        created,
    })
}

async fn existing_invoice(
    pool: &SqlitePool,
    hetzner_account_id: &str,
    invoice_number: &str,
) -> AppResult<Option<(String, Option<String>)>> {
    let row = sqlx::query(
        "SELECT id, blob_id FROM hetzner_invoices
         WHERE hetzner_account_id = ? AND invoice_number = ?",
    )
    .bind(hetzner_account_id)
    .bind(invoice_number)
    .fetch_optional(pool)
    .await?;

    Ok(row.map(|value| (value.get("id"), value.get::<Option<String>, _>("blob_id"))))
}
