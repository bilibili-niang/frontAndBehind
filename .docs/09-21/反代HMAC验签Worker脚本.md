# 反代 Worker HMAC 验签脚本（CF Dashboard 粘贴模板）

> 适用：gbooks-proxy / rawg-proxy / bgm-proxy 三个 Cloudflare Workers
> 版本：2026-09-21 §5.4 加固版本
> 上游版本：替换 §5.4 实施前的裸转发版本（裸版本任意域名可探测滥用）
> 关联：[AI资源类型清洗实施总结与剩余任务.md §5.4](AI资源类型清洗实施总结与剩余任务.md)

## 用途

给三个反代 Worker 加 HMAC-SHA256 签名校验：
- 拒裸探测滥用（防 §5.4 实施前的『任意来源都能消耗 Google Books 免费配额』风险）
- 验签客户端是合法 provider（防止 key 落库后被第三方用 reverse-engineered 请求复制走）
- 保留三 Worker 各自独立路由（按 host 分流到对应的上游 API）

## Dashboard 部署流程

每个 Worker（gbooks-proxy / rawg-proxy / bgm-proxy）都贴这一段代码 + 同一个 PROXY_SECRET：

### 1. 拿密钥

跑 `.temp/ai-content-clean/set-proxy-config.mts`（本地 + 远程各跑一次），打印的 64 字符 hex 就是密钥：

```bash
# 本地（dev 后端所在机器）
cd backend/apps/crossPlatformBackend
NODE_ENV=development ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/set-proxy-config.mts

# 远程（见 run-remote-apply.py 的宿主直跑命令格式）
cd /opt/projects/frontAndBehind/backend/apps/crossPlatformBackend
NODE_ENV=production DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303 \
  ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/set-proxy-config.mts
```

首次跑输出形如：

```
⚠️ 首次写入——proxy_secret 自动生成（请复制到 CF Dashboard Vars.PROXY_SECRET）：
a1b2c3d4e5f6...（64 字符 hex）
→ gbooks-proxy / rawg-proxy / bgm-proxy 三个 Worker 必须共享同一密钥
```

### 2. Dashboard 配置每个 Worker

`https://dash.cloudflare.com/` → Workers & Pages → gbooks-proxy → Settings → Variables

- **Variable name**: `PROXY_SECRET`
- **Value**: 粘贴上面那 64 字符 hex
- **Save and deploy**

rawg-proxy、bgm-proxy 重复同样步骤，**三个 Worker 必须用同一个密钥**（一致即可，无需"哪个不同"）。

### 3. 替换 Worker 脚本

进入 gbooks-proxy → Edit Code → 清空编辑器 → 把下面 ## Worker 脚本 整段粘贴 → Save and deploy

rawg-proxy、bgm-proxy 同样操作。三个 Worker 用**同一份代码**——上游域名是通过 host 自动分流的。

#### §5.2 扩展：bgm-proxy 需另绑 lain.fight4beauty.com（动漫海报图域名）

`bangumiProvider` 返回的条目海报 URL 为 `lain.bgm.tv` 域——API 走 bgm 反代已通，但**海报图片域名仍是被墙域**，前端 `<img>` 直连会裂图（动漫条目）。扩展方案：

1. CF Dashboard → bgm-proxy Worker → Settings → Triggers → Routes → 添加 `lain.fight4beauty.com/*`
2. CF Dashboard → DNS → 添加 `lain.fight4beauty.com` 的 A 记录（192.0.2.1 proxied，与 bgm.fight4beauty.com 同样）
3. 后端 `bangumiProvider.ts` 在 `fetchDetail` / `toSearchItem` 出口对 `posterPath`/`backdropPath` 做域名替换：`posterPath.replace('lain.bgm.tv', 'lain.fight4beauty.com')`（仅图片域做替换，不动其他 URL）
4. Worker 端代码**已支持** lain 分流（见下面 `HOST_UPSTREAM['lain.fight4beauty.com']`），无需替换脚本，只需 Dashboard 加路由 + 后端代码部署

