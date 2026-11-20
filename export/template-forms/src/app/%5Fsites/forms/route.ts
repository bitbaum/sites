/**
 * POST /_sites/forms — this site's forms, delivered to `settings.formTo` in
 * site/current.json through @bitbaum/mail-kit. Configure mail with your own
 * provider: RESEND_API_KEY (+ RESEND_FROM), or MAIL_TRANSPORT=smtp with
 * SMTP_HOST / SMTP_PORT / SMTP_USER / SMTP_PASS. Same rules as where the site
 * came from: honeypot, five messages per visitor per ten minutes, plain text.
 */
import { NextResponse, type NextRequest } from 'next/server';
import { clientIp, MemoryStore, slidingWindow } from 'limitkit';
import { composeMail, deliver, parseSubmission, type FormProblem } from '@/lib/forms';
import { site } from '@/site';

const limiter = slidingWindow({ limit: 5, windowMs: 10 * 60_000 }, new MemoryStore(10_000));

export async function POST(req: NextRequest) {
  const parsed = parseSubmission(site.spec, await req.formData().catch(() => new FormData()));
  const back = (query: string) =>
    new NextResponse(null, {
      status: 303,
      headers: {
        Location: `/${parsed.page ? `${parsed.page}/` : ''}?${query}#${encodeURIComponent(parsed.anchor)}`,
      },
    });
  const fail = (p: FormProblem) => back(`problem=${p}&form=${encodeURIComponent(parsed.anchor)}`);
  if (!parsed.ok) return fail(parsed.problem);
  const sent = () => back(`sent=${encodeURIComponent(parsed.anchor)}`);
  if (parsed.trap) return sent();
  if (!limiter.check(clientIp(req.headers)).allowed) return fail('busy');
  const host = req.headers.get('x-forwarded-host') ?? req.headers.get('host') ?? '';
  const outcome = await deliver(
    site.settings,
    site.spec.chrome.name,
    composeMail(site.spec.chrome.name, host, parsed.page, parsed),
  );
  return outcome === 'sent' ? sent() : fail(outcome);
}
