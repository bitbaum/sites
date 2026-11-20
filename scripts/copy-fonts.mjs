// Copy the webfont files from @bitbaum/design-tokens into public/_sites/fonts
// (served as static files) and its faces.json into src/generated/, before
// `next build`. A runtime lookup inside node_modules does not survive a
// standalone build, where pnpm's layout keeps packages under .pnpm only.
import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const src = join(dirname(require.resolve('@bitbaum/design-tokens/package.json')), 'fonts');
const pub = join(process.cwd(), 'public', '_sites', 'fonts');
rmSync(pub, { recursive: true, force: true });
mkdirSync(pub, { recursive: true });
cpSync(src, pub, {
  recursive: true,
  filter: (p) => !p.includes('/hinted') && (!/\.[a-z0-9]+$/i.test(p) || p.endsWith('.woff2')),
});
mkdirSync(join(process.cwd(), 'src', 'generated'), { recursive: true });
cpSync(join(src, 'faces.json'), join(process.cwd(), 'src', 'generated', 'faces.json'));
console.log(`fonts copied from ${src}`);
