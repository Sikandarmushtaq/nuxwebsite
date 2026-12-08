import { NextRequest, NextResponse } from 'next/server';
import { Agent } from 'undici';
import { lookup as dnsLookup } from 'dns';

/**
 * Backend URL from environment variable
 * Configure via NEXT_PUBLIC_SOCKET_URL or BACKEND_URL
 * Falls back to localhost for development
 */
const BACKEND_URL =
  process.env.NEXT_PUBLIC_SOCKET_URL || process.env.BACKEND_URL || 'http://localhost:3500';

/**
 * DEV-ONLY DNS override map for the proxy fetch.
 *
 * Why this exists: in production the proxy fetches the backend by its public
 * hostname (e.g. `manual.bitnexdial.com`). On a developer machine, that
 * lookup goes through the OS resolver — which on some Windows setups returns
 * NXDOMAIN even when Google/Cloudflare DNS resolve the same name correctly
 * (ISP-side caching, VPN interception, etc.). The result is every
 * `/api/proxy/*` route returning 502 with "fetch failed (ENOTFOUND)" and the
 * dev can't even log in.
 *
 * The override below pins specific hostnames to known IPs at the TCP layer
 * ONLY. TLS SNI and cert validation still use the URL hostname, so HTTPS
 * stays fully validated end-to-end. Add a hostname here only if its IP is
 * stable enough to hardcode (servers we control, with documented IPs).
 *
 * NOT used in production (`NODE_ENV === 'production'` skips the dispatcher).
 */
const DEV_DNS_OVERRIDES: Record<string, string> = {
  'manual.bitnexdial.com': '209.38.63.154',
};

const devProxyDispatcher =
  process.env.NODE_ENV !== 'production'
    ? new Agent({
        // `connect.lookup` is typed as undici's stricter `LookupFunction`,
        // which is narrower than Node's runtime DNS lookup signature
        // (Node's typing allows `family: 'IPv4' | 'IPv6'` strings, undici's
        // doesn't). We forward whatever undici hands us untouched, so the
        // runtime shape is fine; just cast the connect block so TS doesn't
        // try to reconcile the two.
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        connect: {
          // Undici calls this with either the legacy single-result signature
          // `(err, address, family)` OR — when `options.all === true` — the
          // multi-result `(err, addresses)` form where addresses is an array
          // of `{address, family}`. We have to match whichever shape it's
          // asking for; returning a string when it wants an array gives
          // "Invalid IP address: undefined".
          lookup(
            hostname: string,
            opts: { all?: boolean; family?: number; hints?: number } | number,
            cb: (err: NodeJS.ErrnoException | null, address?: unknown, family?: number) => void
          ) {
            const override = DEV_DNS_OVERRIDES[hostname];
            if (override) {
              const wantAll = typeof opts === 'object' && opts?.all === true;
              if (wantAll) {
                cb(null, [{ address: override, family: 4 }]);
              } else {
                cb(null, override, 4);
              }
              return;
            }
            // Fall back to the OS resolver for any other hostname. Cast
            // around the strict overload — Node's typings narrow `opts`
            // by overload but we forward whatever undici handed us.
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            (dnsLookup as any)(hostname, opts, cb);
          },
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } as any,
      })
    : undefined;

/**
 * Only log in development mode to prevent leaking sensitive data in production
 * SECURITY: Never log authorization headers, cookies, or request bodies in production
 */
const isDev = process.env.NODE_ENV === 'development';

// Log backend URL once on first request (helps debug connection issues)
let backendUrlLogged = false;

