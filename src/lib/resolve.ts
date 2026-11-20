/**
 * Which site, which version and which page a request is for — decided once
 * per request (React `cache`) and shared by the layout, the metadata and the
 * page.
 */
import { cache } from 'react';
import { headers } from 'next/headers';
import { classifyHost, isSiteId } from './host';
import { pagePath, splitPath } from './resolve-path';
import {
  canonicalDomain,
  previewById,
  publishedByDomain,
  publishedBySlug,
  type ServedSite,
} from './site-data';

export type Resolved =
  | { kind: 'local' }
  | { kind: 'none' }
  /** The free address of a site that has its own domain: 308 there, path kept. */
  | { kind: 'redirect'; to: string }
  | {
      kind: 'site';
      site: ServedSite;
      /** '' for a published address; '/<site id>' on the preview host. */
      prefix: string;
      /** The page path inside the site: '' for home, 'angebot', … */
      path: string;
      preview: boolean;
    };

export const resolveRequest = cache(async (): Promise<Resolved> => {
  const h = await headers();
  const host = classifyHost(h.get('x-forwarded-host') ?? h.get('host'));
  const segments = splitPath(h.get('x-sites-pathname') ?? '/');

  if (host.kind === 'local') return { kind: 'local' };
  if (host.kind === 'invalid') return { kind: 'none' };

  if (host.kind === 'preview') {
    const [id, ...rest] = segments;
    if (!isSiteId(id)) return { kind: 'none' };
    const path = pagePath(rest);
    const site = path === null ? null : await previewById(id);
    return site
      ? { kind: 'site', site, prefix: `/${id}`, path: path!, preview: true }
      : { kind: 'none' };
  }

  const path = pagePath(segments);
  if (path === null) return { kind: 'none' };
  const site =
    host.kind === 'label' ? await publishedBySlug(host.label) : await publishedByDomain(host.host);
  if (!site) return { kind: 'none' };
  if (host.kind === 'label') {
    const own = await canonicalDomain(site.siteId);
    if (own) return { kind: 'redirect', to: `https://${own}/${path}` };
  }
  return { kind: 'site', site, prefix: '', path, preview: false };
});
