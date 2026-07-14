//! Sonyflake public IDs and `entity_id_types` / `entity_ids` registry.

use selfos_backend::connect;
use selfos_backend::entities::provider::{self, CreateProvider};
use selfos_backend::ids::{is_valid_shape, parse_id};

const EXPECTED_PREFIX_COUNT: i64 = 31;

#[tokio::test]
async fn registry_tables_exist_and_are_seeded() {
    let pool = connect("sqlite::memory:").await.unwrap();

    let prefix_count: i64 = sqlx::query_scalar("SELECT COUNT(*) FROM entity_id_types")
        .fetch_one(&pool)
        .await
        .unwrap();
    assert_eq!(prefix_count, EXPECTED_PREFIX_COUNT);

    let srv_prefix: String =
        sqlx::query_scalar("SELECT prefix FROM entity_id_types WHERE table_name = 'servers'")
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(srv_prefix, "srv");
}

#[tokio::test]
async fn create_registers_public_id_in_entity_ids() {
    let pool = connect("sqlite::memory:").await.unwrap();

    let created = provider::create(
        &pool,
        CreateProvider {
            name: "ID Test Provider".into(),
            website: None,
            api_base_url: None,
            favicon: None,
            site_title: None,
            site_description: None,
        },
    )
    .await
    .unwrap();

    assert!(is_valid_shape(&created.id));
    let (prefix, _flake) = parse_id(&created.id).unwrap();
    assert_eq!(prefix, "prv");

    let registered_table: String =
        sqlx::query_scalar("SELECT table_name FROM entity_ids WHERE id = ?")
            .bind(&created.id)
            .fetch_one(&pool)
            .await
            .unwrap();
    assert_eq!(registered_table, "providers");

    let fetched = provider::find_by_id(&pool, &created.id).await.unwrap();
    assert_eq!(fetched.id, created.id);
}

#[tokio::test]
async fn invalid_id_shape_returns_bad_request() {
    let pool = connect("sqlite::memory:").await.unwrap();

    let err = provider::find_by_id(&pool, "99999").await.unwrap_err();
    assert!(err.to_string().contains("invalid entity id format"));
}

#[tokio::test]
async fn registry_prefix_table_roundtrip() {
    let pool = connect("sqlite::memory:").await.unwrap();
    let prefix = selfos_backend::ids::prefix_for_table(&pool, "domains")
        .await
        .unwrap();
    assert_eq!(prefix, "dom");
    let table = selfos_backend::ids::table_for_prefix(&pool, "dom")
        .await
        .unwrap();
    assert_eq!(table, "domains");
}

#[tokio::test]
async fn wrong_prefix_for_table_returns_bad_request() {
    let pool = connect("sqlite::memory:").await.unwrap();

    let err = provider::find_by_id(&pool, "srv_00000000000000000000")
        .await
        .unwrap_err();
    assert!(err.to_string().contains("does not match table"));
}
