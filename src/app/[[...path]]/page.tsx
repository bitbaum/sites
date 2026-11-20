import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { siteThemeCss, siteThemeFaces, sitePageAt } from '@bitbaum/sitekit';
import { SiteDocument, type LinkProps } from '@bitbaum/sitekit/react';
import { fontFaceCss } from '@/lib/fonts';
import { isProblem, problemText } from '@/lib/forms';
import { prefixedHref } from '@/lib/host';
import { resolveRequest } from '@/lib/resolve';

export const dynamic = 'force-dynamic';

const NOINDEX = { index: false, follow: false } as const;

export async function generateMetadata(): Promise<Metadata> {
  const r = await resolveRequest();
  if (r.kind !== 'site') return { robots: NOINDEX };
  const page = sitePageAt(r.site.spec.pages, r.path);
  if (!page) return { robots: NOINDEX };
  const { name, tagline } = r.site.spec.chrome;
  return {
    title: page.path ? `${page.title} · ${name}` : `${name} — ${tagline}`,
    description: page.intro ?? tagline,
    // A preview is never indexed; a published site only when its owner says so.
    robots: r.preview || r.site.noindex ? NOINDEX : undefined,
    openGraph: { title: page.title, siteName: name, type: 'website' },
  };
}

type Search = Promise<Record<string, string | string[] | undefined>>;

export default async function Page({ searchParams }: { searchParams: Search }) {
  const r = await resolveRequest();
  // The deploy's health probe: curl http://localhost:<port>/.
  if (r.kind === 'local') return <p>sites engine</p>;
  // permanentRedirect is a 308: the method and body survive, as for apps.
  if (r.kind === 'redirect') permanentRedirect(r.to);
  if (r.kind !== 'site') notFound();
  const page = sitePageAt(r.site.spec.pages, r.path);
  if (!page) notFound();

  const { site, prefix } = r;
  const q = await searchParams;
  const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : undefined);
  const problem = one('problem');
  const forms = {
    action: r.preview ? `/_sites/forms?site=${site.siteId}` : '/_sites/forms',
    page: r.path,
    sent: one('sent') ?? null,
    error:
      isProblem(problem) && one('form')
        ? { anchor: one('form')!, message: problemText(site.settings.lang, problem) }
        : null,
  };
  const css = site.theme ? fontFaceCss(siteThemeFaces(site.theme)) + siteThemeCss(site.theme) : '';
  // On the preview host every in-site link stays under /<site id>.
  const Link = ({ href, ...rest }: LinkProps) => <a {...rest} href={prefixedHref(prefix, href)} />;

  return (
    <>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <SiteDocument
        spec={site.spec}
        page={page}
        currentPath={r.path}
        Link={Link}
        forms={forms}
        banner={
          site.settings.banner ? (
            <div
              role="status"
              className="bg-fg-primary px-4 py-2 text-center text-xs leading-snug text-surface-page sm:text-sm"
            >
              {site.settings.banner}
            </div>
          ) : undefined
        }
      />
    </>
  );
}
