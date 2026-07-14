mod common;

use axum::http::StatusCode;
use serde_json::json;

use selfos_backend::entities::person::{self, CreatePerson};
use selfos_backend::entities::person_key::{self, CreatePersonKey};

#[tokio::test]
async fn set_person_default_key_validates_owner_and_updates_person() {
    let (app, pool) = common::test_app_with_pool().await;

    let person = person::create(
        &pool,
        CreatePerson {
            full_name: "Alice".into(),
            emoji: None,
            icon: None,
            photo_blob_id: None,
            email: None,
            phone: None,
            role: None,
            wallet_network: None,
            wallet_address: None,
            default_key_id: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let other = person::create(
        &pool,
        CreatePerson {
            full_name: "Bob".into(),
            emoji: None,
            icon: None,
            photo_blob_id: None,
            email: None,
            phone: None,
            role: None,
            wallet_network: None,
            wallet_address: None,
            default_key_id: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let key = person_key::create(
        &pool,
        CreatePersonKey {
            person_id: person.id.clone(),
            key_name: Some("main".into()),
            key_type: Some("ed25519".into()),
            key_value: Some("ssh-ed25519 AAA".into()),
            fingerprint: None,
            is_active: Some(true),
            expires_at: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let foreign_key = person_key::create(
        &pool,
        CreatePersonKey {
            person_id: other.id.clone(),
            key_name: Some("other".into()),
            key_type: Some("ed25519".into()),
            key_value: Some("ssh-ed25519 BBB".into()),
            fingerprint: None,
            is_active: Some(true),
            expires_at: None,
            notes: None,
        },
    )
    .await
    .unwrap();

    let (status, _) = common::request(
        &app,
        "PATCH",
        &format!("/api/v1/people/{}/default-key", person.id),
        Some(json!({ "key_id": foreign_key.id })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, body) = common::request(
        &app,
        "PATCH",
        &format!("/api/v1/people/{}/default-key", person.id),
        Some(json!({ "key_id": key.id })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["default_key_id"], key.id);

    let updated = person::find_by_id(&pool, &person.id).await.unwrap();
    assert_eq!(updated.default_key_id.as_deref(), Some(key.id.as_str()));
}
