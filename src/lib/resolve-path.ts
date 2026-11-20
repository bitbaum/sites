/** Split a URL path into segments (decoded, empty ones dropped). */
export function splitPath(pathname: string): string[] {
  return pathname
    .split('/')
    .filter(Boolean)
    .map((s) => decodeURIComponent(s));
}

/** Pages are '' (home) or one segment; anything deeper is not a page. */
export function pagePath(segments: string[]): string | null {
  if (segments.length === 0) return '';
  if (segments.length === 1) return segments[0]!;
  return null;
}
