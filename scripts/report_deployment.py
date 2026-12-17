#!/usr/bin/env python3
"""Report a CI/CD deployment to `/api/v1/ingest/deployments`."""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
from typing import Any


def post_deployment(
    *,
    platform_url: str,
    token: str,
    environment: str,
    version: str,
    commit_sha: str,
    status: str = "succeeded",
    run_url: str | None = None,
) -> dict[str, Any]:
    """POST a deployment payload to the platform ingest API."""
    endpoint = f"{platform_url.rstrip('/')}/api/v1/ingest/deployments"
    payload = {
        "environment": environment,
        "version": version,
        "commit_sha": commit_sha,
        "status": status,
        "run_url": run_url,
    }
    req = urllib.request.Request(
        endpoint,
        data=json.dumps(payload).encode("utf-8"),
        method="POST",
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=20) as resp:
        return dict(json.loads(resp.read().decode("utf-8")))


def main() -> None:
    parser = argparse.ArgumentParser(description="Report a deployment to AI SDLC Platform.")
    parser.add_argument("--url", default=os.environ.get("PLATFORM_URL", "http://localhost:8000"))
    parser.add_argument("--token", default=os.environ.get("PLATFORM_TOKEN", ""))
    parser.add_argument("--environment", required=True)
    parser.add_argument("--version", required=True)
    parser.add_argument("--commit", default=os.environ.get("GITHUB_SHA", ""))
    parser.add_argument("--status", choices=["succeeded", "failed"], default="succeeded")
    parser.add_argument("--run-url", default=os.environ.get("RUN_URL"))
    args = parser.parse_args()

    if not args.token or not args.commit:
        raise SystemExit("PLATFORM_TOKEN/--token and GITHUB_SHA/--commit are required.")

    response = post_deployment(
        platform_url=args.url,
        token=args.token,
        environment=args.environment,
        version=args.version,
        commit_sha=args.commit,
        status=args.status,
        run_url=args.run_url,
    )
    print(json.dumps(response, indent=2))


if __name__ == "__main__":
    main()
