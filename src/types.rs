use chrono::Utc;

/// Returns the current UTC timestamp as an ISO-8601 string.
pub fn now() -> String {
    Utc::now().format("%Y-%m-%dT%H:%M:%S%.fZ").to_string()
}

/// Converts a Rust bool to the SQLite integer representation.
pub fn bool_to_int(value: bool) -> i64 {
    i64::from(value)
}

/// Converts a SQLite integer to a Rust bool.
pub fn int_to_bool(value: i64) -> bool {
    value != 0
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bool_roundtrip() {
        assert!(int_to_bool(bool_to_int(true)));
        assert!(!int_to_bool(bool_to_int(false)));
        assert_eq!(bool_to_int(true), 1);
        assert_eq!(bool_to_int(false), 0);
    }

    #[test]
    fn now_is_non_empty() {
        assert!(!now().is_empty());
    }
}
