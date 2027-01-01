import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';

const root = path.resolve(import.meta.dirname, '..');

const PAGES = [
  { file: 'courtgrid-pickleball/index.html', source: 'courtgrid', minLinks: 9 },
  { file: 'courtgrid-bracket/index.html', source: 'courtbracket', minLinks: 8 },
  { file: 'courtgrid-dupr-tracker/index.html', source: 'courtgrid-dupr', minLinks: 3 },
];

test('all 3 live CourtGrid pages tag every Dink & Paw Etsy CTA with Share & Save host and UTMs', () => {
  for (const { file, source, minLinks } of PAGES) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    const hrefs = [...html.matchAll(/href="(https:\/\/dinkpawco\.etsy\.com[^"]*)"/g)].map(m => m[1]);
    assert.ok(hrefs.length >= minLinks, `${file}: expected >=${minLinks} Etsy links, got ${hrefs.length}`);
    for (const url of hrefs) {
      assert.match(url, new RegExp(`utm_source=${source}`), `${file}: missing utm_source=${source} in ${url}`);
      assert.match(url, /utm_medium=webtool/, `${file}: missing utm_medium=webtool in ${url}`);
      assert.match(url, /utm_campaign=[a-z0-9-]+/, `${file}: missing utm_campaign in ${url}`);
      assert.match(url, /utm_content=[a-z0-9-]+/, `${file}: missing utm_content in ${url}`);
    }
    assert.match(html, /dinkpawco\.etsy\.com\/listing\/4610119292/, `${file}: missing bestselling Golden Retriever tee link`);
  }
});