**不回退**：lain 分流不依赖 HMAC 验签（与 bgm 共用密钥）。同一 Worker 多 host 路由 + 同一代码。

## Worker 脚本

```javascript
/**
 * 反代 HMAC 验签 Worker（§5.4 加固版，2026-09-21）
 *
 * 用法：
 *   Dashboard → Worker → Settings → Variables → PROXY_SECRET = <64-char hex>
 *   Dashboard → Worker → Settings → Triggers → Routes:
 *     gbooks.fight4beauty.com/*
 *     rawg.fight4beauty.com/*
 *     bgm.fight4beauty.com/*
 *     tg.fight4beauty.com/*
 *   同份脚本贴四个 Worker 即可，host 分流是自动的。
 *
 * 验签约定：
 *   signing_input = METHOD|pathname|sortedQuery|tsMs
 *   header.X-Proxy-Timestamp = tsMs（毫秒）
 *   header.X-Proxy-Signature = hex(hmac_sha256(PROXY_SECRET, signing_input))
 *   HMAC 密钥 = PROXY_SECRET 的 UTF-8 字节（即 64 字符 hex 字符串本身，不做 hex 解码——与后端 createHmac 一致）
 *   sortedQuery = URLSearchParams 按 key 升序后 key=value&key=value 拼接（不 URL 编码）
 *
 * 与后端 proxySigner.ts 算法必须 byte-for-byte 一致——改了任一端都会破坏验签。
 */
const HOST_UPSTREAM = {
  'gbooks.fight4beauty.com': 'https://www.googleapis.com',
  'rawg.fight4beauty.com':   'https://api.rawg.io',
  'bgm.fight4beauty.com':    'https://api.bgm.tv',
  // §5.2 落地（2026-09-21）：bangumi 海报域 lain（图片 CDN，绑同 bgm-proxy Worker）
  'lain.fight4beauty.com':   'https://lain.bgm.tv',
  // TG 频道镜像（2026-10-11 手工补过一次但未同步模板；2026-12-02 加固版重部署再次丢失导致 P0-1 400，现固化进模板）
  'tg.fight4beauty.com':     'https://t.me',
};
const SIGNATURE_WINDOW_MS = 5 * 60 * 1000;
/** 公开图片域：浏览器 <img> 直连（无签名头）且上游为无配额公开 CDN——跳过验签（§5.2） */
const PUBLIC_HOSTS = new Set(['lain.fight4beauty.com']);
const encoder = new TextEncoder();

function bytesToHex(bytes) {
  return Array.from(bytes).map((b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256Hex(secretHex, msg) {
  // ⚠️ 密钥编码：后端 proxySigner 用 createHmac('sha256', secret)——把 64 字符 hex 字符串本身
  // 按 UTF-8 字节（64 字节）作密钥。Worker 端必须同款（encoder.encode），不能 hexToBytes 解码，
  // 否则两端密钥不同签名永不匹配（2026-09-21 部署实测踩坑）。
  const key = await crypto.subtle.importKey(
    'raw', encoder.encode(secretHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, encoder.encode(msg));
  return bytesToHex(new Uint8Array(sigBuf));
}

/** query 升序拼接（与 backend proxySigner.sortedQueryString 算法一致） */
function sortedQueryString(url) {
  const params = Array.from(url.searchParams.entries())
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return params.map(([k, v]) => `${k}=${v}`).join('&');
}

/** 常量时间字符串比较（防时间侧信道） */
function timingSafeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function reject(status, message) {
  return new Response(JSON.stringify({ error: message }), {
    status,
    headers: {
      'content-type': 'application/json',
      // 反代层加 CORS 允许（CORS 是浏览器策略，CF Edge → Upstream 不需要，但方便本地 debug）
      'access-control-allow-origin': '*'
    }
  });
}

export default {
  async fetch(req, env) {
    const url = new URL(req.url);

    // CORS 预检：直接 204 放行（preflight 不带 body 不消耗业务数据，强制验签会让浏览器跨域拦死）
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

    // 验签（公开图片域跳过：浏览器 <img> 直连不带签名头，2026-09-21 §5.2 实测补丁）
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
      const signingInput = `${req.method.toUpperCase()}|${url.pathname}|${sortedQuery}|${ts}`;
      const expected = await hmacSha256Hex(secret, signingInput);
      if (!timingSafeEqual(expected, sigHeader)) return reject(401, 'signature mismatch');
    }

    // 验签通过：按 host 路由上游
    const upstream = HOST_UPSTREAM[url.hostname];
    if (!upstream) return reject(400, 'unknown host');

    // 透传：方法 / body / headers（剔除签名头避免上游误处理；host 重写为上游域名）
    const outHeaders = new Headers(req.headers);
    outHeaders.delete('x-proxy-timestamp');
    outHeaders.delete('x-proxy-signature');
    outHeaders.set('host', new URL(upstream).host);

    const upstreamUrl = upstream + url.pathname + url.search;
    const body = ['GET', 'HEAD'].includes(req.method) ? undefined : await req.arrayBuffer();
    const upstreamRes = await fetch(upstreamUrl, {
      method: req.method,
      headers: outHeaders,
      body,
    });

    // 透传响应（含 status + body + headers），无需改写
    return new Response(upstreamRes.body, {
      status: upstreamRes.status,
      statusText: upstreamRes.statusText,
      headers: upstreamRes.headers
    });
  }
};
```