async function proxyRequest(request: NextRequest, path: string) {
  // Build URL with query params
  const searchParams = request.nextUrl.searchParams.toString();
  const queryString = searchParams ? `?${searchParams}` : '';

  // Handle special routes - map frontend endpoints to backend /api/v1/ endpoints
  let url: string;

  if (path === 'auth/login') {
    // Login endpoint
    url = `${BACKEND_URL}/api/v1/auth/login${queryString}`;
  } else if (path === 'auth/logout') {
    url = `${BACKEND_URL}/api/v1/auth/logout${queryString}`;
  } else if (path.startsWith('auth/')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('calls')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('voicemail')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('contacts')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('sms')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('recordings')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('autodialer')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else if (path.startsWith('admin')) {
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  } else {
    // Default: use /api/v1/ prefix
    url = `${BACKEND_URL}/api/v1/${path}${queryString}`;
  }

  // Log backend URL once to help debug connection issues
  if (!backendUrlLogged) {
    console.log(`[Proxy] Backend URL: ${BACKEND_URL}`);
    backendUrlLogged = true;
  }

  if (isDev) {
    console.log(`[Proxy] ${request.method} ${url}`);
  }

  // Forward cookies from the request
  const cookieHeader = request.headers.get('cookie') || '';
  const authHeader = request.headers.get('authorization') || '';
  const requestContentType = request.headers.get('content-type') || '';

  // Prepare headers
  const headers: Record<string, string> = {};

  if (cookieHeader) {
    headers['Cookie'] = cookieHeader;
  }

  if (authHeader) {
    headers['Authorization'] = authHeader;
  }

  // Forward Range so media (audio recordings) can stream progressively /
  // seek — the backend returns 206 Partial Content and the browser plays
  // before the whole file has transferred.
  const rangeHeader = request.headers.get('range');
  if (rangeHeader) {
    headers['Range'] = rangeHeader;
  }

  // Handle request body based on content type
  let body: BodyInit | null = null;

  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) {
    if (requestContentType.includes('multipart/form-data')) {
      // For multipart/form-data (file uploads), pass through as ArrayBuffer
      // and preserve the original Content-Type with boundary
      body = await request.arrayBuffer();
      headers['Content-Type'] = requestContentType;
      if (isDev) {
        console.log(
          `[Proxy] Multipart upload, body size: ${(body as ArrayBuffer).byteLength} bytes`
        );
      }
    } else if (requestContentType.includes('application/json')) {
      // JSON requests
      try {
        const jsonBody = await request.json();
        body = JSON.stringify(jsonBody);
        headers['Content-Type'] = 'application/json';
        // SECURITY: Never log request bodies - they may contain passwords
      } catch {
        // Silently ignore JSON parse errors
      }
    } else if (requestContentType) {
      // Other content types - pass through as-is
      body = await request.arrayBuffer();
      headers['Content-Type'] = requestContentType;
    } else {
      // No content type - try to read as text
      try {
        body = await request.text();
        if (body) {
          headers['Content-Type'] = 'text/plain';
        }
      } catch {
        // Silently ignore body read errors
      }
    }
  }

  // Make the request to the backend
  let backendResponse: Response;
  try {
    backendResponse = await fetch(url, {
      method: request.method,
      headers,
      body: body || undefined,
      // Dev-only DNS override (see DEV_DNS_OVERRIDES). `undefined` in
      // production → standard fetch path, no behavior change.
      // @ts-expect-error -- undici dispatcher is accepted by Node's fetch
      // at runtime but isn't in the lib-dom RequestInit type yet.
      dispatcher: devProxyDispatcher,
    });
  } catch (fetchError) {
    console.error(`[Proxy] Fetch error for ${url}:`, fetchError);
    return new NextResponse(
      JSON.stringify({
        error: 'Backend connection failed',
        message: String(fetchError),
        url,
      }),
      { status: 502, headers: { 'Content-Type': 'application/json' } }
    );
  }

  if (isDev) {
    console.log(`[Proxy] Backend response: ${backendResponse.status}`);
  }

  // Get response content type
  const contentType = backendResponse.headers.get('content-type') || '';

  // Handle binary responses (images, audio, video, downloads, ZIP files) differently
  const isBinaryResponse =
    contentType.includes('image/') ||
    contentType.includes('audio/') ||
    contentType.includes('video/') ||
    contentType.includes('application/octet-stream') ||
    contentType.includes('application/zip') ||
    path.includes('/stream') ||
    path.includes('/download') ||
    path.includes('/audio') ||
    path.includes('bulk-download');

  let response: NextResponse;

  if (isBinaryResponse) {
    // Stream the body straight through instead of buffering the whole file
    // here. This pipelines backend→proxy→browser (no full server-side buffer
    // wait) and lets audio start playing progressively / honor Range (206).
    response = new NextResponse(backendResponse.body, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
    });
  } else {
    // Handle text/JSON responses
    const responseData = await backendResponse.text();
    response = new NextResponse(responseData, {
      status: backendResponse.status,
      statusText: backendResponse.statusText,
    });
  }

  // Set content type
  if (contentType) {
    response.headers.set('Content-Type', contentType);
  }

  // Set content length for binary responses
  const contentLength = backendResponse.headers.get('content-length');
  if (contentLength) {
    response.headers.set('Content-Length', contentLength);
  }

  // Forward range/partial-content headers so the browser can stream + seek.
  const acceptRanges = backendResponse.headers.get('accept-ranges');
  if (acceptRanges) {
    response.headers.set('Accept-Ranges', acceptRanges);
  }
  const contentRange = backendResponse.headers.get('content-range');
  if (contentRange) {
    response.headers.set('Content-Range', contentRange);
  }

  // Forward Content-Disposition header for downloads
  const contentDisposition = backendResponse.headers.get('content-disposition');
  if (contentDisposition) {
    response.headers.set('Content-Disposition', contentDisposition);
  }

  // Forward Set-Cookie headers from backend (important for session)
  const setCookieHeaders = backendResponse.headers.getSetCookie();
  if (setCookieHeaders && setCookieHeaders.length > 0) {
    for (const cookie of setCookieHeaders) {
      // Remove domain, secure flags, and fix path for localhost development
      const modifiedCookie = cookie
        .replace(/Domain=[^;]+;?\s*/gi, '')
        .replace(/Secure;?\s*/gi, '')
        .replace(/SameSite=None;?\s*/gi, 'SameSite=Lax;')
        .replace(/Path=[^;]+;?\s*/gi, 'Path=/; '); // Set path to root so cookie works for all routes

      response.headers.append('Set-Cookie', modifiedCookie);
    }
  }

  return response;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await params;
    return proxyRequest(request, path.join('/'));
  } catch (error) {
    console.error('[Proxy GET Error]', error);
    return new NextResponse(JSON.stringify({ error: 'Proxy error', message: String(error) }), {
      status: 500,
    });
  }
}

export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  try {
    const { path } = await params;
    if (isDev) {
      console.log('[Proxy POST] Path:', path.join('/'));
    }
    return proxyRequest(request, path.join('/'));
  } catch {
    return new NextResponse(JSON.stringify({ error: 'Proxy error' }), { status: 500 });
  }
}

export async function PUT(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  return proxyRequest(request, path.join('/'));
}

export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  return proxyRequest(request, path.join('/'));
}

export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ path: string[] }> }
) {
  const { path } = await params;
  return proxyRequest(request, path.join('/'));
}
