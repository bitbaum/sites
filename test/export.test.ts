/**
 * The export refuses anything it could not render identically, and never
 * writes over an existing directory. (The full round trip — export camille,
 * build it, compare-renders against the engine — is run by hand and in the
 * export PR; it needs a browser and a build.)
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { checkBundle, exportSite, type Bundle } from '../scripts/export-site';
import { differences } from '../scripts/compare-renders.mjs';

const SPEC = {
  chrome: { name: 'Muster', tagline: 'Brot', footerNote: 'Test.' },
  pages: [{ path: '', title: 'Start', sections: [{ kind: 'prose', paragraphs: ['Hallo.'] }] }],
};
const bundle = (over: Partial<Bundle> = {}): Bundle => ({
  slug: 'muster',
  noindex: true,
  publishedN: 1,
  versions: [{ n: 1, spec: SPEC, theme: null, settings: {}, createdAt: '2026-11-20T12:00:00Z' }],
  ...over,
});

test('a well-formed bundle passes', () => {
  assert.deepEqual(checkBundle(bundle()), []);
});

test('a bundle the engine could not render is refused, field by field', () => {
  assert.ok(checkBundle(bundle({ slug: 'Not A Slug' })).includes('slug'));
  assert.ok(checkBundle(bundle({ versions: [] })).includes('no versions'));
  assert.ok(checkBundle(bundle({ publishedN: 7 })).includes('no version 7'));
  const bad = bundle({
    versions: [
      {
        n: 1,
        spec: { pages: [] },
        theme: { palette: {} },
        settings: { lang: 'x y' },
        createdAt: '',
      },
    ],
  });
  assert.deepEqual(checkBundle(bad), [
    'version 1: spec',
    'version 1: theme',
    'version 1: settings',
  ]);
});

test('export never writes over an existing directory', () => {
  const dir = mkdtempSync(join(tmpdir(), 'sites-export-'));
  assert.throws(() => exportSite(bundle(), dir), /exists/);
});

test('compare-renders counts what a visitor would notice, not noise', () => {
  const a = {
    status: 200,
    overflowX: false,
    errors: 0,
    brokenImages: 0,
    headings: 5,
    links: 9,
    text: 1000,
    height: 3000,
  };
  assert.deepEqual(differences(a, { ...a, text: 1015, height: 3003 }), []);
  assert.deepEqual(differences(a, { ...a, status: 404 }), ['status 200→404']);
  assert.deepEqual(differences(a, { ...a, overflowX: true }), ['overflowX false→true']);
  assert.deepEqual(differences(a, { ...a, text: 900 }), ['text 1000→900']);
  assert.deepEqual(differences(a, { ...a, height: 3100 }), ['height 3000→3100']);
});