## 验证步骤

部署完三个 Worker 后：

### 1. 裸探测应 401

```bash
curl -i https://gbooks.fight4beauty.com/books/v1/volumes?q=test
# 期望：401 signature mismatch / missing signature headers
```

### 2. 带签名请求应 200

后端 dev 启动后随便抓一个真实的 book 搜索（比如 enrich 路径）：

```bash
cd backend/apps/crossPlatformBackend
NODE_ENV=development ../../node_modules/.bin/tsx \
  ../../../.temp/ai-content-clean/check-config.mts
```

看 `proxy_secret` 是否落库。或者直接看 admin 详情页 book 资源是否仍能正常富化（enrich 链路全程通过就是端到端通）。

### 3. 时钟漂移验证（可选）

把本地时间改 6 分钟后重发带签名请求应 401 signature expired。

## 密钥轮换 / 故障恢复

- **轮换**：跑 `PROXY_SECRET=<新hex> tsx set-proxy-config.mts`（env 指定强制覆盖），同步到三个 Worker 的 Vars
- **dev 环境误删**：`repo.setJson('proxy_secret', '...')` 写入即可；三个 Worker 必须**同一密钥**否则全部 401
- **故障定位**：检查 `app_log` 表 `proxy_secret|反代 HMAC 密钥未配置|signature mismatch|signature expired`（provider 端打 error 级，后端日志全级别）
- **撤销**：把三个 Worker 的 Vars.PROXY_SECRET 删掉 + cron_config.proxy_secret 删掉 → 全部 401（永久拒绝直到重新配齐）

## 与后端的对应实现

| 端 | 文件 | 职责 |
|---|------|------|
| 后端 - HMAC 工具 | `backend/.../service/Share/MetaProvider/proxySigner.ts` | 密钥读取 + 签名计算 + 反代域名识别 + 缺失抛错 |
| 后端 - 三 Provider | `googlebooksProvider.ts` / `gameProvider.ts` / `bangumiProvider.ts` | fetch 入口注入签名 Header |
| 后端 - 密钥管理 | `.temp/ai-content-clean/set-proxy-config.mts` | 自动生成 + 沿用 + 打印 |
| 后端 - 单测 | `backend/.test/crossPlatformBackend/unit/service/proxy-signer.test.ts` | 9 用例覆盖签名/排序/域名识别/缺失抛错 |
| CF 端 | 本文档 ## Worker 脚本 | 验签 + 主机分流透传 |

任一端改了签名算法，**必须同步改另一端**——算法 byte-for-byte 一致才是真 HMAC。
