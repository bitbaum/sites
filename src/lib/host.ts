/**
 * What kind of address a request came in on. Pure; read by the page and by
 * Caddy's `ask` route.
 *
 * Only hosts Caddy hands to this process arrive here: names with no explicit
 * Caddy block (every app keeps its own block, which wins), customer domains,
 * and the preview host. Loki refuses to create a site on an app's name, so
 * this process never has to know the app list.
 */

/** The free addresses live under this domain. */
export function baseDomain(): string {
  return (process.env.SITES_BASE_DOMAIN ?? 'orangecat.ch').trim().toLowerCase() || 'orangecat.ch';
}

/** Where unpublished versions are shown: `https://<preview host>/<site id>/…`. */
export function previewHost(): string {
  return (process.env.SITES_PREVIEW_HOST ?? `sites.${baseDomain()}`).trim().toLowerCase();
}

export function normaliseHost(host: string | null | undefined): string {
  let h = (host ?? '').trim().toLowerCase();
  // [::1]:4042 → [::1]; host:4042 → host.
  h = h.startsWith('[') ? h.replace(/\]:\d+$/, ']') : h.replace(/:\d+$/, '');
  return h.replace(/\.$/, '');
}

const LABEL = /^[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?$/;
const DOMAIN = /^(?=.{1,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

export type HostKind =
  /** The deploy's health probe on the box: `curl http://localhost:<port>/`. */
  | { kind: 'local' }
  | { kind: 'preview' }
  /** `<label>.<base>`: a published site's free address. */
  | { kind: 'label'; label: string }
  /** Any other well-formed domain: a customer's own, looked up in site_domains. */
  | { kind: 'domain'; host: string }
  | { kind: 'invalid' };

export function classifyHost(raw: string | null | undefined): HostKind {
  const host = normaliseHost(raw);
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return { kind: 'local' };
  if (host === previewHost()) return { kind: 'preview' };
  const base = baseDomain();
  if (host === base) return { kind: 'invalid' };
  if (host.endsWith(`.${base}`)) {
    const label = host.slice(0, -(base.length + 1));
    return LABEL.test(label) ? { kind: 'label', label } : { kind: 'invalid' };
  }
  return DOMAIN.test(host) ? { kind: 'domain', host } : { kind: 'invalid' };
}

/** A well-formed DNS name (any number of labels), after normalising. */
export function isDomainName(raw: string | null | undefined): boolean {
  return DOMAIN.test(normaliseHost(raw));
}

export function isSiteId(value: string | undefined): value is string {
  return Boolean(value && UUID.test(value));
}

/**
 * An in-site link on the preview host: '/angebot' → '/<id>/angebot', '/' →
 * '/<id>'. Fragments, queries and other origins pass through unchanged.
 */
export function prefixedHref(prefix: string, href: string): string {
  if (!prefix || !href.startsWith('/') || href.startsWith('//')) return href;
  return href === '/' ? prefix : `${prefix}${href}`;
}
