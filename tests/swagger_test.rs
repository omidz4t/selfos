mod common;

use axum::http::StatusCode;
use common::{get, test_app};

#[tokio::test]
async fn swagger_ui_and_openapi_spec_are_available() {
    let app = test_app().await;

    let (status, _) = get(&app, "/swagger-ui/").await;
    assert!(
        status == StatusCode::OK || status == StatusCode::MOVED_PERMANENTLY,
        "swagger-ui should be reachable, got {status}"
    );

    let (status, body) = get(&app, "/api-docs/openapi.json").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["info"]["title"], "SelfOS API");
    assert!(body["paths"].is_object());
    assert!(body["paths"]["/api/v1/providers"].is_object());
    assert!(body["paths"]["/health"].is_object());
}
