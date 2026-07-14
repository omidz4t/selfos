use std::net::{IpAddr, ToSocketAddrs};
use std::time::Duration;

use base64::{engine::general_purpose::STANDARD, Engine as _};
use futures_util::StreamExt;
use reqwest::redirect::Policy;
use reqwest::Client;

use crate::error::{AppError, AppResult};

const MAX_HTML_BYTES: usize = 384 * 1024;
const MAX_FAVICON_BYTES: usize = 512 * 1024;
const REQUEST_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_REDIRECTS: usize = 3;

const ALLOWED_IMAGE_TYPES: &[&str] = &[
    "image/png",
    "image/jpeg",
    "image/gif",
    "image/x-icon",
    "image/vnd.microsoft.icon",
    "image/webp",
];

#[derive(Debug, Clone, Default)]
pub struct WebsiteInfo {
    pub favicon: Option<String>,
    pub site_title: Option<String>,
    pub site_description: Option<String>,
    pub website: Option<String>,
}

pub async fn fetch_website_info(seed_url: &str) -> AppResult<WebsiteInfo> {
    let normalized = normalize_http_url(seed_url)?;
    validate_public_target(&normalized).await?;

    let client = Client::builder()
        .timeout(REQUEST_TIMEOUT)
        .redirect(Policy::none())
        .user_agent("SelfOS/1.0 (provider-fetch-info)")
        .build()
        .map_err(|error| AppError::BadRequest(format!("HTTP client error: {error}")))?;

    let (page_url, html) = match fetch_html_document(&client, &normalized).await {
        Ok((final_url, body)) => (final_url, Some(body)),
        Err(error) => {
            tracing::debug!("provider website HTML fetch failed: {error}");
            (normalized.clone(), None)
        }
    };

    let site_title = html.as_deref().and_then(parse_site_title);
    let site_description = html.as_deref().and_then(parse_site_description);
    let website = html
        .as_deref()
        .and_then(|body| parse_canonical_website(body, &page_url))
        .or_else(|| normalize_http_url(&page_url).ok());
    let favicon = fetch_favicon_data_url(&client, &page_url, html.as_deref()).await;

    let info = WebsiteInfo {
        favicon,
        site_title,
        site_description,
        website,
    };

    if info.favicon.is_none()
        && info.site_title.is_none()
        && info.site_description.is_none()
        && info.website.is_none()
    {
        return Err(AppError::BadRequest(
            "No website metadata found for this provider".into(),
        ));
    }

    Ok(info)
}

async fn fetch_favicon_data_url(
    client: &Client,
    page_url: &str,
    html: Option<&str>,
) -> Option<String> {
    let mut candidates = Vec::new();
    if let Some(body) = html {
        candidates.extend(find_image_candidates(body, page_url));
    } else {
        candidates.push(default_favicon_url(page_url));
    }

    for candidate in candidates {
        let resolved = resolve_relative_url(page_url, &candidate).ok()?;
        if validate_public_target(&resolved).await.is_err() {
            continue;
        }

        let (content_type, bytes) = fetch_image_limited(client, &resolved, MAX_FAVICON_BYTES)
            .await
            .ok()?;
        let mime = normalize_image_mime(&content_type, &bytes).ok()?;
        validate_image_bytes(&mime, &bytes).ok()?;
        let encoded = STANDARD.encode(bytes);
        return Some(format!("data:{mime};base64,{encoded}"));
    }

    None
}

fn parse_site_title(html: &str) -> Option<String> {
    clean_text(
        find_meta_content(html, "property", "og:title")
            .or_else(|| find_meta_content(html, "name", "twitter:title"))
            .or_else(|| extract_title_tag(html)),
        200,
    )
}

fn parse_site_description(html: &str) -> Option<String> {
    clean_text(
        find_meta_content(html, "name", "description")
            .or_else(|| find_meta_content(html, "property", "og:description"))
            .or_else(|| find_meta_content(html, "name", "twitter:description")),
        500,
    )
}

fn parse_canonical_website(html: &str, page_url: &str) -> Option<String> {
    let candidate = find_meta_content(html, "property", "og:url")
        .or_else(|| find_first_link_rel_href(html, "canonical"));
    if let Some(url) = candidate {
        return normalize_http_url(&url).ok();
    }
    normalize_http_url(page_url).ok()
}

