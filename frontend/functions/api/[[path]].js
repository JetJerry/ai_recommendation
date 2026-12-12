const API_ORIGIN = 'https://rishil-cloud-mail--behavioural-recommendation-web.us-east.modal.run';

const SKIPPED_REQUEST_HEADERS = new Set([
  'host',
  'connection',
  'content-length',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const SKIPPED_RESPONSE_HEADERS = new Set([
  'connection',
  'content-length',
  'keep-alive',
  'proxy-authenticate',
  'proxy-authorization',
  'set-cookie',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
]);

const requestHeaders = (request, url) => {
  const headers = new Headers();
  for (const [name, value] of request.headers.entries()) {
    const lowerName = name.toLowerCase();
    if (SKIPPED_REQUEST_HEADERS.has(lowerName) || lowerName.startsWith('cf-')) continue;
    headers.set(name, value);
  }
  headers.set('X-Forwarded-Host', url.host);
  headers.set('X-Forwarded-Proto', url.protocol.replace(':', ''));
  const clientIp = request.headers.get('CF-Connecting-IP');
  if (clientIp) headers.set('X-Forwarded-For', clientIp);
  return headers;
};

const responseHeaders = (upstream) => {
  const headers = new Headers();
  for (const [name, value] of upstream.headers.entries()) {
    const lowerName = name.toLowerCase();
    if (SKIPPED_RESPONSE_HEADERS.has(lowerName) || lowerName.startsWith('access-control-')) continue;
    headers.append(name, value);
  }

  const location = headers.get('Location');
  if (location?.startsWith(API_ORIGIN)) headers.set('Location', location.slice(API_ORIGIN.length) || '/');

  const cookies = typeof upstream.headers.getSetCookie === 'function'
    ? upstream.headers.getSetCookie()
    : (typeof upstream.headers.getAll === 'function' ? upstream.headers.getAll('Set-Cookie') : []);
  for (const cookie of cookies) {
    headers.append('Set-Cookie', cookie.replace(/;\s*domain=[^;]*/gi, ''));
  }
  return headers;
};

export async function onRequest(context) {
  const incomingUrl = new URL(context.request.url);
  const targetUrl = new URL(`${incomingUrl.pathname}${incomingUrl.search}`, API_ORIGIN);
  const method = context.request.method.toUpperCase();

  try {
    const upstream = await fetch(targetUrl, {
      method,
      headers: requestHeaders(context.request, incomingUrl),
      body: ['GET', 'HEAD'].includes(method) ? undefined : context.request.body,
      redirect: 'manual',
    });
    const hasNoBody = [101, 204, 205, 304].includes(upstream.status);
    return new Response(hasNoBody ? null : upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers: responseHeaders(upstream),
    });
  } catch {
    return Response.json(
      {detail: 'The recommendation API is temporarily unavailable.'},
      {status: 502, headers: {'Cache-Control': 'no-store'}},
    );
  }
}
