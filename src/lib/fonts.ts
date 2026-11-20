/**
 * Self-hosted faces. A theme names faces from sitekit's closed list; the files
 * ship in @bitbaum/design-tokens (fonts/faces.json). This process serves them
 * itself at /_sites/fonts/…, so a visitor's browser never asks a font CDN.
 *
 * Only files listed in faces.json can be served: the route looks a request up
 * in this manifest, never in the file system by the path it was given.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { SITE_FACES, SITE_MONO_FACES } from '@bitbaum/sitekit';

type FaceFile = { file: string; style: string; weight: string; unicodeRange?: string };
type Face = { family: string; files: FaceFile[] };

let manifest: { dir: string; faces: Record<string, Face> } | null = null;

function load() {
  if (!manifest) {
    const require = createRequire(import.meta.url);
    const pkg = require.resolve('@bitbaum/design-tokens/package.json');
    const dir = join(dirname(pkg), 'fonts');
    const faces = JSON.parse(
      readFileSync(/* turbopackIgnore: true */ join(dir, 'faces.json'), 'utf8'),
    ) as Record<string, Face>;
    manifest = { dir, faces };
  }
  return manifest;
}

/** `@font-face` rules for the webfonts a theme uses (ids from `siteThemeFaces`). */
export function fontFaceCss(faceIds: readonly string[]): string {
  const { faces } = load();
  const rules: string[] = [];
  for (const id of faceIds) {
    if (!(id in SITE_FACES) && !(id in SITE_MONO_FACES)) continue;
    const face = faces[id];
    if (!face) continue;
    for (const f of face.files) {
      rules.push(
        `@font-face{font-family:'${face.family}';font-style:${f.style};font-weight:${f.weight};` +
          `font-display:swap;src:url(/_sites/fonts/${f.file}) format('woff2')` +
          (f.unicodeRange ? `;unicode-range:${f.unicodeRange}` : '') +
          '}',
      );
    }
  }
  return rules.join('');
}

/** The bytes of a listed font file, or null when the path is not in the manifest. */
export function fontFile(path: string): Buffer | null {
  const { dir, faces } = load();
  const listed = Object.values(faces).some((face) => face.files.some((f) => f.file === path));
  // The path is checked against the manifest above; the files are in the
  // build through next.config's outputFileTracingIncludes.
  return listed ? readFileSync(join(/* turbopackIgnore: true */ dir, path)) : null;
}