fn extract_title_tag(html: &str) -> Option<String> {
    let lower = html.to_ascii_lowercase();
    let start = lower.find("<title")?;
    let tag_end = lower[start..].find('>')? + start;
    let content_start = tag_end + 1;
    let content_end = lower[content_start..].find("</title>")? + content_start;
    Some(html[content_start..content_end].to_string())
}

fn find_first_link_rel_href(html: &str, rel: &str) -> Option<String> {
    find_all_link_rel_hrefs(html, rel).into_iter().next()
}

fn clean_text(value: Option<String>, max_len: usize) -> Option<String> {
    let text = value?;
    let collapsed = text.split_whitespace().collect::<Vec<_>>().join(" ");
    if collapsed.is_empty() {
        return None;
    }
    if collapsed.len() <= max_len {
        Some(collapsed)
    } else {
        Some(format!("{}…", &collapsed[..max_len.saturating_sub(1)]))
    }
}

fn normalize_http_url(raw: &str) -> AppResult<String> {
    let trimmed = raw.trim();
    if trimmed.is_empty() {
        return Err(AppError::BadRequest("URL is empty".to_string()));
    }

    if trimmed.contains("://")
        && !trimmed.starts_with("http://")
        && !trimmed.starts_with("https://")
    {
        return Err(AppError::BadRequest(
            "Only http and https URLs are allowed".to_string(),
        ));
    }

    let with_scheme = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        format!("https://{trimmed}")
    };

    let parsed = url::Url::parse(&with_scheme)
        .map_err(|_| AppError::BadRequest("Invalid URL".to_string()))?;

    if parsed.scheme() != "http" && parsed.scheme() != "https" {
        return Err(AppError::BadRequest(
            "Only http and https URLs are allowed".to_string(),
        ));
    }

    let host = parsed
        .host_str()
        .ok_or_else(|| AppError::BadRequest("URL must include a host".to_string()))?;

    if is_blocked_hostname(host) {
        return Err(AppError::BadRequest("Hostname is not allowed".to_string()));
    }

    Ok(parsed.to_string())
}

async fn validate_public_target(url: &str) -> AppResult<()> {
    let parsed =
        url::Url::parse(url).map_err(|_| AppError::BadRequest("Invalid URL".to_string()))?;

    let host = parsed
        .host_str()
        .ok_or_else(|| AppError::BadRequest("URL must include a host".to_string()))?;

    if is_blocked_hostname(host) {
        return Err(AppError::BadRequest("Hostname is not allowed".to_string()));
    }

    let port = parsed.port_or_known_default().unwrap_or(443);
    let addrs = (host, port)
        .to_socket_addrs()
        .map_err(|_| AppError::BadRequest("Could not resolve hostname".to_string()))?;

    for addr in addrs {
        if is_blocked_ip(addr.ip()) {
            return Err(AppError::BadRequest(
                "Target resolves to a private or local address".to_string(),
            ));
        }
    }

    Ok(())
}

fn is_blocked_hostname(host: &str) -> bool {
    let lower = host.to_ascii_lowercase();
    if lower == "localhost" || lower.ends_with(".localhost") {
        return true;
    }
    if lower == "0.0.0.0" || lower == "[::]" || lower == "::1" {
        return true;
    }
    if lower.ends_with(".local") || lower.ends_with(".internal") {
        return true;
    }
    lower.contains("metadata.google") || lower.contains("169.254.") || lower == "metadata"
}

fn is_blocked_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => {
            v4.is_private()
                || v4.is_loopback()
                || v4.is_link_local()
                || v4.is_broadcast()
                || v4.is_unspecified()
                || v4.octets()[0] == 0
        }
        IpAddr::V6(v6) => {
            v6.is_loopback()
                || v6.is_unspecified()
                || (v6.segments()[0] & 0xfe00) == 0xfc00
                || (v6.segments()[0] & 0xffc0) == 0xfe80
        }
    }
}

fn default_favicon_url(page_url: &str) -> String {
    let parsed = url::Url::parse(page_url).expect("validated url");
    let origin = parsed.origin().ascii_serialization();
    format!("{origin}/favicon.ico")
}

