/**
 * Caddy's on-demand TLS `ask`, as a decision: may a certificate be issued for
 * this name? Pure apart from the two lookups it is given, so the edge cases
 * are tested without a database or a network.
 *
 * Caddy has ONE global ask URL for the box, and before this engine it pointed
 * at hirnli's tenant check. So a name this engine does not serve is handed to
 * that check unchanged — including when this engine cannot read its own
 * tables (a database outage, the tables not migrated yet), and including
 * names that are not one of ours by shape, such as hirnli's
 * `<tenant>.hirnli.orangecat.ch`. Otherwise this engine would stop
 * certificates for every hirnli tenant.
 */
import { classifyHost, isDomainName } from './host';

export type AskLookups = {
  /** Is this free label / own domain a published site? May throw. */
  servable: (kind: 'label' | 'domain', value: string) => Promise<boolean>;
  /** The check Caddy used before (hirnli). Never throws; false when unset. */
  fallback: (domain: string) => Promise<boolean>;
};

export async function mayIssue(domain: string, lookups: AskLookups): Promise<boolean> {
  const host = classifyHost(domain);
  if (host.kind === 'local') return false;
  // Not a name this engine serves (two labels under the base, like hirnli's
  // `<tenant>.hirnli.orangecat.ch`, or the bare base): the fallback decides.
  // Garbage that is not a DNS name at all is refused outright.
  if (host.kind === 'invalid') return isDomainName(domain) ? lookups.fallback(domain) : false;
  if (host.kind === 'preview') return true;
  try {
    if (await lookups.servable(host.kind, host.kind === 'label' ? host.label : host.host))
      return true;
  } catch (err) {
    console.error(
      JSON.stringify({
        msg: 'ask: site lookup failed, asking the fallback',
        domain,
        error: err instanceof Error ? err.message : String(err),
      }),
    );
  }
  return lookups.fallback(domain);
}
