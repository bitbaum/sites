import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { siteThemeCss, siteThemeFaces, sitePageAt } from '@bitbaum/sitekit';
import { SiteDocument } from '@bitbaum/sitekit/react';
import { fontFaceCss } from '@/fonts';
import { FORMS } from '@/forms-enabled';
import { isProblem, problemText } from '@/lib/forms';
import { site } from '@/site';

type Params = {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
};

export function generateStaticParams() {
  return site.spec.pages.map((p) => ({ path: p.path ? [p.path] : [] }));
}

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const { path } = await params;
  const page = sitePageAt(site.spec.pages, (path ?? []).join('/'));
  if (!page) return {};
  const { name, tagline } = site.spec.chrome;
  return {
    title: page.path ? `${page.title} · ${name}` : `${name} — ${tagline}`,
    description: page.intro ?? tagline,
    robots: site.noindex ? { index: false, follow: false } : undefined,
    openGraph: { title: page.title, siteName: name, type: 'website' },
  };
}

export default async function Page({ params, searchParams }: Params) {
  const { path } = await params;
  const currentPath = (path ?? []).join('/');
  const page = sitePageAt(site.spec.pages, currentPath);
  if (!page) notFound();
  // Only a site with a form reads the query (and so is served, not static).
  let forms;
  if (FORMS) {
    const q = await searchParams;
    const one = (k: string) => (typeof q[k] === 'string' ? (q[k] as string) : undefined);
    const problem = one('problem');
    forms = {
      // trailingSlash: the route lives at /_sites/forms/ here.
      action: '/_sites/forms/',
      page: currentPath,
      sent: one('sent') ?? null,
      error:
        isProblem(problem) && one('form')
          ? { anchor: one('form')!, message: problemText(site.settings.lang, problem) }
          : null,
    };
  }
  const css = site.theme ? fontFaceCss(siteThemeFaces(site.theme)) + siteThemeCss(site.theme) : '';
  return (
    <>
      {css && <style dangerouslySetInnerHTML={{ __html: css }} />}
      <SiteDocument
        spec={site.spec}
        page={page}
        currentPath={currentPath}
        trailingSlash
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
