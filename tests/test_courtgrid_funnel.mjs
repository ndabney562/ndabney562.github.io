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
    for (const rawHref of hrefs) {
      const decoded = rawHref.replaceAll('&amp;', '&');
      const parsed = new URL(decoded);
      assert.equal(parsed.protocol, 'https:', `${file}: expected https in ${rawHref}`);
      assert.equal(parsed.hostname, 'dinkpawco.etsy.com', `${file}: unexpected host in ${rawHref}`);
      assert.equal(parsed.searchParams.get('utm_source'), source, `${file}: expected utm_source=${source} in ${rawHref}`);
      assert.equal(parsed.searchParams.get('utm_medium'), 'webtool', `${file}: expected utm_medium=webtool in ${rawHref}`);
      assert.match(parsed.searchParams.get('utm_campaign') ?? '', /^[a-z0-9-]+$/, `${file}: invalid utm_campaign in ${rawHref}`);
      assert.match(parsed.searchParams.get('utm_content') ?? '', /^[a-z0-9-]+$/, `${file}: invalid utm_content in ${rawHref}`);
    }
    const hasBestseller = hrefs.some(rawHref => {
      const parsed = new URL(rawHref.replaceAll('&amp;', '&'));
      return parsed.hostname === 'dinkpawco.etsy.com' && parsed.pathname.startsWith('/listing/4610119292');
    });
    assert.ok(hasBestseller, `${file}: missing bestselling Golden Retriever tee link`);
  }
});
