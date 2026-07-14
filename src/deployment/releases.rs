use serde::{Deserialize, Serialize};

/// Minimum compressed size for a usable all-in-one server tarball.
/// Desktop-only / screenshot / empty placeholder assets are far smaller.
const MIN_SERVER_TARBALL_BYTES: u64 = 5 * 1024 * 1024; // 5 MiB

#[derive(Debug, Deserialize)]
struct GhReleaseAsset {
    name: String,
    browser_download_url: String,
    #[serde(default)]
    download_count: u64,
    /// Size in bytes (GitHub). Used to reject empty/placeholder assets.
    #[serde(default)]
    size: u64,
}

#[derive(Debug, Deserialize)]
struct GhRelease {
    tag_name: String,
    #[serde(default)]
    name: Option<String>,
    #[serde(default)]
    prerelease: bool,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    published_at: Option<String>,
    #[serde(default)]
    assets: Vec<GhReleaseAsset>,
}

/// A Bedrud GitHub release that ships the all-in-one Linux server tarball.
#[derive(Debug, Clone, Serialize)]
pub struct BedrudReleaseInfo {
    pub tag: String,
    pub name: String,
    pub prerelease: bool,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub published_at: Option<String>,
    pub has_amd64: bool,
    pub has_arm64: bool,
    /// Sum of GitHub download counts for server linux tarballs (amd64 + arm64).
    pub download_count: u64,
}

fn linux_asset_name(arch: &str) -> String {
    // Exact all-in-one server package name from themadorg/bedrud CI.
    // Not desktop (`bedrud-desktop-linux-*.tar.xz`) or web (`bedrud-web.tar.xz`).
    format!("bedrud_linux_{arch}.tar.xz")
}

fn is_usable_server_asset(asset: &GhReleaseAsset) -> bool {
    asset.size >= MIN_SERVER_TARBALL_BYTES
}

fn asset_for_arch<'a>(release: &'a GhRelease, arch: &str) -> Option<&'a GhReleaseAsset> {
    let asset_name = linux_asset_name(arch);
    release.assets.iter().find(|asset| {
        asset.name == asset_name && is_usable_server_asset(asset)
    })
}

fn asset_url_for_arch(release: &GhRelease, arch: &str) -> Option<String> {
    asset_for_arch(release, arch).map(|asset| asset.browser_download_url.clone())
}

fn server_tarball_download_count(release: &GhRelease) -> u64 {
    ["amd64", "arm64"]
        .iter()
        .filter_map(|arch| asset_for_arch(release, arch))
        .map(|asset| asset.download_count)
        .sum()
}

/// True when this release ships the all-in-one Bedrud **server** package.
///
/// Excludes:
/// - drafts
/// - desktop / mobile / web-only releases
/// - tags with zero or tiny placeholder assets (e.g. screenshot-only releases)
/// - incomplete uploads without a real `bedrud_linux_{arch}.tar.xz`
fn release_has_server_tarball(release: &GhRelease) -> bool {
    if release.draft {
        return false;
    }
    // Asset-only / non-product tags (screenshots, issue attachments).
    let tag = release.tag_name.trim();
    if tag.starts_with("assets-") || tag.starts_with("issue-") {
        return false;
    }
    asset_for_arch(release, "amd64").is_some() || asset_for_arch(release, "arm64").is_some()
}

fn to_release_info(release: &GhRelease) -> BedrudReleaseInfo {
    BedrudReleaseInfo {
        tag: release.tag_name.clone(),
        name: release
            .name
            .as_deref()
            .map(str::trim)
            .filter(|value| !value.is_empty())
            .unwrap_or(release.tag_name.as_str())
            .to_string(),
        prerelease: release.prerelease,
        published_at: release.published_at.clone(),
        has_amd64: asset_for_arch(release, "amd64").is_some(),
        has_arm64: asset_for_arch(release, "arm64").is_some(),
        download_count: server_tarball_download_count(release),
    }
}

async fn fetch_bedrud_github_releases() -> Result<Vec<GhRelease>, String> {
    let client = reqwest::Client::builder()
        .user_agent("selfos-deployment")
        .build()
        .map_err(|err| err.to_string())?;

    client
        .get("https://api.github.com/repos/themadorg/bedrud/releases?per_page=50")
        .send()
        .await
        .map_err(|err| format!("GitHub releases request failed: {err}"))?
        .error_for_status()
        .map_err(|err| format!("GitHub releases returned error: {err}"))?
        .json()
        .await
        .map_err(|err| format!("Failed to parse GitHub releases: {err}"))
}

/// List recent Bedrud releases that ship the all-in-one server tarball
/// (`bedrud_linux_amd64.tar.xz` and/or `bedrud_linux_arm64.tar.xz`).
///
/// Desktop-only, web-only, draft, and asset-placeholder releases are omitted.
/// Ordered newest-first (GitHub default).
pub async fn list_bedrud_releases() -> Result<Vec<BedrudReleaseInfo>, String> {
    let releases = fetch_bedrud_github_releases().await?;
    Ok(releases
        .into_iter()
        .filter(release_has_server_tarball)
        .map(|release| to_release_info(&release))
        .collect())
}

