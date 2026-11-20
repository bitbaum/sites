/**
 * Turn an existing sitekit repository into a data site: spec, theme, settings.
 *
 *   pnpm exec tsx scripts/import-repo.ts <repo dir> [--out file.json]
 *
 * ADR-0001 D6 step 1. The repository already holds the site as data
 * (`src/config/site-content.ts`: siteChrome(), sitePages(), optionally DEMO)
 * and its look as token values (`globals.css` @theme, fonts from
 * `src/app/fonts.ts`). This reads both, and nothing else: it writes no
 * database row: Loki stores the result (its createSite validates it again).
 *
 * Text tokens below WCAG AA are not carried over as they are — sitekit's
 * theme schema refuses them. Each one is darkened (or, on a dark page,
 * lightened) to the nearest shade that passes, and every change is printed
 * with both ratios, so the person comparing the two renders knows exactly
 * which colours moved and why.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { siteSpecSchema } from '@bitbaum/sitekit';
import { importTheme, type ThemeChange } from './import-theme';

async function main(): Promise<number> {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith('--'));
  const outIdx = args.indexOf('--out');
  const out = outIdx >= 0 ? args[outIdx + 1] : undefined;
  if (!dir) {
    console.error('usage: import-repo.ts <repo dir> [--out file.json]');
    return 2;
  }
  const root = resolve(dir);

  const content = (await import(pathToFileURL(join(root, 'src/config/site-content.ts')).href)) as {
    siteChrome: () => unknown;
    sitePages: () => unknown;
    DEMO?: { label?: string; disclaimer?: string };
  };
  const spec = siteSpecSchema.safeParse({
    chrome: content.siteChrome(),
    pages: content.sitePages(),
  });
  if (!spec.success) {
    console.error("the repository's content does not parse as a SiteSpec:");
    for (const i of spec.error.issues) console.error(`  ${i.path.join('.')}: ${i.message}`);
    return 1;
  }

  const css = readFileSync(join(root, 'src/app/globals.css'), 'utf8');
  let fontsTs = '';
  try {
    fontsTs = readFileSync(join(root, 'src/app/fonts.ts'), 'utf8');
  } catch {
    /* a site on system fonts has no fonts.ts */
  }
  const theme = importTheme(css, fontsTs);
  if (!theme.ok) {
    console.error(`theme: ${theme.reason}`);
    return 1;
  }

  const layout = (() => {
    try {
      return readFileSync(join(root, 'src/app/layout.tsx'), 'utf8');
    } catch {
      return '';
    }
  })();
  const lang = /<html[^>]*\blang="([^"]+)"/.exec(layout)?.[1];
  const banner = content.DEMO
    ? [content.DEMO.label, content.DEMO.disclaimer].filter(Boolean).join(' — ')
    : undefined;
  const settings = { ...(lang ? { lang } : {}), ...(banner ? { banner } : {}) };

  report(theme.changes);
  const result = { spec: spec.data, theme: theme.theme, settings };
  if (out) {
    writeFileSync(out, JSON.stringify(result, null, 2) + '\n');
    console.log(`wrote ${out}`);
  } else {
    console.log(JSON.stringify(result, null, 2));
  }
  return 0;
}

function report(changes: ThemeChange[]) {
  if (changes.length === 0) {
    console.error('theme: every colour carried over unchanged');
    return;
  }
  console.error('theme: colours changed to reach WCAG AA (4.5:1):');
  for (const c of changes) {
    console.error(
      `  ${c.token}: ${c.from} → ${c.to}  (${c.before.toFixed(2)}:1 → ${c.after.toFixed(2)}:1 against ${c.against})`,
    );
  }
}

void main().then((code) => process.exit(code));
