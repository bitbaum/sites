/**
 * POST /_sites/forms — a visitor sends a site's form.
 *
 * Which site: the request's Host, exactly as for pages. On the preview host
 * (`?site=<id>`) nothing is ever sent: a preview of a real business must not
 * mail that business. Always answers 303 back to the page, with `sent` or
 * `problem` and the form's anchor, so the plain HTML form needs no script.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { clientIp, MemoryStore, slidingWindow } from 'limitkit';
import { baseDomain, classifyHost, isSiteId, prefixedHref } from '@/lib/host';
import { composeMail, deliver, parseSubmission, type FormProblem } from '@/lib/forms';
import { previewById, publishedByDomain, publishedBySlug } from '@/lib/site-data';

/** Five messages per visitor per site per ten minutes. A form, not a mailing list. */
const limiter = slidingWindow({ limit: 5, windowMs: 10 * 60_000 }, new MemoryStore(10_000));

export async function POST(req: NextRequest) {
  const h = req.headers;
  const host = classifyHost(h.get('x-forwarded-host') ?? h.get('host'));
  const siteParam = req.nextUrl.searchParams.get('site') ?? undefined;
  const preview = host.kind === 'preview';
  const site =
    host.kind === 'label'
      ? await publishedBySlug(host.label)
      : host.kind === 'domain'
        ? await publishedByDomain(host.host)
        : preview && isSiteId(siteParam)
          ? await previewById(siteParam)
          : null;
  if (!site) return new NextResponse('Not found', { status: 404 });

  const form = await req.formData().catch(() => new FormData());
  const parsed = parseSubmission(site.spec, form);
  const prefix = preview ? `/${site.siteId}` : '';
  // A RELATIVE Location: behind Caddy this process sees its own loopback
  // origin, and an absolute URL built from req.url sends visitors there.
  const back = (query: string, anchor: string, page: string) =>
    new NextResponse(null, {
      status: 303,
      headers: {
        Location: `${prefixedHref(prefix, `/${page}`)}?${query}#${encodeURIComponent(anchor)}`,
      },
    });
  const fail = (problem: FormProblem) =>
    back(
      `problem=${problem}&form=${encodeURIComponent(parsed.anchor)}`,
      parsed.anchor,
      parsed.page,
    );

  if (!parsed.ok) return fail(parsed.problem);
  const sent = () => back(`sent=${encodeURIComponent(parsed.anchor)}`, parsed.anchor, parsed.page);
  if (parsed.trap || preview) return sent();

  if (!limiter.check(`${site.siteId}:${clientIp(h)}`).allowed) return fail('busy');
  const outcome = await deliver(
    site.settings,
    site.spec.chrome.name,
    composeMail(
      site.spec.chrome.name,
      host.kind === 'domain' ? host.host : `${site.slug}.${baseDomain()}`,
      parsed.page,
      parsed,
    ),
  );
  if (outcome !== 'sent') {
    console.error(JSON.stringify({ msg: 'form not delivered', site: site.slug, outcome }));
    return fail(outcome);
  }
  return sent();
}