/// Find the download URL for `bedrud_linux_{arch}.tar.xz`.
///
/// When `tag` is `Some`, resolve that release tag. When `None`, use the newest
/// release that ships a usable server asset for the requested arch.
///
/// Bedrud's `releases/latest` tag often has no server tarball (desktop/mobile only),
/// so we scan recent releases instead of using `/latest/download/...`.
pub async fn resolve_bedrud_download_url(
    arch: &str,
    tag: Option<&str>,
) -> Result<String, String> {
    let asset_name = linux_asset_name(arch);
    let releases = fetch_bedrud_github_releases().await?;

    if let Some(tag) = tag.map(str::trim).filter(|value| !value.is_empty()) {
        let release = releases
            .iter()
            .find(|release| release.tag_name == tag)
            .ok_or_else(|| {
                format!("No GitHub release found with tag '{tag}'. Check themadorg/bedrud releases.")
            })?;

        return asset_url_for_arch(release, arch).ok_or_else(|| {
            format!(
                "Release '{tag}' does not ship a usable all-in-one server package ({asset_name}). \
                 Pick a release that includes the Linux server tarball."
            )
        });
    }

    for release in releases {
        if !release_has_server_tarball(&release) {
            continue;
        }
        if let Some(url) = asset_url_for_arch(&release, arch) {
            return Ok(url);
        }
    }

    Err(format!(
        "No GitHub release ships a usable {asset_name} all-in-one server package. \
         Check themadorg/bedrud releases."
    ))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn asset(name: &str, size: u64) -> GhReleaseAsset {
        GhReleaseAsset {
            name: name.into(),
            browser_download_url: format!("https://example.com/{name}"),
            download_count: 1,
            size,
        }
    }

    fn release(tag: &str, assets: Vec<GhReleaseAsset>) -> GhRelease {
        GhRelease {
            tag_name: tag.into(),
            name: Some(tag.into()),
            prerelease: true,
            draft: false,
            published_at: Some("2026-07-01T00:00:00Z".into()),
            assets,
        }
    }

    #[test]
    fn excludes_desktop_only_and_empty_releases() {
        let desktop_only = release(
            "v1.0.0-desktop",
            vec![asset(
                "bedrud-desktop-linux-x86_64.tar.xz",
                12 * 1024 * 1024,
            )],
        );
        assert!(!release_has_server_tarball(&desktop_only));

        let empty = release("v0.10.0", vec![]);
        assert!(!release_has_server_tarball(&empty));

        let screenshot = release(
            "assets-issue-39",
            vec![asset("issue-39-chat-header.png", 50_000)],
        );
        assert!(!release_has_server_tarball(&screenshot));

        let tiny_placeholder = release(
            "broken-upload",
            vec![asset("bedrud_linux_amd64.tar.xz", 1024)],
        );
        assert!(!release_has_server_tarball(&tiny_placeholder));
    }

    #[test]
    fn includes_all_in_one_server_tarball() {
        let good = release(
            "nightly-20260711",
            vec![
                asset("bedrud_linux_amd64.tar.xz", 40 * 1024 * 1024),
                asset("bedrud_linux_arm64.tar.xz", 38 * 1024 * 1024),
                asset("bedrud-desktop-linux-x86_64.tar.xz", 12 * 1024 * 1024),
            ],
        );
        assert!(release_has_server_tarball(&good));
        let info = to_release_info(&good);
        assert!(info.has_amd64);
        assert!(info.has_arm64);
    }

    #[tokio::test]
    async fn resolves_bedrud_linux_amd64_asset() {
        let url = resolve_bedrud_download_url("amd64", None)
            .await
            .expect("bedrud linux amd64 asset should exist");
        assert!(url.contains("bedrud_linux_amd64.tar.xz"));
        assert!(url.starts_with("https://github.com/"));
    }

    #[tokio::test]
    async fn lists_bedrud_releases_with_server_tarballs() {
        let releases = list_bedrud_releases()
            .await
            .expect("bedrud releases should list");
        assert!(
            !releases.is_empty(),
            "expected at least one release with a linux tarball"
        );
        let first = &releases[0];
        assert!(!first.tag.is_empty());
        assert!(first.has_amd64 || first.has_arm64);
        // published_at + download_count come from GitHub (count may be 0 for brand-new tags)
        assert!(first.published_at.is_some());
        let _ = first.download_count;
        // No non-server tags should leak through.
        for release in &releases {
            assert!(!release.tag.starts_with("assets-"));
            assert!(!release.tag.starts_with("issue-"));
        }
    }

    #[tokio::test]
    async fn resolves_bedrud_download_url_for_specific_tag() {
        let releases = list_bedrud_releases()
            .await
            .expect("bedrud releases should list");
        let tag = releases
            .iter()
            .find(|release| release.has_amd64)
            .map(|release| release.tag.as_str())
            .expect("expected an amd64 release");

        let url = resolve_bedrud_download_url("amd64", Some(tag))
            .await
            .expect("tagged release should resolve");
        assert!(url.contains("bedrud_linux_amd64.tar.xz"));
        assert!(url.contains(tag) || url.contains("/download/"));
    }
}
