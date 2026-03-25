# ---------------------------------------------------------------------------
# Tiltfile — health-flow-be
# Provides live-reload dev loop with Docker
# ---------------------------------------------------------------------------

# ── Settings ────────────────────────────────────────────────────────────────
update_settings(max_parallel_updates = 3)

# ── Docker Compose ──────────────────────────────────────────────────────────
docker_compose("./docker-compose.yml")

dc_resource("api", labels=["backend"])

# ── Build the app image using the 'development' stage ───────────────────────
docker_build(
    "health-flow-api",        # image name (must match docker-compose image or build context)
    ".",
    dockerfile = "Dockerfile",
    target = "development",   # use the dev stage
    # Sync source changes directly into the container without a full rebuild:
    live_update = [
        # Sync local source folders
        sync(".", "/app"),
        
        # Run package installation if dependency tracker files change
        run("pnpm install", trigger=["package.json", "pnpm-lock.yaml"]),
    ],
    # Ignore files that should not trigger a rebuild:
    ignore = [
        "dist/",
        "node_modules/",
        ".git/",
        "*.md",
        ".env*",
        "Tiltfile",
    ],
)