fn find_image_candidates(html: &str, page_url: &str) -> Vec<String> {
    let mut candidates = Vec::new();

    for rel in ["icon", "shortcut icon"] {
        for href in find_all_link_rel_hrefs(html, rel) {
            push_unique(&mut candidates, Some(href));
        }
    }

    push_unique(&mut candidates, Some(default_favicon_url(page_url)));

    for rel in ["apple-touch-icon", "apple-touch-icon-precomposed"] {
        for href in find_all_link_rel_hrefs(html, rel) {
            push_unique(&mut candidates, Some(href));
        }
    }

    for (attr, value) in [
        ("property", "og:image"),
        ("property", "og:image:url"),
        ("property", "og:image:secure_url"),
        ("name", "twitter:image"),
        ("name", "twitter:image:src"),
        ("property", "twitter:image"),
        ("property", "twitter:image:src"),
        ("itemprop", "image"),
    ] {
        push_unique(&mut candidates, find_meta_content(html, attr, value));
    }

    candidates
}

fn push_unique(list: &mut Vec<String>, value: Option<String>) {
    let Some(value) = value else {
        return;
    };
    let trimmed = value.trim();
    if trimmed.is_empty() {
        return;
    }
    if list.iter().any(|existing| existing == trimmed) {
        return;
    }
    list.push(trimmed.to_string());
}

fn find_all_link_rel_hrefs(html: &str, rel: &str) -> Vec<String> {
    let rel_lower = rel.to_ascii_lowercase();
    let lower = html.to_ascii_lowercase();
    let mut hrefs = Vec::new();

    for (idx, _) in lower.match_indices("<link") {
        let Some(tag_end) = lower[idx..].find('>').map(|offset| idx + offset) else {
            continue;
        };
        let tag_lower = &lower[idx..tag_end];
        if !tag_has_rel(tag_lower, &rel_lower) {
            continue;
        }
        let tag_orig = &html[idx..tag_end];
        if let Some(href) = extract_href_attr(tag_orig) {
            push_unique(&mut hrefs, Some(href));
        }
    }

    hrefs
}

fn tag_has_rel(tag_lower: &str, rel: &str) -> bool {
    tag_lower.contains(&format!("rel=\"{rel}\"")) || tag_lower.contains(&format!("rel='{rel}'"))
}

fn find_meta_content(html: &str, attr_name: &str, attr_value: &str) -> Option<String> {
    let attr_name_lower = attr_name.to_ascii_lowercase();
    let attr_value_lower = attr_value.to_ascii_lowercase();
    let lower = html.to_ascii_lowercase();

    for (idx, _) in lower.match_indices("<meta") {
        let tag_end = lower[idx..].find('>').map(|offset| idx + offset)?;
        let tag_lower = &lower[idx..tag_end];
        let has_attr = tag_lower.contains(&format!("{attr_name_lower}=\"{attr_value_lower}\""))
            || tag_lower.contains(&format!("{attr_name_lower}='{attr_value_lower}'"));
        if !has_attr {
            continue;
        }
        let tag_orig = &html[idx..tag_end];
        if let Some(content) = extract_content_attr(tag_orig) {
            return Some(content);
        }
    }

    None
}

fn extract_content_attr(tag: &str) -> Option<String> {
    let lower = tag.to_ascii_lowercase();
    let content_idx = lower.find("content=")?;
    let rest = &tag[content_idx + 8..];
    let quote = rest.chars().next()?;
    if quote != '"' && quote != '\'' {
        let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
        return Some(rest[..end].to_string());
    }
    let inner = &rest[1..];
    let end = inner.find(quote)?;
    Some(inner[..end].to_string())
}

fn extract_href_attr(tag: &str) -> Option<String> {
    let lower = tag.to_ascii_lowercase();
    let href_idx = lower.find("href=")?;
    let rest = &tag[href_idx + 5..];
    let quote = rest.chars().next()?;
    if quote != '"' && quote != '\'' {
        let end = rest.find(char::is_whitespace).unwrap_or(rest.len());
        return Some(rest[..end].to_string());
    }
    let inner = &rest[1..];
    let end = inner.find(quote)?;
    Some(inner[..end].to_string())
}

fn resolve_relative_url(base: &str, href: &str) -> AppResult<String> {
    let base_url =
        url::Url::parse(base).map_err(|_| AppError::BadRequest("Invalid base URL".to_string()))?;
    base_url
        .join(href.trim())
        .map(|url| url.to_string())
        .map_err(|_| AppError::BadRequest("Invalid favicon URL".to_string()))
}

