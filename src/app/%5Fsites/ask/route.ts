/**
 * Caddy's on-demand TLS `ask`: may a certificate be issued for ?domain=?
 * The decision is `mayIssue` (src/lib/ask.ts); this route only wires it to
 * the database and to SITES_ASK_FALLBACK (hirnli's tenant check). It must
 * refuse anything nobody claims: otherwise anyone pointing a domain at the
 * box gets certificates issued in our name until the ACME limit stops it.
 *
 * 200 = issue, anything else = refuse. Only reachable on loopback (Caddy
 * calls 127.0.0.1); the public vhosts do not route /_sites/ask.
 */
import { mayIssue } from '@/lib/ask';
import { hostIsServable } from '@/lib/site-data';

export const dynamic = 'force-dynamic';

async function fallback(domain: string): Promise<boolean> {
  const url = process.env.SITES_ASK_FALLBACK;
  if (!url) return false;
  try {
    const res = await fetch(
      `${url}${url.includes('?') ? '&' : '?'}domain=${encodeURIComponent(domain)}`,
      {
        signal: AbortSignal.timeout(1500),
        cache: 'no-store',
      },
    );
    return res.status === 200;
  } catch {
    return false;
  }
}

export async function GET(req: Request) {
  const domain = new URL(req.url).searchParams.get('domain') ?? '';
  const ok = await mayIssue(domain, { servable: hostIsServable, fallback });
  return new Response(ok ? 'yes' : 'no', { status: ok ? 200 : 404 });
}
