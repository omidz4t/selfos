use axum::{
    http::StatusCode,
    response::{IntoResponse, Response},
    Json,
};
use serde::{Deserialize, Serialize};
use thiserror::Error;
use utoipa::ToSchema;

pub type AppResult<T> = Result<T, AppError>;

#[derive(Debug, Serialize, Deserialize, ToSchema)]
pub struct ErrorBody {
    pub error: &'static str,
    pub message: String,
}

#[derive(Debug, Error)]
pub enum AppError {
    #[error("database error: {0}")]
    Database(#[from] sqlx::Error),
    #[error("{entity} `{id}` not found")]
    NotFound { entity: String, id: String },
    #[error("bad request: {0}")]
    BadRequest(String),
    #[error("conflict: {0}")]
    Conflict(String),
}

impl AppError {
    pub fn not_found(entity: &str, id: impl Into<String>) -> Self {
        Self::NotFound {
            entity: entity.to_owned(),
            id: id.into(),
        }
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match self {
            Self::Database(ref error) => {
                tracing::error!("database error: {error}");
                if let sqlx::Error::Database(ref db) = error {
                    if db.is_unique_violation() {
                        return (
                            StatusCode::CONFLICT,
                            Json(ErrorBody {
                                error: "conflict",
                                message: db.message().to_owned(),
                            }),
                        )
                            .into_response();
                    }
                }
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(ErrorBody {
                        error: "internal server error",
                        message: self.to_string(),
                    }),
                )
                    .into_response()
            }
            Self::NotFound { .. } => (
                StatusCode::NOT_FOUND,
                Json(ErrorBody {
                    error: "not found",
                    message: self.to_string(),
                }),
            )
                .into_response(),
            Self::BadRequest(_) => (
                StatusCode::BAD_REQUEST,
                Json(ErrorBody {
                    error: "bad request",
                    message: self.to_string(),
                }),
            )
                .into_response(),
            Self::Conflict(_) => (
                StatusCode::CONFLICT,
                Json(ErrorBody {
                    error: "conflict",
                    message: self.to_string(),
                }),
            )
                .into_response(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use http_body_util::BodyExt;

    async fn body_message(response: Response) -> String {
        let bytes = response
            .into_body()
            .collect()
            .await
            .expect("response body")
            .to_bytes();
        let text = String::from_utf8(bytes.to_vec()).expect("utf8 body");
        let value: serde_json::Value = serde_json::from_str(&text).expect("error json");
        value["message"].as_str().expect("message field").to_owned()
    }

    #[test]
    fn not_found_formats_entity_and_id() {
        let err = AppError::not_found("provider", "prv_00000000000000000000");
        assert!(err.to_string().contains("provider"));
        assert!(err.to_string().contains("prv_00000000000000000000"));
    }

    #[tokio::test]
    async fn not_found_maps_to_404() {
        let response = AppError::not_found("server", "srv_test").into_response();
        assert_eq!(response.status(), StatusCode::NOT_FOUND);
        assert_eq!(body_message(response).await, "server `srv_test` not found");
    }

    #[tokio::test]
    async fn bad_request_maps_to_400() {
        let response = AppError::BadRequest("invalid entity id format".into()).into_response();
        assert_eq!(response.status(), StatusCode::BAD_REQUEST);
        assert_eq!(
            body_message(response).await,
            "bad request: invalid entity id format"
        );
    }

    #[tokio::test]
    async fn conflict_maps_to_409() {
        let response = AppError::Conflict("duplicate name".into()).into_response();
        assert_eq!(response.status(), StatusCode::CONFLICT);
        assert_eq!(body_message(response).await, "conflict: duplicate name");
    }
}
