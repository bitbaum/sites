import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { siteSettingsSchema, siteSpecSchema, siteThemeSchema } from '@bitbaum/sitekit';

test('the current site parses against the pinned sitekit', () => {
  const s = JSON.parse(readFileSync('site/current.json', 'utf8'));
  assert.ok(siteSpecSchema.safeParse(s.spec).success, 'spec');
  if (s.theme != null) assert.ok(siteThemeSchema.safeParse(s.theme).success, 'theme');
  assert.ok(siteSettingsSchema.safeParse(s.settings ?? {}).success, 'settings');
});

test('every kept version is still readable', () => {
  for (const f of readdirSync('site/versions')) {
    const v = JSON.parse(readFileSync(`site/versions/${f}`, 'utf8'));
    assert.ok(v.spec && Array.isArray(v.spec.pages), f);
  }
});
