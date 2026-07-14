//! Public ID formatting: `{prefix}_{base36_body}`.

const BODY_LEN: usize = 20;
const BODY_CHARS: &[u8; 36] = b"0123456789abcdefghijklmnopqrstuvwxyz";

/// Encodes a Sonyflake `u64` as a fixed-width lowercase base36 string.
pub fn encode_body(flake: u64) -> String {
    if flake == 0 {
        return "0".repeat(BODY_LEN);
    }
    let mut value = flake;
    let mut digits = Vec::with_capacity(BODY_LEN);
    while value > 0 {
        let rem = (value % 36) as usize;
        digits.push(BODY_CHARS[rem]);
        value /= 36;
    }
    digits.reverse();
    let mut body = String::with_capacity(BODY_LEN);
    let pad = BODY_LEN.saturating_sub(digits.len());
    body.extend(std::iter::repeat_n('0', pad));
    for ch in digits {
        body.push(ch as char);
    }
    body
}

/// Formats a full public entity ID.
pub fn format_id(prefix: &str, flake: u64) -> String {
    format!("{prefix}_{}", encode_body(flake))
}

/// Parses `prefix` and raw flake from a public ID.
pub fn parse_id(id: &str) -> Option<(&str, u64)> {
    let (prefix, body) = id.split_once('_')?;
    if prefix.len() != 3 || !prefix.bytes().all(|b| b.is_ascii_lowercase()) {
        return None;
    }
    if body.len() != BODY_LEN
        || !body
            .bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit())
    {
        return None;
    }
    let mut value = 0_u64;
    for ch in body.bytes() {
        let digit = match ch {
            b'0'..=b'9' => ch - b'0',
            b'a'..=b'z' => ch - b'a' + 10,
            _ => return None,
        };
        value = value.checked_mul(36)?.checked_add(u64::from(digit))?;
    }
    Some((prefix, value))
}

/// Returns true when `id` matches the public ID shape.
pub fn is_valid_shape(id: &str) -> bool {
    parse_id(id).is_some()
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn roundtrip_body() {
        let flake = 1_234_567_890_123_456_789;
        let body = encode_body(flake);
        assert_eq!(body.len(), BODY_LEN);
        let id = format_id("srv", flake);
        assert_eq!(id, format!("srv_{body}"));
        let (prefix, parsed) = parse_id(&id).unwrap();
        assert_eq!(prefix, "srv");
        assert_eq!(parsed, flake);
    }

    #[test]
    fn rejects_bad_shape() {
        assert!(!is_valid_shape("srv_short"));
        assert!(!is_valid_shape("SRV_01234567890123456789"));
        assert!(!is_valid_shape("12_01234567890123456789"));
        assert!(!is_valid_shape(""));
        assert!(!is_valid_shape("srv_0123456789012345678"));
    }

    #[test]
    fn encode_body_zero_is_padded() {
        assert_eq!(encode_body(0), "00000000000000000000");
    }

    #[test]
    fn all_table_prefixes_format_valid_ids() {
        for prefix in ["prv", "srv", "dom", "tag", "tas"] {
            let id = format_id(prefix, 42);
            assert!(is_valid_shape(&id));
            let (parsed_prefix, flake) = parse_id(&id).unwrap();
            assert_eq!(parsed_prefix, prefix);
            assert_eq!(flake, 42);
        }
    }
}
