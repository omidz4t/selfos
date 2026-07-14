#!/usr/bin/env python3
"""Import or sync an Arvan Cloud account when ARVAN_API_KEY is set."""

from __future__ import annotations

import json
import os
import sys
import time
import urllib.error
import urllib.request
from typing import Any


def _is_backend_not_ready(error: Exception) -> bool:
    if isinstance(error, urllib.error.URLError):
        reason = error.reason
        if isinstance(reason, ConnectionRefusedError):
            return True
        if isinstance(reason, OSError) and getattr(reason, "errno", None) in {61, 111}:
            return True
    if isinstance(error, ConnectionRefusedError):
        return True
    if isinstance(error, OSError) and getattr(error, "errno", None) in {61, 111}:
        return True
    return False


def _env(name: str, default: str = "") -> str:
    return os.environ.get(name, default).strip()


def _request(
    method: str,
    url: str,
    payload: dict[str, Any] | None = None,
) -> dict[str, Any]:
    data = None
    headers = {"Accept": "application/json"}
    if payload is not None:
        data = json.dumps(payload).encode("utf-8")
        headers["Content-Type"] = "application/json"

    request = urllib.request.Request(url, data=data, headers=headers, method=method)
    try:
        with urllib.request.urlopen(request, timeout=120) as response:
            body = response.read().decode("utf-8")
            if not body:
                return {}
            return json.loads(body)
    except urllib.error.HTTPError as error:
        detail = error.read().decode("utf-8", errors="replace")
        raise RuntimeError(f"HTTP {error.code} {method} {url}: {detail}") from error


def _storage_api_key(raw: str) -> str:
    trimmed = raw.strip()
    if not trimmed:
        return ""
    lowered = trimmed.lower()
    if lowered.startswith("apikey "):
        return trimmed.split(" ", 1)[1].strip()
    return trimmed


def _wait_for_job(base_url: str, job_id: str, timeout_s: float = 300.0) -> dict[str, Any]:
    deadline = time.monotonic() + timeout_s
    while time.monotonic() < deadline:
        job = _request("GET", f"{base_url}/api/v1/arvan-wizard-jobs/{job_id}")
        status = str(job.get("status", "")).lower()
        if status in {"completed", "failed"}:
            return job
        time.sleep(1.0)
    raise TimeoutError(f"Arvan wizard job {job_id} did not finish in time")


def main() -> int:
    api_key = _storage_api_key(_env("ARVAN_API_KEY"))
    if not api_key:
        return 0

    backend_url = _env("BACKEND_URL", "http://127.0.0.1:8070").rstrip("/")
    account_email = _env("ARVAN_ACCOUNT_EMAIL", "ops@arvan.local")
    account_name = _env("ARVAN_ACCOUNT_NAME", "Arvan Cloud")

    try:
        accounts = _request("GET", f"{backend_url}/api/v1/arvan-accounts")
    except Exception as error:
        if _is_backend_not_ready(error):
            return 1
        print(f"arvan ensure failed: {error}", file=sys.stderr)
        return 1

    if not isinstance(accounts, list):
        accounts = []

    existing = next(
        (
            account
            for account in accounts
            if str(account.get("account_email", "")).strip().lower()
            == account_email.lower()
        ),
        None,
    )

    if existing and existing.get("id"):
        account_id = str(existing["id"])
        response = _request(
            "POST",
            f"{backend_url}/api/v1/arvan-accounts/{account_id}/sync",
            {},
        )
        job_id = str(response.get("job_id", "")).strip()
        if not job_id:
            print(f"synced existing Arvan account: {account_email}")
            return 0
        job = _wait_for_job(backend_url, job_id)
        if job.get("status") == "failed":
            raise RuntimeError(job.get("message") or "Arvan sync failed")
        print(f"synced existing Arvan account: {account_email} ({account_id})")
        return 0

    preview = _request(
        "POST",
        f"{backend_url}/api/v1/arvan-accounts/wizard/preview",
        {
            "account_name": account_name,
            "account_email": account_email,
            "api_key": api_key,
        },
    )
    preview_id = str(preview.get("preview_id", "")).strip()
    if not preview_id:
        raise RuntimeError("Arvan preview did not return preview_id")

    import_response = _request(
        "POST",
        f"{backend_url}/api/v1/arvan-accounts/wizard/import",
        {"preview_id": preview_id},
    )
    job_id = str(import_response.get("job_id", "")).strip()
    if not job_id:
        raise RuntimeError("Arvan import did not return job_id")

    job = _wait_for_job(backend_url, job_id)
    if job.get("status") == "failed":
        raise RuntimeError(job.get("message") or "Arvan import failed")

    summary = job.get("summary") or {}
    account_id = summary.get("arvan_account_id") or "unknown"
    print(
        "imported Arvan account:",
        account_email,
        f"({account_id})",
        f"servers={summary.get('servers_created', 0)}",
        f"domains={summary.get('domains_created', 0)}",
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())