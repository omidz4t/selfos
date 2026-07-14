use serde::Serialize;
use utoipa::ToSchema;

#[derive(Debug, Serialize, ToSchema)]
pub struct HealthResponse {
    pub status: &'static str,
    pub service: &'static str,
    pub websocket_connections: usize,
}

#[derive(Debug, Serialize, ToSchema)]
pub struct DeleteResponse {
    pub deleted: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub id: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn delete_response_serializes_without_id_when_none() {
        let json = serde_json::to_string(&DeleteResponse {
            deleted: true,
            id: None,
        })
        .unwrap();
        assert_eq!(json, r#"{"deleted":true}"#);
    }

    #[test]
    fn delete_response_serializes_id_when_present() {
        let json = serde_json::to_string(&DeleteResponse {
            deleted: true,
            id: Some("prv_00000000000000000000".into()),
        })
        .unwrap();
        assert!(json.contains(r#""id":"prv_00000000000000000000""#));
    }
}
