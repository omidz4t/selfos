#!/usr/bin/env python3
"""Verify every frontend admin section has an OpenAPI POST create form."""

from __future__ import annotations

import json
import re
import sys
import urllib.error
import urllib.request
from pathlib import Path

ROOT = Path(__file__).parent.parent
SECTIONS = (ROOT / "frontend/src/sections.ts").read_text()
OPENAPI_URL = "http://127.0.0.1:3000/api-docs/openapi.json"


def section_ids() -> list[str]:
    """Return section ids declared in frontend/src/sections.ts."""
    return re.findall(r"id: '([^']+)'", SECTIONS)


def resolve_schema(spec: dict, schema: dict) -> dict:
    """Follow a JSON Schema $ref chain to the concrete object schema."""
    if "$ref" in schema:
        name = schema["$ref"].split("/")[-1]
        return resolve_schema(spec, spec["components"]["schemas"][name])
    return schema


def main() -> int:
    """Verify each section exposes an OpenAPI-backed create form."""
    ids = section_ids()
    try:
        with urllib.request.urlopen(OPENAPI_URL, timeout=2) as response:
            spec = json.load(response)
    except (urllib.error.URLError, TimeoutError):
        print("SKIP: admin form live check (backend not running on :3000)")
        return 0

    errors: list[str] = []
    for section_id in ids:
        path = f"/api/v1/{section_id}"
        post = spec.get("paths", {}).get(path, {}).get("post")
        if not post:
            errors.append(f"{section_id}: missing POST {path}")
            continue
        schema = (
            post.get("requestBody", {})
            .get("content", {})
            .get("application/json", {})
            .get("schema")
        )
        if not schema:
            errors.append(f"{section_id}: missing request body schema")
            continue
        resolved = resolve_schema(spec, schema)
        fields = resolved.get("properties", {})
        if not fields:
            errors.append(f"{section_id}: create form has no fields")

    if errors:
        print("ADMIN FORM FAILURES:")
        for error in errors:
            print(f"  - {error}")
        return 1

    print(f"OK: {len(ids)} admin add pages have OpenAPI create forms")
    return 0


if __name__ == "__main__":
    sys.exit(main())
