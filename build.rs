fn main() {
    println!("cargo:rerun-if-changed=frontend/dist/client");

    if std::env::var("CARGO_FEATURE_EMBED_FRONTEND").is_ok()
        && !std::path::Path::new("frontend/dist/client/index.html").exists()
    {
        panic!(
            "frontend/dist/client/index.html not found; run `cd frontend && bun run build` before installing"
        );
    }
}
