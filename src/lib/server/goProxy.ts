const DEFAULT_GO_BACKEND_URL = 'http://127.0.0.1:8080';

const FORWARD_REQUEST_HEADERS = [
  'content-type',
  'content-length',
  'cookie',
  'authorization',
  'range',
  'accept',
  'if-none-match',
  'if-modified-since'
];

const FORWARD_RESPONSE_HEADERS = [
  'content-type',
  'content-length',
  'content-range',
  'accept-ranges',
  'cache-control',
  'etag',
  'last-modified',
  'content-disposition'
];

export function getGoBackendUrl(): string {
  const raw = (process.env.GO_BACKEND_URL || DEFAULT_GO_BACKEND_URL).trim();
  return raw.replace(/\/+$/, '');
}

/**
 * Thin proxy helper forwarding Next.js API Route requests directly to the Go backend.
 * Keeps streaming intact for audio range playback and multipart uploads.
 */
export async function forwardToGo(req: Request): Promise<Response> {
  const incomingUrl = new URL(req.url);
  const targetUrl = `${getGoBackendUrl()}${incomingUrl.pathname}${incomingUrl.search}`;

  const headers = new Headers();
  for (const name of FORWARD_REQUEST_HEADERS) {
    const val = req.headers.get(name);
    if (val) headers.set(name, val);
  }
  headers.set('x-forwarded-host', incomingUrl.host);
  headers.set('x-forwarded-proto', incomingUrl.protocol.replace(':', ''));

  const hasBody = req.method !== 'GET' && req.method !== 'HEAD';
  const init: RequestInit & { duplex?: 'half' } = {
    method: req.method,
    headers,
    redirect: 'manual',
    cache: 'no-store'
  };
  if (hasBody && req.body) {
    init.body = req.body;
    init.duplex = 'half';
  }

  let upstream: Response;
  try {
    upstream = await fetch(targetUrl, init);
  } catch (err) {
    const detail = err instanceof Error ? err.message : 'connection failed';
    return Response.json(
      {
        ok: false,
        code: 'GO_BACKEND_UNAVAILABLE',
        error: `Go backend is unreachable at ${getGoBackendUrl()} (${detail}). Start it with "npm run go:dev".`
      },
      { status: 502, headers: { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' } }
    );
  }

  const resHeaders = new Headers();
  for (const name of FORWARD_RESPONSE_HEADERS) {
    const val = upstream.headers.get(name);
    if (val) resHeaders.set(name, val);
  }
  resHeaders.set('X-Content-Type-Options', 'nosniff');

  // Preserve multiple Set-Cookie headers cleanly
  const setCookies =
    typeof upstream.headers.getSetCookie === 'function'
      ? upstream.headers.getSetCookie()
      : [];
  if (setCookies.length > 0) {
    for (const c of setCookies) resHeaders.append('Set-Cookie', c);
  } else {
    const singleCookie = upstream.headers.get('set-cookie');
    if (singleCookie) resHeaders.set('Set-Cookie', singleCookie);
  }

  return new Response(upstream.body, {
    status: upstream.status,
    statusText: upstream.statusText,
    headers: resHeaders
  });
}
