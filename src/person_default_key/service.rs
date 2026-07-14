use sqlx::SqlitePool;

use crate::entities::person::{self, Person};
use crate::error::{AppError, AppResult};
use crate::types;

pub async fn set_person_default_key(
    pool: &SqlitePool,
    person_id: &str,
    key_id: Option<&str>,
) -> AppResult<Person> {
    person::find_by_id(pool, person_id).await?;

    let next_key_id = match key_id.map(str::trim).filter(|value| !value.is_empty()) {
        None => None,
        Some(id) => {
            let owner_id = sqlx::query_scalar::<_, String>(
                "SELECT person_id FROM person_keys WHERE id = ? AND is_active = 1 LIMIT 1",
            )
            .bind(id)
            .fetch_optional(pool)
            .await?
            .ok_or_else(|| AppError::BadRequest("Managed key not found or inactive".into()))?;

            if owner_id != person_id {
                return Err(AppError::BadRequest(
                    "Managed key does not belong to this person".into(),
                ));
            }

            Some(id.to_string())
        }
    };

    let now = types::now();
    sqlx::query("UPDATE people SET default_key_id = ?, updated_at = ? WHERE id = ?")
        .bind(&next_key_id)
        .bind(&now)
        .bind(person_id)
        .execute(pool)
        .await?;

    person::find_by_id(pool, person_id).await
}
