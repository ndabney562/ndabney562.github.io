"""SEO, structured-data, Cloudflare Web Analytics, and IndexNow checks for ndabney562.github.io."""
from __future__ import annotations

import json
import re
import sys
import unittest
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))
import generate_llms_txt  # noqa: E402
import submit_indexnow  # noqa: E402

SITE = "https://ndabney562.github.io"
BEACON_TOKEN = "cc0e6df794744fc39da6452daf4b5b0b"
LEGAL_SLUGS = {"duecheck-privacy", "hivemind-studio", "hivemind-studio-legal"}
NO_JSONLD_ALLOWED = LEGAL_SLUGS | {"hivegrind-site"}


class TestSeoAndAnalytics(unittest.TestCase):
    @classmethod
    def setUpClass(cls) -> None:
        cls.pages = sorted(REPO_ROOT.glob("*/index.html")) + [REPO_ROOT / "index.html"]
        cls.sitemap_urls = set(submit_indexnow.load_sitemap_urls(REPO_ROOT / "sitemap.xml"))

    def test_sitemap_matches_all_pages(self) -> None:
        expected = set()
        for page in self.pages:
            rel = page.relative_to(REPO_ROOT).as_posix()
            slug = "" if rel == "index.html" else rel.split("/")[0]
            expected.add(f"{SITE}/{slug}/" if slug else f"{SITE}/")
        self.assertEqual(expected, self.sitemap_urls)

    def test_every_page_has_core_seo_tags(self) -> None:
        for page in self.pages:
            rel = page.relative_to(REPO_ROOT).as_posix()
            slug = "" if rel == "index.html" else rel.split("/")[0]
            expected_url = f"{SITE}/{slug}/" if slug else f"{SITE}/"
            text = page.read_text(encoding="utf-8")

            with self.subTest(page=rel):
                self.assertRegex(text, r"<title>[^<]{5,}</title>")
                self.assertRegex(text, r'name=["\']viewport["\']')
                self.assertRegex(text, r'name=["\']description["\']')
                self.assertRegex(text, rf'rel=["\']canonical["\'][^>]*href=["\']{re.escape(expected_url)}["\']|href=["\']{re.escape(expected_url)}["\'][^>]*rel=["\']canonical["\']')
                self.assertIn('property="og:title"', text)
                self.assertIn('property="og:description"', text)
                self.assertIn(f'property="og:url" content="{expected_url}"', text)

    def test_jsonld_present_and_valid_json(self) -> None:
        for page in self.pages:
            rel = page.relative_to(REPO_ROOT).as_posix()
            slug = "" if rel == "index.html" else rel.split("/")[0]
            if slug in NO_JSONLD_ALLOWED:
                continue
            text = page.read_text(encoding="utf-8")
            blocks = re.findall(
                r'<script\s+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
                text,
                re.S | re.I,
            )
            with self.subTest(page=rel):
                self.assertGreaterEqual(len(blocks), 1, f"Missing JSON-LD in {rel}")
                for block in blocks:
                    parsed = json.loads(block)
                    nodes = parsed if isinstance(parsed, list) else [parsed]
                    for node in nodes:
                        self.assertIn("@context", node)
                        if "@graph" in node:
                            self.assertIsInstance(node["@graph"], list)
                            self.assertGreaterEqual(len(node["@graph"]), 1)
                            for item in node["@graph"]:
                                self.assertIn("@type", item)
                        else:
                            self.assertIn("@type", node)

    def test_cloudflare_web_analytics_coverage(self) -> None:
        for page in self.pages:
            rel = page.relative_to(REPO_ROOT).as_posix()
            slug = "" if rel == "index.html" else rel.split("/")[0]
            text = page.read_text(encoding="utf-8")
            with self.subTest(page=rel):
                if slug in LEGAL_SLUGS:
                    self.assertNotIn("static.cloudflareinsights.com/beacon.min.js", text)
                else:
                    self.assertIn("static.cloudflareinsights.com/beacon.min.js", text)
                    self.assertIn(BEACON_TOKEN, text)

    def test_indexnow_key_and_payload(self) -> None:
        key = submit_indexnow.find_key(REPO_ROOT)
        self.assertRegex(key, r"^[0-9a-f]{32}$")
        payload = submit_indexnow.build_payload(sorted(self.sitemap_urls), key)
        self.assertEqual(payload["host"], "ndabney562.github.io")
        self.assertEqual(payload["keyLocation"], f"{SITE}/{key}.txt")
        self.assertEqual(len(payload["urlList"]), len(self.pages))

    def test_privacy_pages_disclose_web_analytics_when_beacon_present(self) -> None:
        for privacy_page in sorted(REPO_ROOT.glob("*/privacy.html")):
            index_page = privacy_page.parent / "index.html"
            if not index_page.exists():
                continue
            index_text = index_page.read_text(encoding="utf-8")
            if "static.cloudflareinsights.com/beacon.min.js" not in index_text:
                continue
            privacy_text = privacy_page.read_text(encoding="utf-8")
            if 'http-equiv="refresh"' in privacy_text.lower():
                continue
            rel = privacy_page.relative_to(REPO_ROOT).as_posix()
            plain_text = re.sub(r"<[^>]+>", "", privacy_text)
            with self.subTest(privacy_page=rel):
                self.assertIn(
                    "Cloudflare Web Analytics",
                    plain_text,
                    f"{rel} must disclose Cloudflare Web Analytics used on sibling index.html",
                )
                # Catch any blanket (non-iOS-scoped) "We do not collect ... usage analytics" denial
                # even if a Cloudflare disclosure was appended elsewhere on the page.
                self.assertNotRegex(
                    plain_text,
                    re.compile(
                        r"Applies to [^\n]+Web Calculator.*?\bWe do not collect[^.]+usage analytics",
                        re.S | re.I,
                    ),
                    f"{rel} must scope zero-analytics claims to the iOS app, not a blanket 'We do not collect ... usage analytics'",
                )

    def test_portfolio_index_catalog_links_and_counts(self) -> None:
        text = (REPO_ROOT / "index.html").read_text(encoding="utf-8")
        project_names = re.findall(r'^\s+name:\s*"([^"]+)"', text, re.M)
        self.assertGreaterEqual(len(project_names), 13)

        count_match = re.search(r'id="project-count">(\d+)<', text)
        self.assertIsNotNone(count_match)
        self.assertEqual(int(count_match.group(1)), len(project_names))

        all_match = re.search(r'data-filter="all">All \((\d+)\)<', text)
        self.assertIsNotNone(all_match)
        self.assertEqual(int(all_match.group(1)), len(project_names))

        for required_url in (
            "https://ndabney562.github.io/hivemind-app/",
            "https://github.com/ndabney562/hivemind-app",
            "https://ndabney562.github.io/great-math-texts/",
            "https://ndabney562.github.io/inside-macos/",
            "https://agent-builder.drapery-21-land.workers.dev",
            "https://github.com/ndabney562/local-trainer",
        ):
            self.assertIn(required_url, text)

        self.assertIn("Auto AI Gen Repo (Archived)", text)
        self.assertIn("View Auto AI Gen Repo (Archived) ↗", text)

    def test_index_static_html_deorphans_all_calculators_and_has_itemlist(self) -> None:
        text = (REPO_ROOT / "index.html").read_text(encoding="utf-8")
        section_match = re.search(
            r'<section\s+id=["\']calculators["\'][^>]*>(.*?)</section>',
            text,
            re.S | re.I,
        )
        self.assertIsNotNone(section_match, "index.html must contain static <section id='calculators'>")
        section_html = section_match.group(1)
        static_hrefs = set(re.findall(r'<a\s+[^>]*href=["\'](https://ndabney562\.github\.io/[^"\']+)["\']', section_html))

        expected_tool_urls = {
            url
            for url in self.sitemap_urls
            if url != f"{SITE}/" and not any(url.endswith(f"/{slug}/") for slug in NO_JSONLD_ALLOWED)
        }
        missing_static = expected_tool_urls - static_hrefs
        self.assertEqual(missing_static, set(), f"Orphaned tool URLs missing static <a href> in #calculators: {sorted(missing_static)}")

        blocks = re.findall(
            r'<script\s+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>',
            text,
            re.S | re.I,
        )
        itemlists = [json.loads(b) for b in blocks if json.loads(b).get("@type") == "ItemList"]
        self.assertEqual(len(itemlists), 1, "index.html must include exactly one JSON-LD ItemList")
        itemlist = itemlists[0]
        listed_urls = {el["url"] for el in itemlist.get("itemListElement", [])}
        self.assertEqual(listed_urls, expected_tool_urls, "JSON-LD ItemList must match all live calculator/tool URLs")
        self.assertEqual(itemlist.get("numberOfItems"), len(expected_tool_urls))

    def test_duecheck_smart_app_banner(self) -> None:
        text = (REPO_ROOT / "duecheck-inspection-checker" / "index.html").read_text(encoding="utf-8")
        self.assertIn('<meta name="apple-itunes-app" content="app-id=6841108187">', text)

    def test_llms_txt_generated_and_covers_all_sitemap_urls(self) -> None:
        llms_path = REPO_ROOT / "llms.txt"
        self.assertTrue(llms_path.exists(), "llms.txt must exist at repo root")
        actual = llms_path.read_text(encoding="utf-8")
        expected = generate_llms_txt.render_llms_txt(REPO_ROOT)
        self.assertEqual(actual, expected, "llms.txt is out of date; run scripts/generate_llms_txt.py")

        self.assertTrue(actual.startswith("# "))
        self.assertIn("\n> ", actual)

        link_re = re.compile(r"^- \[(.+)\]\((https://ndabney562\.github\.io/[^)]*)\): (.+)$", re.M)
        links = link_re.findall(actual)
        linked_urls = {url for _, url, _ in links}
        self.assertEqual(linked_urls, self.sitemap_urls)

        tool_urls = [
            url for url in linked_urls
            if url != f"{SITE}/" and not any(url.endswith(f"/{slug}/") for slug in NO_JSONLD_ALLOWED)
        ]
        self.assertGreaterEqual(len(tool_urls), 25, "llms.txt must cover all 25+ live calculators/tools")
        for title, url, desc in links:
            with self.subTest(url=url):
                self.assertGreaterEqual(len(title.strip()), 5)
                self.assertGreaterEqual(len(desc.strip()), 15)

        # Regression: quoted '>' inside meta description and brackets in title
        parsed_title, parsed_desc = generate_llms_txt.extract_page_meta_from_html(
            '<head><title>Quarterly Tax Calculator [2027]</title>'
            '<meta name="description" content="Check whether your score is > 70 before filing."></head>'
        )
        self.assertEqual(parsed_title, "Quarterly Tax Calculator [2027]")
        self.assertEqual(parsed_desc, "Check whether your score is > 70 before filing.")
        self.assertEqual(
            link_re.findall(f"- [{parsed_title}]({SITE}/example/): {parsed_desc}"),
            [(parsed_title, f"{SITE}/example/", parsed_desc)],
        )


if __name__ == "__main__":
    unittest.main()
