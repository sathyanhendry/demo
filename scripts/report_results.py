#!/usr/bin/env python3
"""Parse JUnit XML test results and upload them to `/api/v1/ingest/test-results`."""

from __future__ import annotations

import argparse
import json
import os
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path
from typing import Any


def parse_junit_xml(xml_text: str) -> list[dict[str, Any]]:
    """Parse JUnit XML `<testcase>` elements into platform test-result payloads."""
    root = ET.fromstring(xml_text)
    results: list[dict[str, Any]] = []
    for case in root.iter("testcase"):
        name = case.attrib.get("name", "").strip()
        if not name:
            continue
        classname = case.attrib.get("classname", "").strip()
        upper_name = name.upper()
        lower_name = name.lower()
        has_key = (
            "TC-" in upper_name
            or "tc" in lower_name
            or "SPEC-" in upper_name
            or "spec" in lower_name
        )
        display_name = name if has_key else (
            f"{classname} {name}".strip() if classname else name
        )

        duration_ms: int | None = None
        if "time" in case.attrib:
            try:
                duration_ms = int(float(case.attrib["time"]) * 1000)
            except ValueError:
                duration_ms = None

        failure = case.find("failure")
        error = case.find("error")
        skipped = case.find("skipped")
        if failure is not None:
            status = "failed"
            message = failure.attrib.get("message") or (failure.text or "").strip() or None
        elif error is not None:
            status = "failed"
            message = error.attrib.get("message") or (error.text or "").strip() or None
        elif skipped is not None:
            status = "skipped"
            message = skipped.attrib.get("message") or (skipped.text or "").strip() or None
        else:
            status = "passed"
            message = None

        results.append(
            {
                "name": display_name,
                "status": status,
                "duration_ms": duration_ms,
                "message": message,
            }
        )
    return results


def post_results(
    *,
    platform_url: str,
    token: str,
    commit_sha: str,
    results: list[dict[str, Any]],
    run_url: str | None = None,
    environment: str | None = None,
    run_id: str | None = None,
    external_run_id: str | None = None,
) -> dict[str, Any]:
    """POST parsed test results to the platform ingest API."""
    endpoint = f"{platform_url.rstrip('/')}/api/v1/ingest/test-results"
    payload: dict[str, Any] = {
        "commit_sha": commit_sha,
        "run_url": run_url,
        "environment": environment or None,
        "run_id": run_id or None,
        "external_run_id": external_run_id or None,
        "results": results,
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
    default_run_url = os.environ.get("RUN_URL")
    if not default_run_url and os.environ.get("GITHUB_RUN_ID") and os.environ.get("GITHUB_REPOSITORY"):
        server = os.environ.get("GITHUB_SERVER_URL", "https://github.com").rstrip("/")
        default_run_url = f"{server}/{os.environ['GITHUB_REPOSITORY']}/actions/runs/{os.environ['GITHUB_RUN_ID']}"

    parser = argparse.ArgumentParser(description="Upload JUnit XML results to AI SDLC Platform.")
    parser.add_argument("--junit", default="junit.xml")
    parser.add_argument("--url", default=os.environ.get("PLATFORM_URL", "http://localhost:8000"))
    parser.add_argument("--token", default=os.environ.get("PLATFORM_TOKEN", ""))
    parser.add_argument("--commit", default=os.environ.get("GITHUB_SHA", ""))
    parser.add_argument("--run-url", default=default_run_url)
    parser.add_argument("--environment", default=os.environ.get("SDLC_ENVIRONMENT"))
    parser.add_argument("--run-id", default=os.environ.get("RUN_ID"))
    parser.add_argument("--external-run-id", default=os.environ.get("GITHUB_RUN_ID"))
    args = parser.parse_args()

    if not args.token or not args.commit:
        raise SystemExit("PLATFORM_TOKEN/--token and GITHUB_SHA/--commit are required.")

    xml_text = Path(args.junit).read_text(encoding="utf-8")
    results = parse_junit_xml(xml_text)
    if not results:
        raise SystemExit(f"No <testcase> entries found in {args.junit}.")

    response = post_results(
        platform_url=args.url,
        token=args.token,
        commit_sha=args.commit,
        results=results,
        run_url=args.run_url,
        environment=args.environment,
        run_id=args.run_id,
        external_run_id=args.external_run_id,
    )
    print(json.dumps(response, indent=2))


if __name__ == "__main__":
    main()
