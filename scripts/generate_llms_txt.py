#!/usr/bin/env python3
"""Generate /llms.txt for ndabney562.github.io from sitemap.xml and page metadata.

Reads every <loc> URL from sitemap.xml, extracts the <title> and
<meta name="description"> from each local index.html using html.parser,
groups pages by category, and writes a deterministic llms.txt file at the
repository root.

Usage:
  python3 -I scripts/generate_llms_txt.py
  python3 -I scripts/generate_llms_txt.py --check
"""
from __future__ import annotations

import argparse
import html
import re
import sys
import xml.etree.ElementTree as ET
from html.parser import HTMLParser
from pathlib import Path

SITE = "https://ndabney562.github.io"
REPO_ROOT = Path(__file__).resolve().parent.parent

SECTION_ORDER = [
    "Tax & Statutory Compliance Calculators",
    "Exam Prep Calculators & Practice Quizzes",
    "Shopify & Inventory Calculators (KitLedger)",
    "Pickleball, Club & Shopping Tools",
    "Portfolio, Apps & Legal",
]

TAX_AND_COMPLIANCE_SLUGS = {
    "duecheck-inspection-checker",
    "quarterdue-tax-calculator",
    "carrierdue-ifta-fuel-calculator",
    "dotdue-usdot-calculator",
    "freelancer-1099nec-2027-calculator",
    "owner-operator-2027-calculator",
    "seller-1099k-tax-calculator-2027",
}

EXAM_PREP_PREFIXES = (
    "cfa-",
    "cissp-",
    "cpa-",
    "lsat-",
    "mcat-",
    "nclex-",
    "nextgen-ube-",
    "pmp-",
    "security-plus-",
    "usmle-",
)

LEGAL_AND_APP_SLUGS = {
    "",
    "duecheck-privacy",
    "hivegrind-site",
    "hivemind-studio",
    "hivemind-studio-legal",
}


class _PageMetaParser(HTMLParser):
    """Extract <title> and <meta name="description"> without regex truncation."""

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self._in_title = False
        self._title_parts: list[str] = []
        self.title: str = ""
        self.description: str = ""

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        if tag_l == "title" and not self.title:
            self._in_title = True
        elif tag_l == "meta" and not self.description:
            attr_map = {k.lower(): (v or "") for k, v in attrs}
            if attr_map.get("name", "").strip().lower() == "description":
                self.description = attr_map.get("content", "")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "title" and self._in_title:
            self._in_title = False
            self.title = "".join(self._title_parts)

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self._title_parts.append(data)


def load_sitemap_urls(sitemap_path: Path) -> list[str]:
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


def url_to_slug(url: str, site: str = SITE) -> str:
    prefix = site.rstrip("/") + "/"
    if not url.startswith(prefix):
        raise ValueError(f"URL {url!r} does not start with {prefix!r}")
    return url[len(prefix):].strip("/")


def classify_slug(slug: str) -> str:
    if slug in LEGAL_AND_APP_SLUGS:
        return "Portfolio, Apps & Legal"
    if slug in TAX_AND_COMPLIANCE_SLUGS:
        return "Tax & Statutory Compliance Calculators"
    if slug.startswith(EXAM_PREP_PREFIXES):
        return "Exam Prep Calculators & Practice Quizzes"
    if slug.startswith("kitledger-"):
        return "Shopify & Inventory Calculators (KitLedger)"
    if slug.startswith(("courtgrid-", "dinkpaw-")) or slug == "cozy-weighted-guide":
        return "Pickleball, Club & Shopping Tools"
    return "Portfolio, Apps & Legal"


def _clean_text(raw: str) -> str:
    return re.sub(r"\s+", " ", html.unescape(raw)).strip()


def extract_page_meta_from_html(text: str, source_label: str = "<html_input>") -> tuple[str, str]:
    parser = _PageMetaParser()
    parser.feed(text)
    parser.close()
    title = _clean_text(parser.title)
    desc = _clean_text(parser.description)
    if not title:
        raise RuntimeError(f"Missing <title> in {source_label}")
    if not desc:
        raise RuntimeError(f"Missing <meta name='description'> in {source_label}")
    return title, desc


def extract_page_meta(html_path: Path) -> tuple[str, str]:
    return extract_page_meta_from_html(html_path.read_text(encoding="utf-8"), str(html_path))


def render_llms_txt(repo_root: Path = REPO_ROOT) -> str:
    urls = load_sitemap_urls(repo_root / "sitemap.xml")
    grouped: dict[str, list[tuple[str, str, str]]] = {section: [] for section in SECTION_ORDER}

    for url in urls:
        slug = url_to_slug(url)
        html_path = (repo_root / "index.html") if not slug else (repo_root / slug / "index.html")
        if not html_path.exists():
            raise FileNotFoundError(f"Sitemap URL {url} maps to missing file {html_path}")
        title, desc = extract_page_meta(html_path)
        section = classify_slug(slug)
        grouped[section].append((title, url, desc))

    lines: list[str] = [
        "# ndabney562.github.io — Free Web Calculators, Exam Prep Tools & Apps",
        "",
        "> Static, client-side calculators, diagnostic quizzes, and utility tools hosted on GitHub Pages. No login required; all calculations run locally in the browser with official regulatory, tax, and exam citations.",
        "",
    ]

    for section in SECTION_ORDER:
        entries = grouped[section]
        if not entries:
            continue
        lines.append(f"## {section}")
        lines.append("")
        for title, url, desc in entries:
            lines.append(f"- [{title}]({url}): {desc}")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Generate /llms.txt from sitemap.xml.")
    parser.add_argument(
        "--output",
        type=Path,
        default=REPO_ROOT / "llms.txt",
        help="Destination path for llms.txt (default: repo root llms.txt)",
    )
    parser.add_argument(
        "--check",
        action="store_true",
        help="Verify that existing llms.txt matches generated output without writing",
    )
    args = parser.parse_args(argv)

    rendered = render_llms_txt(REPO_ROOT)

    if args.check:
        if not args.output.exists():
            print(f"ERROR: {args.output} does not exist. Run scripts/generate_llms_txt.py.", file=sys.stderr)
            return 1
        current = args.output.read_text(encoding="utf-8")
        if current != rendered:
            print(f"ERROR: {args.output} is out of date. Run scripts/generate_llms_txt.py.", file=sys.stderr)
            return 1
        print(f"OK: {args.output.name} is up to date.")
        return 0

    args.output.write_text(rendered, encoding="utf-8")
    print(f"Wrote {args.output} ({len(rendered.splitlines())} lines)")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
