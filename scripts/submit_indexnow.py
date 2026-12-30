#!/usr/bin/env python3
"""Submit all sitemap.xml URLs for ndabney562.github.io to IndexNow.

Uses the public 32-hex verification key file (<key>.txt) hosted at the repo root.
Run after merging changes to GitHub Pages so Bing, DuckDuckGo, and AI crawlers
re-index updated calculator and guide pages immediately.

Usage:
  python3 -I scripts/submit_indexnow.py --dry-run
  python3 -I scripts/submit_indexnow.py
"""
from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

HOST = "ndabney562.github.io"
ENDPOINT = "https://api.indexnow.org/indexnow"
REPO_ROOT = Path(__file__).resolve().parent.parent


def find_key(repo_root: Path = REPO_ROOT) -> str:
    matches = sorted(
        p for p in repo_root.glob("*.txt")
        if re.fullmatch(r"[0-9a-f]{32}\.txt", p.name)
    )
    if len(matches) != 1:
        raise RuntimeError(
            f"Expected exactly 1 32-hex IndexNow key file in {repo_root}, found {len(matches)}"
        )
    key = matches[0].stem
    content = matches[0].read_text(encoding="utf-8").strip()
    if content != key:
        raise RuntimeError(f"IndexNow key file {matches[0].name} content does not match filename")
    return key


def load_sitemap_urls(sitemap_path: Path = REPO_ROOT / "sitemap.xml") -> list[str]:
    tree = ET.parse(sitemap_path)
    root = tree.getroot()
    urls: list[str] = []
    for elem in root.iter():
        if elem.tag.endswith("loc") and elem.text:
            url = elem.text.strip()
            if url:
                urls.append(url)
    if not urls:
        raise RuntimeError(f"No <loc> URLs found in {sitemap_path}")
    return urls


def build_payload(urls: list[str], key: str, host: str = HOST) -> dict[str, object]:
    return {
        "host": host,
        "key": key,
        "keyLocation": f"https://{host}/{key}.txt",
        "urlList": urls,
    }


def verify_live_key(key: str, host: str = HOST, timeout: int = 15) -> bool:
    url = f"https://{host}/{key}.txt"
    req = urllib.request.Request(url, headers={"User-Agent": "ndabney562-indexnow/1.0"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status == 200 and resp.read().decode("utf-8", "replace").strip() == key
    except urllib.error.URLError:
        return False


def submit(payload: dict[str, object], endpoint: str = ENDPOINT, timeout: int = 20) -> tuple[int, str]:
    data = json.dumps(payload).encode("utf-8")
    req = urllib.request.Request(
        endpoint,
        data=data,
        method="POST",
        headers={
            "Content-Type": "application/json; charset=utf-8",
            "User-Agent": "ndabney562-indexnow/1.0",
        },
    )
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as err:
        return err.code, err.read().decode("utf-8", "replace")


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Submit sitemap URLs to IndexNow.")
    parser.add_argument("--dry-run", action="store_true", help="Print payload without sending")
    parser.add_argument("--skip-key-check", action="store_true", help="Skip live key URL check")
    parser.add_argument("--url", action="append", help="Submit specific URL(s) instead of full sitemap")
    args = parser.parse_args(argv)

    key = find_key()
    urls = args.url if args.url else load_sitemap_urls()
    payload = build_payload(urls, key)

    if args.dry_run:
        print(json.dumps(payload, indent=2))
        return 0

    if not args.skip_key_check and not verify_live_key(key):
        print(
            f"ERROR: https://{HOST}/{key}.txt is not live yet. Wait for GitHub Pages deploy and retry.",
            file=sys.stderr,
        )
        return 2

    status, body = submit(payload)
    print(f"IndexNow HTTP {status} ({len(urls)} URLs): {body or 'OK'}")
    return 0 if status in (200, 202) else 1


if __name__ == "__main__":
    raise SystemExit(main())
