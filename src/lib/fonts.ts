/**
 * Self-hosted faces. A theme names faces from sitekit's closed list; the files
 * ship in @bitbaum/design-tokens and are copied to public/_sites/fonts by
 * scripts/copy-fonts.mjs before every build, so a visitor's browser never
 * asks a font CDN.
 */
import { SITE_FACES, SITE_MONO_FACES } from '@bitbaum/sitekit';
import faces from '@/generated/faces.json';

type FaceFile = { file: string; style: string; weight: string; unicodeRange?: string };
type Face = { family: string; files: FaceFile[] };
const FACES = faces as unknown as Record<string, Face>;

/** `@font-face` rules for the webfonts a theme uses (ids from `siteThemeFaces`). */
export function fontFaceCss(faceIds: readonly string[]): string {
  const rules: string[] = [];
  for (const id of faceIds) {
    if (!(id in SITE_FACES) && !(id in SITE_MONO_FACES)) continue;
    const face = FACES[id];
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
