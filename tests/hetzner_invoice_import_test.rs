mod common;

use axum::{
    body::Body,
    http::{Request, StatusCode},
};
use common::{post, test_app};
use http_body_util::BodyExt;
use serde_json::json;
use tower::ServiceExt;

fn sample_pdf_bytes() -> Vec<u8> {
    let path = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("data/Hetzner_2026-02-01_084000661619.pdf");
    std::fs::read(path).expect("sample invoice pdf")
}

fn multipart_body(filename: &str, bytes: &[u8]) -> (String, Vec<u8>) {
    let boundary = "selfos-test-boundary";
    let mut body = Vec::new();
    body.extend_from_slice(format!("--{boundary}\r\n").as_bytes());
    body.extend_from_slice(
        format!("Content-Disposition: form-data; name=\"file\"; filename=\"{filename}\"\r\n")
            .as_bytes(),
    );
    body.extend_from_slice(b"Content-Type: application/pdf\r\n\r\n");
    body.extend_from_slice(bytes);
    body.extend_from_slice(format!("\r\n--{boundary}--\r\n").as_bytes());
    (boundary.to_string(), body)
}

async fn post_multipart(
    app: &axum::Router,
    uri: &str,
    filename: &str,
    bytes: &[u8],
) -> (StatusCode, serde_json::Value) {
    let (boundary, body) = multipart_body(filename, bytes);
    let response = app
        .clone()
        .oneshot(
            Request::builder()
                .method("POST")
                .uri(uri)
                .header(
                    "content-type",
                    format!("multipart/form-data; boundary={boundary}"),
                )
                .body(Body::from(body))
                .unwrap(),
        )
        .await
        .unwrap();
    let status = response.status();
    let bytes = response.into_body().collect().await.unwrap().to_bytes();
    let json = serde_json::from_slice(&bytes)
        .unwrap_or_else(|_| json!({"raw": String::from_utf8_lossy(&bytes)}));
    (status, json)
}

#[tokio::test]
async fn hetzner_invoice_pdf_import_creates_structured_record() {
    let app = test_app().await;

    let (status, account) = post(
        &app,
        "/api/v1/hetzner-accounts",
        json!({
            "account_email": "ops@hetzner.test",
            "account_name": "Main"
        }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let account_id = account["id"].as_str().unwrap();

    let (status, response) = post_multipart(
        &app,
        &format!("/api/v1/hetzner-accounts/{account_id}/invoices/import"),
        "Hetzner_2026-02-01_084000661619.pdf",
        &sample_pdf_bytes(),
    )
    .await;

    assert_eq!(status, StatusCode::OK, "import failed: {response}");
    assert_eq!(response["created"], true);
    assert_eq!(response["extracted"]["invoice"]["number"], "084000661619");
    assert_eq!(response["extracted"]["invoice"]["date"], "2026-02-01");
    assert_eq!(response["extracted"]["items"].as_array().unwrap().len(), 3);
    assert_eq!(response["extracted"]["summary"]["total_incl_vat"], 93.12);
    assert_eq!(response["invoice"]["invoice_number"], "084000661619");
    assert_eq!(response["invoice"]["hetzner_account_id"], account_id);

    let blob_id = response["invoice"]["blob_id"]
        .as_str()
        .expect("invoice should reference stored blob");
    assert!(blob_id.starts_with("fil_"));

    let (status, blob_record) = common::get(&app, &format!("/api/v1/blobs/{blob_id}")).await;
    assert_eq!(status, StatusCode::OK);
    assert!(blob_record["storage_path"]
        .as_str()
        .unwrap_or("")
        .contains(blob_id));

    let (status, references) = common::get(
        &app,
        &format!(
            "/api/v1/blob-references?reference_type=hetzner_invoices&reference_id={}",
            response["invoice"]["id"].as_str().unwrap()
        ),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(references.as_array().unwrap().len(), 1);
    assert_eq!(references[0]["blob_id"], blob_id);

    let invoice_id = response["invoice"]["id"].as_str().unwrap();
    let (status, items) = common::get(
        &app,
        &format!("/api/v1/hetzner-invoice-items?hetzner_invoice_id={invoice_id}"),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let items = items.as_array().unwrap();
    assert_eq!(items.len(), 3);
    assert_eq!(items[0]["product_code"], "AX52 Dedicated Server");
    assert_eq!(items[0]["total_excl_vat"], 62.3);
}
