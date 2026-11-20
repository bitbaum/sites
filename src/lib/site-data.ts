/**
 * Reading a site from Loki's tables. Loki is the only writer; this process
 * connects with a SELECT-only role (SITES_DATABASE_URL), so nothing here can
 * change a site, and a Loki outage stops editing, never serving.
 *
 * Every row is parsed again on the way in. Loki validated it before writing,
 * but a row this process cannot render must become a 404 with a log line, not
 * a broken page for a visitor.
 */
import postgres from 'postgres';
import {
  siteSettingsSchema,
  siteSpecSchema,
  siteThemeSchema,
  type SiteSettings,
  type SiteSpec,
  type SiteTheme,
} from '@bitbaum/sitekit';

export type ServedSite = {
  siteId: string;
  slug: string;
  versionId: string;
  versionN: number;
  spec: SiteSpec;
  theme: SiteTheme | null;
  settings: SiteSettings;
  noindex: boolean;
};

let client: postgres.Sql | null = null;
function sql(): postgres.Sql {
  if (!client) {
    const url = process.env.SITES_DATABASE_URL;
    if (!url) throw new Error('SITES_DATABASE_URL is not set');
    client = postgres(url, { max: 5, idle_timeout: 30, prepare: false });
  }
  return client;
}

type Row = {
  site_id: string;
  slug: string;
  noindex: boolean;
  version_id: string;
  n: number;
  spec: unknown;
  theme: unknown;
  settings: unknown;
};

/** A row as the page renders it, or null (logged) when it does not parse. */
export function toServedSite(row: Row): ServedSite | null {
  const spec = siteSpecSchema.safeParse(row.spec);
  const theme = row.theme == null ? null : siteThemeSchema.safeParse(row.theme);
  const settings = siteSettingsSchema.safeParse(row.settings ?? {});
  if (!spec.success || (theme && !theme.success) || !settings.success) {
    console.error(
      JSON.stringify({
        msg: 'site version does not parse',
        site: row.slug,
        version: row.version_id,
        spec: spec.success ? null : spec.error.issues.slice(0, 3),
        theme: theme && !theme.success ? theme.error.issues.slice(0, 3) : null,
        settings: settings.success ? null : settings.error.issues.slice(0, 3),
      }),
    );
    return null;
  }
  return {
    siteId: row.site_id,
    slug: row.slug,
    versionId: row.version_id,
    versionN: row.n,
    spec: spec.data,
    theme: theme ? theme.data! : null,
    settings: settings.data,
    noindex: row.noindex,
  };
}

/** The published version of the site holding this free label, if it is published. */
export async function publishedBySlug(slug: string): Promise<ServedSite | null> {
  const rows = await sql()<Row[]>`
    select s.id as site_id, s.slug, s.noindex, v.id as version_id, v.n, v.spec, v.theme, v.settings
    from sites s join site_versions v on v.id = s.published_version_id
    where s.slug = ${slug} and s.state = 'published'`;
  return rows[0] ? toServedSite(rows[0]) : null;
}

/** The published version of the site an own domain belongs to, once DNS is verified. */
export async function publishedByDomain(host: string): Promise<ServedSite | null> {
  const rows = await sql()<Row[]>`
    select s.id as site_id, s.slug, s.noindex, v.id as version_id, v.n, v.spec, v.theme, v.settings
    from site_domains d
    join sites s on s.id = d.site_id
    join site_versions v on v.id = s.published_version_id
    where d.host = ${host} and d.verified_at is not null and s.state = 'published'`;
  return rows[0] ? toServedSite(rows[0]) : null;
}

/** The working version of a site, by id (the preview address carries the id, not the slug). */
export async function previewById(siteId: string): Promise<ServedSite | null> {
  const rows = await sql()<Row[]>`
    select s.id as site_id, s.slug, s.noindex, v.id as version_id, v.n, v.spec, v.theme, v.settings
    from sites s join site_versions v on v.id = s.preview_version_id
    where s.id = ${siteId} and s.state in ('preview', 'published')`;
  return rows[0] ? toServedSite(rows[0]) : null;
}

/** For Caddy's `ask`: may a certificate be issued for this host? */
export async function hostIsServable(kind: 'label' | 'domain', value: string): Promise<boolean> {
  const rows =
    kind === 'label'
      ? await sql()`select 1 from sites where slug = ${value} and state = 'published'`
      : await sql()`
          select 1 from site_domains d join sites s on s.id = d.site_id
          where d.host = ${value} and d.verified_at is not null and s.state = 'published'`;
  return rows.length > 0;
}

/**
 * The address a site lives at once it has its own domain: the apex before
 * www, verified only. Null keeps the free address canonical.
 */
export async function canonicalDomain(siteId: string): Promise<string | null> {
  const rows = await sql()<{ host: string }[]>`
    select host from site_domains
    where site_id = ${siteId} and verified_at is not null
    order by (host like 'www.%'), host
    limit 1`;
  return rows[0]?.host ?? null;
}
