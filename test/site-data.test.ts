/**
 * A row the engine cannot render becomes "no site" (and a log line), never a
 * broken page: Loki validated it, but against the sitekit Loki had then.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { toServedSite } from '../src/lib/site-data';

const SPEC = {
  chrome: { name: 'Muster', tagline: 'Brot', footerNote: 'Test.' },
  pages: [{ path: '', title: 'Start', sections: [{ kind: 'prose', paragraphs: ['Hallo.'] }] }],
};
const row = (over: Record<string, unknown> = {}) => ({
  site_id: 's',
  slug: 'muster',
  noindex: true,
  version_id: 'v',
  n: 1,
  spec: SPEC,
  theme: null,
  settings: {},
  ...over,
});

test('a valid row is served, with settings defaulted', () => {
  const s = toServedSite(row());
  assert.ok(s);
  assert.equal(s.settings.lang, 'de-CH');
  assert.equal(s.theme, null);
});

test('a row whose spec, theme or settings does not parse is not served', () => {
  const quiet = console.error;
  console.error = () => {};
  try {
    assert.equal(toServedSite(row({ spec: { ...SPEC, pages: [] } })), null);
    assert.equal(toServedSite(row({ theme: { palette: {} } })), null);
    assert.equal(toServedSite(row({ settings: { lang: 'German' } })), null);
  } finally {
    console.error = quiet;
  }
});
