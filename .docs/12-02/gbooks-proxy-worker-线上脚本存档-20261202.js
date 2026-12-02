/**
 * 反代 HMAC 验签 Worker（§5.4 加固版 + 缓存/容错 + 结构化日志，2026-12-02）
 *
 * 验签约定（与后端 proxySigner.ts 必须 byte-for-byte 一致）：
 *   signing_input = METHOD|pathname|sortedQuery|tsMs
 *   header.X-Proxy-Timestamp = tsMs（毫秒）
 *   header.X-Proxy-Signature = hex(hmac_sha256(PROXY_SECRET, signing_input))
 *   HMAC 密钥 = PROXY_SECRET 的 UTF-8 字节（64 字符 hex 字符串本身，不做 hex 解码）
 *   sortedQuery = URLSearchParams 按 key 升序后 key=value&key=value 拼接（不 URL 编码）
 *
 * 日志：每个请求输出一行 JSON，字段 level/host/method/path/status/cache/ms，
 *       可直接在 Workers Logs 里按 status、cache、host 过滤聚合。
 */
const HOST_UPSTREAM = {
  'gbooks.fight4beauty.com': 'https://www.googleapis.com',
  'rawg.fight4beauty.com':   'https://api.rawg.io',
  'bgm.fight4beauty.com':    'https://api.bgm.tv',
  'lain.fight4beauty.com':   'https://lain.bgm.tv',
};
const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;
const PUBLIC_HOSTS = new Set(['lain.fight4beauty.com']);
const UPSTREAM_TIMEOUT_MS = 25000;
const CACHE_TTL_SECONDS = {
  'lain.fight4beauty.com': 604800,
  'bgm.fight4beauty.com': 300,
  'rawg.fight4beauty.com': 300,
  'gbooks.fight4beauty.com': 300,
};
const encoder = new TextEncoder();

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256Hex(secretHex, msg) {
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secretHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(msg));
  return bytesToHex(new Uint8Array(sigBuf));
}

function sortedQueryString(url) {
  const params = Array.from(url.searchParams.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return params.map(([k, v]) => k + '=' + v).join('&');
}

function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reject(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: { 'content-type': 'application/json', 'access-control-allow-origin': '*' }
  });
}

async function handle(req, env, ctx) {
  const url = new URL(req.url);

  if (req.method === 'OPTIONS') {
    return new Response(null, {
      status: 204,
      headers: {
        'access-control-allow-origin': '*',
        'access-control-allow-headers': 'content-type, x-proxy-timestamp, x-proxy-signature',
        'access-control-allow-methods': 'GET, POST, OPTIONS',
        'access-control-max-age': '86400'
      }
    });
  }

  if (!PUBLIC_HOSTS.has(url.hostname)) {
    const tsHeader = req.headers.get('x-proxy-timestamp');
    const sigHeader = req.headers.get('x-proxy-signature');
    if (!tsHeader || !sigHeader) return reject(401, 'missing signature headers');

    const ts = Number(tsHeader);
    if (!Number.isFinite(ts)) return reject(401, 'invalid timestamp');
    if (Math.abs(Date.now() - ts) > SIGNATURE_WINDOW_MS) return reject(401, 'signature expired');

    const secret = env.PROXY_SECRET;
    if (!secret) return reject(500, 'worker secret not configured (set Vars.PROXY_SECRET in Dashboard)');

    const sortedQuery = sortedQueryString(url);
    const signingInput = req.method.toUpperCase() + '|' + url.pathname + '|' + sortedQuery + '|' + ts;
    const expected = await hmacSha256Hex(secret, signingInput);
    if (!timingSafeEqual(expected, sigHeader)) return reject(401, 'signature mismatch');
  }

  const upstream = HOST_UPSTREAM[url.hostname];
  if (!upstream) return reject(400, 'unknown host');

  const ttl = CACHE_TTL_SECONDS[url.hostname] || 300;
  const isCacheable = req.method === 'GET' || req.method === 'HEAD';
  const cache = caches.default;
  const cacheKey = new Request(url.toString(), { method: 'GET' });

  if (isCacheable) {
    const hit = await cache.match(cacheKey);
    if (hit) {
      const h = new Headers(hit.headers);
      h.set('x-proxy-cache', 'HIT');
      return new Response(hit.body, { status: hit.status, statusText: hit.statusText, headers: h });
    }
  }

  const outHeaders = new Headers(req.headers);
  outHeaders.delete('x-proxy-timestamp');
  outHeaders.delete('x-proxy-signature');
  outHeaders.set('host', new URL(upstream).host);

  const upstreamUrl = upstream + url.pathname + url.search;
  const body = (req.method === 'GET' || req.method === 'HEAD') ? undefined : await req.arrayBuffer();

  const init = { method: req.method, headers: outHeaders, body };
  if (isCacheable) init.cf = { cacheEverything: true, cacheTtl: ttl };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  init.signal = controller.signal;

  let upstreamRes;
  try {
    upstreamRes = await fetch(upstreamUrl, init);
  } catch (err) {
    clearTimeout(timer);
    const aborted = controller.signal.aborted;
    console.error(JSON.stringify({
      level: 'error',
      event: 'upstream_fetch_failed',
      host: url.hostname,
      path: url.pathname,
      reason: aborted ? 'timeout' : 'fetch_error',
      detail: String(err && err.message),
      upstream
    }));
    return reject(aborted ? 504 : 502, aborted ? 'upstream timeout' : 'upstream fetch failed');
  }
  clearTimeout(timer);

  if (isCacheable && upstreamRes.status === 200 && !upstreamRes.headers.has('set-cookie')) {
    const cacheCopy = new Response(upstreamRes.clone().body, {
      status: 200,
      statusText: upstreamRes.statusText,
      headers: new Headers(upstreamRes.headers)
    });
    cacheCopy.headers.set('cache-control', 'public, max-age=' + ttl);
    ctx.waitUntil(cache.put(cacheKey, cacheCopy).catch(() => {}));
  }

  const resHeaders = new Headers(upstreamRes.headers);
  resHeaders.set('x-proxy-cache', 'MISS');

  return new Response(upstreamRes.body, {
    status: upstreamRes.status,
    statusText: upstreamRes.statusText,
    headers: resHeaders
  });
}

export default {
  async fetch(req, env, ctx) {
    const started = Date.now();
    const url = new URL(req.url);
    let res;
    try {
      res = await handle(req, env, ctx);
    } catch (err) {
      console.error(JSON.stringify({
        level: 'error',
        event: 'unhandled_exception',
        host: url.hostname,
        path: url.pathname,
        detail: String((err && err.stack) || err)
      }));
      res = reject(500, 'internal error');
    }
    const status = res.status;
    console.log(JSON.stringify({
      level: status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info',
      host: url.hostname,
      method: req.method,
      path: url.pathname,
      status,
      cache: res.headers.get('x-proxy-cache') || 'none',
      ms: Date.now() - started
    }));
    return res;
  }
};
