use axum::{extract::State, routing::get, Json, Router};

use crate::ssh::{api as ssh_api, ssh_session_websocket_handler, ssh_websocket_handler};
use tower_http::cors::CorsLayer;
use tower_http::trace::TraceLayer;
use utoipa::OpenApi;
use utoipa_swagger_ui::SwaggerUi;

use crate::{
    api::HealthResponse, arvan_account_delete, arvan_dns, arvan_manager, arvan_wizard,
    azure_account_delete, azure_wizard, background_jobs, blobs, cloudflare_account_delete,
    cloudflare_dns, cloudflare_wizard, database_admin, deployment, entities, exchange_rate_sync,
    global_search, hetzner_account_delete, hetzner_wizard, linode_account_delete, linode_manager,
    linode_wizard, me_person, openapi::ApiDoc, ovh_account_delete, ovh_wizard, person_default_key,
    porkbun_account_delete, porkbun_dns, porkbun_webhook, porkbun_wizard, provider_favicon,
    server_delete_dns, server_introspect, server_local_ssh, state::AppState, wallet_sync,
};

pub fn build_app(state: AppState) -> Router {
    let router = Router::new()
        .merge(SwaggerUi::new("/swagger-ui").url("/api-docs/openapi.json", ApiDoc::openapi()))
        .route("/health", get(health))
        .route("/ws/ssh", get(ssh_websocket_handler))
        .route("/ws/ssh/{session_id}", get(ssh_session_websocket_handler))
        .route(
            "/ws/job-logs/{job_id}",
            get(background_jobs::job_logs_websocket_handler),
        )
        .nest(
            "/api/v1",
            background_jobs::api::routes()
                .merge(global_search::api::routes())
                .merge(hetzner_wizard::api::routes())
                .merge(linode_wizard::api::routes())
                .merge(ovh_wizard::api::routes())
                .merge(arvan_wizard::api::routes())
                .merge(azure_wizard::api::routes())
                .merge(deployment::api::routes())
                .merge(cloudflare_wizard::api::routes())
                .merge(porkbun_wizard::api::routes())
                .merge(person_default_key::api::routes())
                .merge(database_admin::api::routes())
                .merge(entities::routes())
                .merge(blobs::api::routes())
                .merge(ssh_api::routes())
                .merge(server_delete_dns::routes())
                .merge(server_introspect::api::routes())
                .merge(server_local_ssh::api::routes())
                .merge(me_person::api::routes())
                .merge(cloudflare_account_delete::api::routes())
                .merge(porkbun_account_delete::api::routes())
                .merge(hetzner_account_delete::api::routes())
                .merge(linode_account_delete::api::routes())
                .merge(ovh_account_delete::api::routes())
                .merge(arvan_account_delete::api::routes())
                .merge(azure_account_delete::api::routes())
                .merge(cloudflare_dns::api::routes())
                .merge(porkbun_dns::api::routes())
                .merge(arvan_dns::api::routes())
                .merge(porkbun_webhook::api::routes())
                .merge(linode_manager::api::routes())
                .merge(arvan_manager::api::routes())
                .merge(provider_favicon::api::routes())
                .merge(wallet_sync::api::routes())
                .merge(exchange_rate_sync::api::routes()),
        );

    #[cfg(feature = "embed-frontend")]
    let router = router.fallback(crate::frontend::serve);

    router
        .layer(CorsLayer::permissive())
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

/// Health check endpoint.
#[utoipa::path(
    get,
    path = "/health",
    tag = "Health",
    responses(
        (status = 200, description = "Service is healthy", body = HealthResponse),
    )
)]
pub(crate) async fn health(State(state): State<AppState>) -> Json<HealthResponse> {
    Json(HealthResponse {
        status: "ok",
        service: "selfos-backend",
        websocket_connections: state.websocket_connections(),
    })
}
