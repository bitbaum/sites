import { NextResponse, type NextRequest } from 'next/server';

/**
 * The root layout needs the path to know which site (and so which language)
 * a request is for, and a layout is not given the path. Hand it over as a
 * request header; nothing else happens here.
 */
export function proxy(req: NextRequest) {
  const headers = new Headers(req.headers);
  headers.set('x-sites-pathname', req.nextUrl.pathname);
  return NextResponse.next({ request: { headers } });
}

export const config = { matcher: ['/((?!_next/|_sites/).*)'] };
