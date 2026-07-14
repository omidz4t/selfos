mod common;

use common::{post, test_app};

#[tokio::test]
async fn linode_shutdown_route_is_registered() {
    let app = test_app().await;

    let (_status, response) = post(
        &app,
        "/api/v1/servers/srv_000000006aaaaaaa0000/linode-shutdown",
        serde_json::json!({}),
    )
    .await;

    assert!(
        response.get("message").is_some() || response.get("error").is_some(),
        "route should return JSON API error, got {response:?}"
    );
    let message = response["message"]
        .as_str()
        .or_else(|| response["error"].as_str())
        .unwrap_or("");
    assert!(
        message.to_lowercase().contains("not found"),
        "unexpected response: {response:?}"
    );
}

#[tokio::test]
async fn deployment_shutdown_route_is_registered() {
    let app = test_app().await;

    let (_status, response) = post(
        &app,
        "/api/v1/deployment-jobs/00000000-0000-0000-0000-000000000000/shutdown",
        serde_json::json!({}),
    )
    .await;

    assert!(
        response.get("message").is_some() || response.get("error").is_some(),
        "route should return JSON API error, got {response:?}"
    );
    let message = response["message"]
        .as_str()
        .or_else(|| response["error"].as_str())
        .unwrap_or("");
    assert!(
        message.to_lowercase().contains("not found"),
        "unexpected response: {response:?}"
    );
}
