// Render the same pages from two places and say what differs.
//
//   node scripts/compare-renders.mjs --a <base url> --b <base url> [--pages "",about] \
//        [--widths 390,834,1440] [--map host=127.0.0.1:port ...] [--shots dir]
//
// Used for every switch the sites platform makes (loki ADR-0001):
//   - a site's own repository vs the engine serving its row, before its address moves (D6);
//   - the engine vs a site's export, before the export is handed over (D7);
//   - the running engine vs a new build on a second port, before a deploy swaps (D8).
//
// --map lets a page be fetched by its real host name from a local port
// (Chromium --host-resolver-rules), so the engine sees the Host it will see
// in production without any certificate.
//
// What counts as different: the HTTP status, horizontal scrolling, page
// errors, broken images, number of headings or links, more than 2% of the
// visible text, or more than 4px of page height. Exit 1 when anything does,
// with one line per page and width. Screenshots go to --shots for a person.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

export function differences(a, b) {
  const out = [];
  for (const k of ['status', 'overflowX', 'errors', 'brokenImages', 'headings', 'links']) {
    if (a[k] !== b[k]) out.push(`${k} ${a[k]}→${b[k]}`);
  }
  if (a.text && Math.abs(b.text - a.text) / a.text > 0.02) out.push(`text ${a.text}→${b.text}`);
  if (Math.abs(b.height - a.height) > 4) out.push(`height ${a.height}→${b.height}`);
  return out;
}

async function measure(browser, base, path, width, shot) {
  const ctx = await browser.newContext({ viewport: { width, height: 900 } });
  const page = await ctx.newPage();
  let errors = 0;
  page.on('pageerror', () => errors++);
  const res = await page.goto(`${base.replace(/\/$/, '')}/${path}`, { waitUntil: 'networkidle' });
  await page.evaluate(() => document.fonts.ready);
  const m = await page.evaluate(() => ({
    overflowX: document.documentElement.scrollWidth > window.innerWidth + 1,
    height: document.documentElement.scrollHeight,
    text: document.body.innerText.replace(/\s+/g, ' ').trim().length,
    headings: document.querySelectorAll('h1,h2,h3').length,
    links: document.querySelectorAll('a[href]').length,
    brokenImages: [...document.images].filter((i) => i.complete && i.naturalWidth === 0).length,
  }));
  if (shot) await page.screenshot({ path: shot, fullPage: true });
  await ctx.close();
  return { status: res?.status() ?? 0, errors, ...m };
}

async function main() {
  const args = process.argv.slice(2);
  const opt = (name, fallback) => {
    const i = args.indexOf(`--${name}`);
    return i >= 0 ? args[i + 1] : fallback;
  };
  const all = (name) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));

  const A = opt('a');
  const B = opt('b');
  if (!A || !B) {
    console.error(
      'usage: compare-renders.mjs --a <url> --b <url> [--pages "",about] [--widths 390,834,1440] [--map host=ip:port] [--shots dir]',
    );
    process.exit(2);
  }
  const pages = (opt('pages', '') ?? '').split(',');
  const widths = (opt('widths', '390,834,1440') ?? '').split(',').map(Number);
  const shots = opt('shots');
  const rules = all('map').map((m) => {
    const [host, target] = m.split('=');
    return `MAP ${host} ${target}`;
  });

  if (shots) mkdirSync(shots, { recursive: true });
  const browser = await chromium.launch({
    args: rules.length ? [`--host-resolver-rules=${rules.join(',')}`] : [],
  });
  const report = [];
  let bad = 0;
  for (const w of widths) {
    for (const p of pages) {
      const name = p || 'home';
      const a = await measure(browser, A, p, w, shots && `${shots}/${w}-${name}-a.png`);
      const b = await measure(browser, B, p, w, shots && `${shots}/${w}-${name}-b.png`);
      const diff = differences(a, b);
      if (diff.length) bad++;
      report.push({ width: w, page: name, a, b, diff });
      console.log(
        `${String(w).padEnd(5)} ${name.padEnd(12)} ${diff.length ? 'DIFF ' + diff.join(', ') : 'same'}`,
      );
    }
  }
  await browser.close();
  if (shots) writeFileSync(`${shots}/report.json`, JSON.stringify(report, null, 2));
  console.log(bad ? `${bad} page/width pair(s) differ` : 'no differences');
  process.exit(bad ? 1 : 0);
}

if (process.argv[1]?.endsWith('compare-renders.mjs')) void main();