async fn fetch_html_document(client: &Client, url: &str) -> AppResult<(String, String)> {
    let RedirectedResponse {
        response,
        final_url,
    } = fetch_response_with_redirects(client, url).await?;
    let bytes = read_html_head_limited(response, MAX_HTML_BYTES).await?;
    let html = String::from_utf8(bytes)
        .map_err(|_| AppError::BadRequest("HTML response is not valid UTF-8".into()))?;
    Ok((final_url, html))
}

async fn fetch_image_limited(
    client: &Client,
    url: &str,
    max_bytes: usize,
) -> AppResult<(String, Vec<u8>)> {
    let RedirectedResponse {
        response,
        final_url: _,
    } = fetch_response_with_redirects(client, url).await?;
    let content_type = response
        .headers()
        .get(reqwest::header::CONTENT_TYPE)
        .and_then(|value| value.to_str().ok())
        .unwrap_or("")
        .split(';')
        .next()
        .unwrap_or("")
        .trim()
        .to_ascii_lowercase();

    let bytes = read_body_limited(response, max_bytes).await?;
    Ok((content_type, bytes))
}

struct RedirectedResponse {
    response: reqwest::Response,
    final_url: String,
}

async fn fetch_response_with_redirects(
    client: &Client,
    start_url: &str,
) -> AppResult<RedirectedResponse> {
    let mut current = start_url.to_string();

    for _ in 0..=MAX_REDIRECTS {
        validate_public_target(&current).await?;
        let response = client
            .get(&current)
            .send()
            .await
            .map_err(|error| AppError::BadRequest(format!("Request failed: {error}")))?;

        if response.status().is_redirection() {
            let location = response
                .headers()
                .get(reqwest::header::LOCATION)
                .and_then(|value| value.to_str().ok())
                .ok_or_else(|| AppError::BadRequest("Redirect missing Location header".into()))?;
            current = resolve_relative_url(&current, location)?;
            continue;
        }

        if !response.status().is_success() {
            return Err(AppError::BadRequest(format!(
                "Request failed with status {}",
                response.status()
            )));
        }

        return Ok(RedirectedResponse {
            response,
            final_url: current,
        });
    }

    Err(AppError::BadRequest("Too many redirects".into()))
}

async fn read_html_head_limited(
    response: reqwest::Response,
    max_bytes: usize,
) -> AppResult<Vec<u8>> {
    let mut collected = Vec::new();
    let mut stream = response.bytes_stream();

    while let Some(chunk) = stream.next().await {
        let chunk = chunk
            .map_err(|error| AppError::BadRequest(format!("Failed to read response: {error}")))?;
        collected.extend_from_slice(&chunk);

        if html_head_complete(&collected) || collected.len() >= max_bytes {
            collected.truncate(max_bytes);
            break;
        }
    }

    if collected.is_empty() {
        return Err(AppError::BadRequest("Empty HTML response".into()));
    }

    Ok(collected)
}

fn html_head_complete(bytes: &[u8]) -> bool {
    bytes
        .windows(7)
        .any(|window| window.eq_ignore_ascii_case(b"</head>"))
}

async fn read_body_limited(response: reqwest::Response, max_bytes: usize) -> AppResult<Vec<u8>> {
    let bytes = response
        .bytes()
        .await
        .map_err(|error| AppError::BadRequest(format!("Failed to read response: {error}")))?;

    if bytes.len() > max_bytes {
        return Err(AppError::BadRequest("Response body is too large".into()));
    }

    Ok(bytes.to_vec())
}

fn normalize_image_mime(content_type: &str, bytes: &[u8]) -> AppResult<String> {
    let mime = if content_type.is_empty() {
        sniff_image_mime(bytes).unwrap_or_else(|| "image/x-icon".to_string())
    } else {
        content_type.to_string()
    };

    if !ALLOWED_IMAGE_TYPES.contains(&mime.as_str()) {
        return Err(AppError::BadRequest(format!(
            "Unsupported image type: {mime}"
        )));
    }

    Ok(mime)
}

fn sniff_image_mime(bytes: &[u8]) -> Option<String> {
    if bytes.starts_with(&[0x89, 0x50, 0x4e, 0x47]) {
        return Some("image/png".into());
    }
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        return Some("image/jpeg".into());
    }
    if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        return Some("image/gif".into());
    }
    if bytes.starts_with(&[0x00, 0x00, 0x01, 0x00]) || bytes.starts_with(b"<svg") {
        return None;
    }
    if bytes.len() >= 4
        && bytes[0] == 0x52
        && bytes[1] == 0x49
        && bytes[2] == 0x46
        && bytes[3] == 0x46
    {
        return Some("image/webp".into());
    }
    None
}

