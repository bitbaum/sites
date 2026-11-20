/**
 * Caddy's on-demand TLS `ask`: may a certificate be issued for ?domain=?
 *
 * Caddy has ONE global ask URL for the box. Before this engine it pointed at
 * hirnli's tenant check, so this route answers for the sites it serves and
 * hands every other name to that check (SITES_ASK_FALLBACK) unchanged. It
 * must refuse anything nobody claims: otherwise anyone pointing a domain at
 * the box gets certificates issued in our name until the ACME limit stops it.
 *
 * 200 = issue, anything else = refuse. Only reachable on loopback (Caddy
 * calls 127.0.0.1); the public vhosts do not route /_sites/ask.
 */
import { classifyHost } from '@/lib/host';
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
  const host = classifyHost(domain);
  let ok = false;
  if (host.kind === 'preview') ok = true;
  else if (host.kind === 'label') ok = await hostIsServable('label', host.label);
  else if (host.kind === 'domain') ok = await hostIsServable('domain', host.host);
  if (!ok && host.kind !== 'invalid' && host.kind !== 'local') ok = await fallback(domain);
  return new Response(ok ? 'yes' : 'no', { status: ok ? 200 : 404 });
}