fn validate_image_bytes(mime: &str, bytes: &[u8]) -> AppResult<()> {
    if bytes.is_empty() {
        return Err(AppError::BadRequest("Empty image response".into()));
    }
    match mime {
        "image/png" if bytes.starts_with(&[0x89, 0x50, 0x4e, 0x47]) => Ok(()),
        "image/jpeg" if bytes.starts_with(&[0xff, 0xd8, 0xff]) => Ok(()),
        "image/gif" if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") => Ok(()),
        "image/webp" if bytes.len() >= 12 => Ok(()),
        "image/x-icon" | "image/vnd.microsoft.icon" => Ok(()),
        _ => Err(AppError::BadRequest(
            "Image content failed validation".into(),
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn blocks_private_ipv4() {
        assert!(is_blocked_ip("127.0.0.1".parse().unwrap()));
        assert!(is_blocked_ip("10.0.0.1".parse().unwrap()));
        assert!(is_blocked_ip("192.168.1.1".parse().unwrap()));
        assert!(!is_blocked_ip("8.8.8.8".parse().unwrap()));
    }

    #[test]
    fn blocks_localhost_hostname() {
        assert!(is_blocked_hostname("localhost"));
        assert!(is_blocked_hostname("app.localhost"));
        assert!(is_blocked_hostname("metadata.google.internal"));
        assert!(!is_blocked_hostname("example.com"));
    }

    #[test]
    fn normalizes_bare_hostname() {
        let url = normalize_http_url("example.com").unwrap();
        assert_eq!(url, "https://example.com/");
    }

    #[test]
    fn rejects_non_http_scheme() {
        assert!(normalize_http_url("ftp://example.com").is_err());
    }

    #[test]
    fn extracts_href_from_link_tag() {
        let html = r#"<link rel="icon" type="image/png" href="/icons/favicon.png">"#;
        assert_eq!(
            find_all_link_rel_hrefs(html, "icon"),
            vec!["/icons/favicon.png".to_string()]
        );
    }

    #[test]
    fn html_head_complete_detects_head_close() {
        let bytes = b"<html><head><link rel=\"icon\" href=\"/f.png\"></head>";
        assert!(html_head_complete(bytes));
    }

    #[test]
    fn parses_title_and_description_from_html() {
        let html = r#"
            <title>Example Title</title>
            <meta name="description" content="Example description.">
            <meta property="og:url" content="https://www.example.com/">
        "#;
        assert_eq!(parse_site_title(html).as_deref(), Some("Example Title"));
        assert_eq!(
            parse_site_description(html).as_deref(),
            Some("Example description.")
        );
        assert_eq!(
            parse_canonical_website(html, "https://example.com").as_deref(),
            Some("https://www.example.com/")
        );
    }

    #[tokio::test]
    async fn fetches_digitalocean_website_info() {
        let result = fetch_website_info("https://digitalocean.com").await;
        assert!(
            result.is_ok(),
            "expected DigitalOcean info fetch to succeed: {:?}",
            result.err()
        );
        let info = result.unwrap();
        assert!(info
            .favicon
            .as_deref()
            .is_some_and(|v| v.starts_with("data:image/")));
        assert!(info.site_title.is_some());
        assert!(info.website.is_some());
    }

    #[test]
    fn collects_social_and_favicon_candidates_in_priority_order() {
        let html = r#"
            <meta property="og:image" content="https://cdn.example.com/og.png">
            <meta name="twitter:image" content="https://cdn.example.com/twitter.png">
            <link rel="apple-touch-icon" href="/apple.png">
            <link rel="icon" href="/favicon.png">
        "#;
        assert_eq!(
            find_image_candidates(html, "https://www.example.com/"),
            vec![
                "/favicon.png".to_string(),
                "https://www.example.com/favicon.ico".to_string(),
                "/apple.png".to_string(),
                "https://cdn.example.com/og.png".to_string(),
                "https://cdn.example.com/twitter.png".to_string(),
            ]
        );
    }

    #[test]
    fn extracts_meta_content_case_insensitively() {
        let html = r#"<meta property="OG:IMAGE" content="https://cdn.example.com/logo.jpg">"#;
        assert_eq!(
            find_meta_content(html, "property", "og:image"),
            Some("https://cdn.example.com/logo.jpg".to_string())
        );
    }
}
