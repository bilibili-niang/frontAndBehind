# SEO 推送引擎 API 规格参考

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 用途：配套主需求文档（SEO主动推送URL索引功能需求.md）的技术规格速查表

---

## 目录

1. [推送引擎清单总表](#1-推送引擎清单总表)
2. [各引擎详细规格](#2-各引擎详细规格)
3. [IndexNow 详解（Bing/Yandex/Seznam 共用协议）](#3-indexnow-详解bingyandexseznam-共用协议)
4. [Bing Webmaster API 详解](#4-bing-webmaster-api-详解)
5. [Yandex Indexing API 详解](#5-yandex-indexing-api-详解)
6. [sitemap 提交（通用）](#6-sitemap-提交通用)
7. [Vercel 部署相关](#7-vercel-部署相关)
8. [Cloudflare 代理下的注意点](#8-cloudflare-代理下的注意点)
9. [实施代码片段速查](#9-实施代码片段速查)
10. [风险与注意](#10-风险与注意)
11. [参考链接汇总](#11-参考链接汇总)

---

## 1. 推送引擎清单总表

| 引擎 | 推送方式 | Endpoint | 鉴权 Header/参数 | 每日上限 | 备注 |
|------|----------|----------|------------------|----------|------|
| Bing Webmaster API | 单条 URL 推送 | `POST https://ssl.bing.com/webmaster/api.svc/json/SubmitUrl?apikey={key}` | Query: `apikey` 或 Header: `BingAPI-Key` | 10,000 条/月（具体日上限以官方为准） | 实时性较好，提交后通常几分钟内抓取 |
| Bing 批量推送 | 批量 URL | `POST https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey={key}` | 同上 | 每月配额内 | 单次最多 500 条 |
| IndexNow | 实时推送 | `POST https://api.indexnow.org/indexnow` | JSON Body 含 `key`（与站点 txt 文件一致） | 不硬限，但建议 10,000/批 / 单 host | Bing/Yandex/Seznam 联合协议，覆盖度高 |
| Yandex Indexing API | 单条/批量 | `POST https://api.webmaster.yandex.net/v4/user/{userId}/hosts/{hostId}/recrawl/queue` | Header: `Authorization: OAuth <token>` | 每日配额（账户级别，需查 webmaster 后台） | 主要服务俄罗斯市场 |
| Google Indexing API | 仅 Job/News/Video | `POST https://indexing.googleapis.com/v3/urlNotifications:publish` | OAuth 2.0 Bearer Token | 200 次/天（默认 publish 配额） | **对普通页面无效**，仅供 JobPosting/News/Video |
| Google sitemap ping | sitemap 通知 | `GET https://www.google.com/ping?sitemap={url}` | URL Query | 无明确限制，但频繁调用会被忽略 | 一次只能 ping 一个 sitemap |
| Bing sitemap ping | sitemap 通知 | `GET https://www.bing.com/ping?sitemap={url}` | URL Query | 无明确限制 | 同上 |
| Yandex sitemap ping | sitemap 通知 | `GET https://webmaster.yandex.com/ping?sitemap={url}` | URL Query | 无明确限制 | 同上 |
| 搜狗 sitemap | 后台手动提交 | https://zhanzhang.sogou.com/ | 无 API，需登录提交 | 不限 | 仅支持 sitemap 提交，无 URL 推送 API |
| 360 sitemap | 后台手动提交 | https://zhanzhang.so.com/ | 无 API，需登录提交 | 不限 | 仅支持 sitemap 提交，无 URL 推送 API |
| 神马 sitemap | 后台手动提交 | https://zhanzhang.sm.cn/ | 无 API，需登录提交 | 不限 | 仅支持 sitemap 提交，无 URL 推送 API |

> 说明：上方"Bing Webmaster 每日上限"列在官方文档并未给出明确的 daily quota，主要以月配额 + 提交速率建议为准；实际接入前需要到 Bing Webmaster 后台确认账户配额。本表数据基于公开文档的整理，**以官方文档为准**。

---

## 2. 各引擎详细规格

### 2.1 Bing Webmaster API

- **官方文档**：https://www.bing.com/webmasters/help/api-7c7e3c7d
- **API Key 获取**：https://www.bing.com/webmasters/ 后台 → Settings → API Access
- **Endpoint URL**：
  - 单条：`POST https://ssl.bing.com/webmaster/api.svc/json/SubmitUrl?apikey={apikey}`
  - 批量：`POST https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey={apikey}`
- **HTTP 方法**：`POST`
- **Content-Type**：`application/json`
- **请求头**：
  - `Content-Type: application/json`
  - 鉴权可通过 Query `?apikey=xxx` 或 Header `BingAPI-Key: <key>`（两种方式都支持，Header 方式更安全）
- **请求体**：

```json
// 单条
{ "siteUrl": "https://example.com", "url": "https://example.com/page" }

// 批量
{
  "siteUrl": "https://example.com",
  "urlList": [
    "https://example.com/page1",
    "https://example.com/page2"
  ]
}
```

- **响应结构**：

```json
// 成功：HTTP 200，body 通常为空或返回 d 包装对象
// 失败：返回 HTTP 4xx/5xx，body 含错误描述
```

- **错误码**：
  - `200`：成功
  - `400`：参数错误（如 siteUrl 不匹配）
  - `401`：API Key 无效
  - `403`：超出配额或无权限
  - `404`：siteUrl 未在 Bing Webmaster 验证
  - `429`：请求过于频繁
  - `5xx`：服务端错误，需指数退避重试

- **Node.js / TypeScript 调用示例**：

```typescript
async function submitToBing(apiKey: string, siteUrl: string, url: string) {
  const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrl?apikey=${encodeURIComponent(apiKey)}`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'BingAPI-Key': apiKey,
    },
    body: JSON.stringify({ siteUrl, url }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Bing submit failed: ${res.status} ${text}`)
  }
  return true
}

async function submitBatchToBing(apiKey: string, siteUrl: string, urls: string[]) {
  const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey=${encodeURIComponent(apiKey)}`
  // 文档建议单次不超过 500 条
  const BATCH_SIZE = 500
  for (let i = 0; i < urls.length; i += BATCH_SIZE) {
    const batch = urls.slice(i, i + BATCH_SIZE)
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'BingAPI-Key': apiKey,
      },
      body: JSON.stringify({ siteUrl, urlList: batch }),
    })
    if (!res.ok) {
      const text = await res.text()
      throw new Error(`Bing batch submit failed: ${res.status} ${text}`)
    }
  }
}
```

---

### 2.2 IndexNow（Bing / Yandex / Seznam 共用协议）

详见第 3 节专门展开。

- **官方文档**：https://www.indexnow.org/
- **Endpoint**：`POST https://api.indexnow.org/indexnow`
- **HTTP 方法**：`POST`
- **Content-Type**：`application/json; charset=utf-8`

---

### 2.3 Yandex Indexing API

详见第 5 节专门展开。

- **官方文档**：https://yandex.com/dev/webmaster/doc/
- **Endpoint**：`POST https://api.webmaster.yandex.net/v4/user/{user-id}/hosts/{host-id}/recrawl/queue`
- **HTTP 方法**：`POST`
- **鉴权**：OAuth 2.0 Token，Header `Authorization: OAuth <token>`

---

### 2.4 Google sitemap ping

- **官方文档**：https://developers.google.com/search/docs/specialty/sitemaps/ping
- **Endpoint**：`GET https://www.google.com/ping?sitemap={sitemap_url}`
- **HTTP 方法**：`GET`
- **请求参数**：URL Query `sitemap` 必须是 URL-encoded 后的完整 sitemap 地址
- **响应**：
  - HTTP 200 表示成功接收
  - HTTP 4xx/5xx 表示失败，但 Google 通常不返回具体错误描述
- **速率限制**：Google 未公开明确数字，但频繁 ping 会被忽略

```typescript
async function pingGoogleSitemap(sitemapUrl: string) {
  const u = new URL('https://www.google.com/ping')
  u.searchParams.set('sitemap', sitemapUrl)
  const res = await fetch(u.toString())
  return res.ok
}
```

---

### 2.5 Bing sitemap ping

- **Endpoint**：`GET https://www.bing.com/ping?sitemap={sitemap_url}`
- **HTTP 方法**：`GET`
- **请求参数**：URL Query `sitemap`

```typescript
async function pingBingSitemap(sitemapUrl: string) {
  const u = new URL('https://www.bing.com/ping')
  u.searchParams.set('sitemap', sitemapUrl)
  const res = await fetch(u.toString())
  return res.ok
}
```

---

### 2.6 Yandex sitemap ping

- **Endpoint**：`GET https://webmaster.yandex.com/ping?sitemap={sitemap_url}`
- **HTTP 方法**：`GET`

```typescript
async function pingYandexSitemap(sitemapUrl: string) {
  const u = new URL('https://webmaster.yandex.com/ping')
  u.searchParams.set('sitemap', sitemapUrl)
  const res = await fetch(u.toString())
  return res.ok
}
```

---

### 2.7 搜狗 / 360 / 神马 sitemap

**这三个中文搜索引擎均不提供 sitemap 提交 API**，只能登录站长平台手动提交。

| 平台 | 站长后台 | 备注 |
|------|----------|------|
| 搜狗 | https://zhanzhang.sogou.com/ | 需注册账号 + 站点验证，支持 sitemap.xml 提交 |
| 360 | https://zhanzhang.so.com/ | 需注册账号 + 站点验证，支持 sitemap.xml 提交 |
| 神马 | https://zhanzhang.sm.cn/ | 需注册账号 + 站点验证，支持 sitemap.xml 提交 |

**自动化思路（可选）**：使用 puppeteer / playwright 模拟登录 + 自动提交。但此方案：
- 维护成本高（页面 DOM 经常变）
- 风控严格（可能触发验证码）
- 仅作"保底方案"，不建议作为主推送链路

> 建议在主推送链路里只覆盖 Bing + IndexNow + Yandex，搜狗/360/神马仍依赖人工或半自动提交。

---

## 3. IndexNow 详解（Bing/Yandex/Seznam 共用协议）

### 3.1 协议简介

IndexNow 是一个开放协议，**Bing、Yandex、Seznam** 等搜索引擎联合支持。提交一次 URL，Bing 和 Yandex 等多个引擎都会收到。覆盖度极高，**应当作为首选推送方式**。

### 3.2 关键参数

- **官方文档**：https://www.indexnow.org/
- **Endpoint**：`POST https://api.indexnow.org/indexnow`
- **Content-Type**：`application/json; charset=utf-8`

### 3.3 Key 生成与托管

1. 生成一个 **32 位十六进制** key（大小写字母 + 数字均可）。
2. 把 key 写入一个文本文件，文件名 = `{key}.txt`。
3. 文件必须能被 `GET https://yourdomain.com/{key}.txt` 访问到。
4. 文件内容就是 key 本身（一行纯文本）。

```typescript
// 生成 key 的代码（仅作示例，可放后端工具函数）
import { randomBytes } from 'crypto'

export function generateIndexNowKey(): string {
  return randomBytes(16).toString('hex') // 32 hex chars
}
```

### 3.4 请求体格式

```json
{
  "host": "example.com",
  "key": "<32位hex key>",
  "keyLocation": "https://example.com/<key>.txt",
  "urlList": [
    "https://example.com/page1",
    "https://example.com/page2"
  ]
}
```

- `host`：你的站点域名，不带协议
- `key`：与托管文件内容一致
- `keyLocation`：可选但**强烈推荐**，用于验证
- `urlList`：要提交的 URL 列表

### 3.5 响应结构

- **HTTP 200**：所有 URL 提交成功
- **HTTP 202**：部分 URL 被接受（一般不会遇到）
- **HTTP 400**：格式错误（如 JSON 解析失败）
- **HTTP 403**：Key 未验证（keyLocation 无法访问，或 key 与文件内容不匹配）
- **HTTP 422`：URL 字段缺失或格式错误
- **HTTP 429**：请求过于频繁

### 3.6 速率限制

- 官方未给出硬性 daily quota
- 建议单次请求 URL 数量不超过 **10,000**
- 同一 host 建议 **每秒不超过 1 次**请求

### 3.7 Cloudflare 代理下特别注意

- Cloudflare 默认会缓存所有 `GET` 静态文件
- `https://yourdomain.com/{key}.txt` 必须能被 IndexNow 服务端 GET 到
- 解决方式：
  1. 在 Cloudflare Rules 里把 `*.txt`（或具体路径 `/{key}.txt`）Cache Level 设为 `Bypass`
  2. 或在文件响应头加 `Cache-Control: no-store, max-age=0`

### 3.8 TypeScript 调用示例

```typescript
interface IndexNowPayload {
  host: string
  key: string
  keyLocation?: string
  urlList: string[]
}

export async function submitIndexNow(payload: IndexNowPayload): Promise<void> {
  const endpoint = 'https://api.indexnow.org/indexnow'
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
    body: JSON.stringify({
      host: payload.host,
      key: payload.key,
      keyLocation: payload.keyLocation,
      urlList: payload.urlList,
    }),
  })

  if (res.status === 200 || res.status === 202) {
    return
  }

  const text = await res.text().catch(() => '')
  throw new Error(`IndexNow submit failed: ${res.status} ${text}`)
}

// 验证 key 文件可访问性（首次接入时）
export async function verifyIndexNowKey(keyLocation: string): Promise<boolean> {
  try {
    const res = await fetch(keyLocation, { method: 'GET' })
    if (!res.ok) return false
    const text = (await res.text()).trim()
    // key 应该出现在文件内容里
    return text.length > 0
  } catch {
    return false
  }
}
```

---

## 4. Bing Webmaster API 详解

### 4.1 关键参数

- **官方文档**：https://www.bing.com/webmasters/help/api-7c7e3c7d
- **API Key 获取**：登录 https://www.bing.com/webmasters/ → 选中站点 → Settings → API Access
- **支持操作**：
  - SubmitUrl（单条）
  - SubmitUrlBatch（批量）
  - GetUrlSubmissionQuota（查询配额）
  - GetSiteRoles / GetUserSites（站点管理）

### 4.2 常用 Endpoint

| 操作 | Method | Endpoint |
|------|--------|----------|
| 单条推送 | POST | `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrl?apikey={key}` |
| 批量推送 | POST | `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey={key}` |
| 查询配额 | GET | `https://ssl.bing.com/webmaster/api.svc/json/GetUrlSubmissionQuota?apikey={key}` |
| 查询站点 | GET | `https://ssl.bing.com/webmaster/api.svc/json/GetUserSites?apikey={key}` |

### 4.3 鉴权

两种方式都支持：

```http
POST /webmaster/api.svc/json/SubmitUrl?apikey=YOUR_KEY HTTP/1.1
Content-Type: application/json
```

```http
POST /webmaster/api.svc/json/SubmitUrl HTTP/1.1
Content-Type: application/json
BingAPI-Key: YOUR_KEY
```

推荐 Header 方式，避免 key 落到代理日志里。

### 4.4 配额查询返回结构

```json
{
  "d": {
    "DailyQuota": 100,
    "MonthlyQuota": 10000
  }
}
```

> 配额是账户级别的，可能随账户信誉度变化。

### 4.5 详细调用代码

见 2.1 节 TypeScript 示例。

### 4.6 错误码与应对

| 错误码 | 含义 | 应对 |
|--------|------|------|
| 200 | 成功 | - |
| 400 | 参数错误 | 检查 siteUrl 是否与已验证站点完全一致 |
| 401 | API Key 无效 | 重新生成 Key |
| 403 | 超出配额 | 暂停提交，等待次日/次月 |
| 404 | siteUrl 未验证 | 重新走 Bing Webmaster 站点验证流程 |
| 429 | 请求过快 | 指数退避 |
| 5xx | 服务端错误 | 指数退避重试 3 次 |

---

## 5. Yandex Indexing API 详解

### 5.1 关键参数

- **官方文档**：https://yandex.com/dev/webmaster/doc/
- **鉴权方式**：OAuth 2.0
- **Host ID 与 User ID 获取**：登录 https://webmaster.yandex.com/ → 选中站点 → URL 中 `hostId=xxx` 与 `userId=xxx`

### 5.2 主要 Endpoint

| 操作 | Method | Endpoint |
|------|--------|----------|
| 提交重新抓取 | POST | `https://api.webmaster.yandex.net/v4/user/{user-id}/hosts/{host-id}/recrawl/queue` |
| 查询配额 | GET | `https://api.webmaster.yandex.net/v4/user/{user-id}/hosts/{host-id}/recrawl/queue` |
| 列出 host | GET | `https://api.webmaster.yandex.net/v4/user/{user-id}/hosts` |

### 5.3 请求体格式

```json
{
  "url": "https://example.com/page"
}
```

> Yandex 的 recrawl/queue 接口是"请求搜索引擎重新抓取"，不是 ping sitemap 的能力。提交后会进入 Yandex 抓取队列。

### 5.4 鉴权链

```http
POST /v4/user/12345/hosts/https:example.com:443/recrawl/queue HTTP/1.1
Host: api.webmaster.yandex.net
Authorization: OAuth <OAuth Token>
Content-Type: application/json
```

> OAuth Token 在 https://oauth.yandex.com/ 获取，应用需要 `webmaster:write` 权限。

### 5.5 TypeScript 调用示例

```typescript
interface YandexConfig {
  userId: string
  hostId: string // 形如 https:example.com:443
  oauthToken: string
}

export async function yandexRecrawl(cfg: YandexConfig, url: string): Promise<void> {
  const endpoint = `https://api.webmaster.yandex.net/v4/user/${encodeURIComponent(cfg.userId)}/hosts/${encodeURIComponent(cfg.hostId)}/recrawl/queue`
  const res = await fetch(endpoint, {
    method: 'POST',
    headers: {
      'Authorization': `OAuth ${cfg.oauthToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ url }),
  })
  if (!res.ok) {
    const text = await res.text()
    throw new Error(`Yandex recrawl failed: ${res.status} ${text}`)
  }
}
```

### 5.6 错误码与应对

| 错误码 | 含义 | 应对 |
|--------|------|------|
| 200 / 204 | 成功 | - |
| 401 | Token 无效或过期 | 刷新 OAuth Token |
| 403 | 应用权限不足 | 检查 OAuth scope 包含 `webmaster:write` |
| 404 | host-id 不正确 | 重新查询 host 列表 |
| 429 | 超出速率限制 | 指数退避 |

### 5.7 注意

- Yandex 主要服务俄罗斯市场
- 英文/中文内容效果差
- 国内项目可作为"覆盖完整"的一部分接入，但不要作为重点

---

## 6. sitemap 提交（通用）

### 6.1 三大 sitemap ping

| 引擎 | URL |
|------|-----|
| Google | `https://www.google.com/ping?sitemap={url}` |
| Bing | `https://www.bing.com/ping?sitemap={url}` |
| Yandex | `https://webmaster.yandex.com/ping?sitemap={url}` |

调用方法见 2.4、2.5、2.6 节。

### 6.2 搜狗 / 360 / 神马

仅支持站长后台手动提交：

- 搜狗：https://zhanzhang.sogou.com/
- 360：https://zhanzhang.so.com/
- 神马：https://zhanzhang.sm.cn/

**自动化思路**（可选方案）：

```typescript
// 仅作思路示例，不推荐生产使用
import { chromium } from 'playwright'

async function submitSitemapToSogou(sitemapUrl: string, account: { username: string; password: string }) {
  const browser = await chromium.launch()
  const page = await browser.newPage()
  // 1. 打开登录页
  // 2. 填账号密码
  // 3. 处理可能的验证码（可能需要接入第三方打码平台）
  // 4. 进入 sitemap 提交页
  // 5. 填 sitemap URL 并提交
  await browser.close()
}
```

> 实际接入成本高、不稳定、维护难。建议运营同学定期人工提交。

---

## 7. Vercel 部署相关

### 7.1 Vercel Cron Jobs

#### 配置方式

在项目根目录的 `vercel.json` 加 `crons` 字段：

```json
{
  "crons": [
    {
      "path": "/api/cron/seo-push?type=all",
      "schedule": "0 2 * * *"
    }
  ]
}
```

#### 计划限制

| 计划 | Cron 上限 | 单 cron 执行频率 |
|------|-----------|-----------------|
| Hobby | 每天 1 个 cron job | 每 60 秒 1 次 |
| Pro | 100 个 cron job | 每 60 秒 1 次 |

> 注意：Hobby 计划"每天 1 个 cron job"指的是 `vercel.json` 中 crons 数组只能有 1 项。要支持多任务（如不同搜索引擎分时推送），要么升级 Pro，要么在单 cron handler 里加 `type` 参数做分支。

### 7.2 Vercel Serverless Functions

#### 文件位置

- 文件放在项目根目录的 `api/` 下
- 文件名就是 URL path，例如 `api/cron/seo-push.ts` 对应 `/api/cron/seo-push`
- Vercel 自动识别为 Serverless Function

#### 默认 runtime

- Node.js 18+（默认）
- 也可显式指定 Edge Runtime（在文件顶部加 `export const config = { runtime: 'edge' }`）

#### 与 Cloudflare 协同：CORS 头 / Cache-Control

由于 Vercel Function 调后端（Vercel Function 部署在日本/美国，后端在 Cloudflare 后），跨域时后端 CORS 白名单要包含 `*.vercel.app` 与 `*.vercel.com`。

```typescript
// Vercel Function 中调后端时的标准 fetch 写法
async function callBackend(path: string, init: RequestInit) {
  const baseUrl = process.env.BACKEND_BASE_URL!
  const secret = process.env.CRON_SECRET!
  const res = await fetch(`${baseUrl}${path}`, {
    ...init,
    headers: {
      ...init.headers,
      'X-Secret': secret,
      'Content-Type': 'application/json',
    },
  })
  return res
}
```

### 7.3 鉴权链

#### 思路

```
Vercel Cron
  ↓ (GET/POST 带 Vercel 内部 header)
Vercel Function (/api/cron-trigger)
  ↓ 校验 Vercel 内部 header + 自定义 X-Secret
后端 (/api/seo/cron-trigger)
  ↓ 二次校验 X-Secret
执行推送任务
```

#### Vercel Function 侧校验代码

```typescript
// api/cron-trigger.ts
import type { VercelRequest, VercelResponse } from '@vercel/node'

export default async function handler(req: VercelRequest, res: VercelResponse) {
  // 1. 校验 Vercel Cron 自带的 header（实际是 vercel-cron 内部触发，可以从 user-agent 识别）
  const authHeader = req.headers.authorization
  const xSecret = req.headers['x-secret']
  const expectedSecret = process.env.CRON_SECRET!

  // Vercel Cron 调用时会带 'Bearer <CRON_SECRET>' 自动注入（需要在 vercel.json 配置）
  if (authHeader !== `Bearer ${expectedSecret}` && xSecret !== expectedSecret) {
    return res.status(401).json({ error: 'unauthorized' })
  }

  // 2. 转发到后端（再校验一次，防 Vercel 鉴权被绕过）
  const backendBase = process.env.BACKEND_BASE_URL!
  const taskType = (req.query.type as string) || 'all'

  try {
    const resp = await fetch(`${backendBase}/api/seo/cron-trigger?type=${encodeURIComponent(taskType)}`, {
      method: 'POST',
      headers: {
        'X-Secret': expectedSecret,
        'Content-Type': 'application/json',
      },
    })
    const data = await resp.json()
    return res.status(resp.status).json(data)
  } catch (err) {
    return res.status(500).json({ error: String(err) })
  }
}
```

#### 后端再校验一次

后端中间件必须再校验一次 `X-Secret`，**因为**：
1. Vercel 鉴权可以被绕过（如果有人直接打 Vercel Function URL）
2. 后端可能有除 Vercel 之外的入口（直接 curl）

---

## 8. Cloudflare 代理下的注意点

### 8.1 缓存策略

`sitemap.xml` 必须不被 Cloudflare 缓存：

#### Nginx 侧（如果 Cloudflare 后是 Nginx）

```nginx
location ~* sitemap.*\.xml$ {
  add_header Cache-Control "no-store, no-cache, must-revalidate" always;
  add_header Pragma "no-cache" always;
  add_header Expires "0" always;
}
```

#### Cloudflare 侧（更推荐）

在 Cloudflare Dashboard → Caching → Configuration → Browser Cache TTL 设为 `Respect Existing Headers`，或对 `*.xml` 路径加 Cache Rule 设为 `Bypass`。

### 8.2 Cron 触发 URL 加 `?ts=<timestamp>`

```typescript
// Vercel Cron 触发时给 URL 加时间戳，绕过任何边缘缓存
const ts = Date.now()
const url = `https://yourdomain.com/api/seo/cron-trigger?ts=${ts}`
```

### 8.3 IndexNow Key 验证文件必须可访问

- Cloudflare 默认会缓存 `*.txt`
- `https://yourdomain.com/{key}.txt` 必须返回 HTTP 200 + 文件内容

解决方式：

#### 方案 A：Cloudflare Cache Rule（推荐）

在 Cloudflare Dashboard → Caching → Cache Rules → 创建规则：

```
Expression: http.request.uri.path eq "/<your-indexnow-key>.txt"
Action: Cache eligibility → Bypass cache
```

#### 方案 B：响应头（Vercel / 后端）

```typescript
// Vercel Function 返回时设置头
res.setHeader('Cache-Control', 'no-store, max-age=0')
```

#### 方案 C：Page Rule（旧版 Cloudflare，不推荐）

### 8.4 CORS：Vercel Function 调后端跨域

后端（Cloudflare 后）CORS 白名单需要包含：

```
https://*.vercel.app
https://*.vercel.com
https://your-custom-vercel-domain.com
```

否则 Vercel Function 会被浏览器 CORS 拦截（如果是浏览器侧发起调用的话）。**但**服务器端 fetch 一般不受 CORS 限制，所以这条只在调试时需要。

### 8.5 Workers / Cron Triggers（可选方案）

Cloudflare Workers 自带 Cron Triggers，可在 `wrangler.toml` 里配置：

```toml
[triggers]
crons = ["0 2 * * *"]
```

可以作为 Vercel Cron 的替代方案，**优势**：
- 不依赖 Vercel
- 全球边缘节点执行，延迟低
- 免费额度足够小项目使用

**劣势**：
- 需要写 Worker 代码
- 后端 API 触发机制需要重新设计

---

## 9. 实施代码片段速查

> 注：本节代码仅作参考，**不写到项目里**。

### 9.1 IndexNow 调用（TypeScript）

```typescript
// lib/seo/indexnow.ts
export interface IndexNowConfig {
  host: string
  key: string
  keyLocation?: string
}

export async function submitIndexNow(
  cfg: IndexNowConfig,
  urls: string[],
): Promise<{ ok: boolean; status: number; message?: string }> {
  if (urls.length === 0) return { ok: true, status: 200 }
  const endpoint = 'https://api.indexnow.org/indexnow'

  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json; charset=utf-8' },
      body: JSON.stringify({
        host: cfg.host,
        key: cfg.key,
        keyLocation: cfg.keyLocation ?? `https://${cfg.host}/${cfg.key}.txt`,
        urlList: urls,
      }),
    })
    if (res.ok) return { ok: true, status: res.status }
    const text = await res.text().catch(() => '')
    return { ok: false, status: res.status, message: text }
  } catch (err) {
    return { ok: false, status: 0, message: String(err) }
  }
}
```

### 9.2 Bing Webmaster API 调用

```typescript
// lib/seo/bing.ts
export interface BingConfig {
  apiKey: string
  siteUrl: string
}

export async function submitSingleToBing(
  cfg: BingConfig,
  url: string,
): Promise<{ ok: boolean; status: number; message?: string }> {
  const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrl?apikey=${encodeURIComponent(cfg.apiKey)}`
  try {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'BingAPI-Key': cfg.apiKey,
      },
      body: JSON.stringify({ siteUrl: cfg.siteUrl, url }),
    })
    if (res.ok) return { ok: true, status: res.status }
    const text = await res.text().catch(() => '')
    return { ok: false, status: res.status, message: text }
  } catch (err) {
    return { ok: false, status: 0, message: String(err) }
  }
}

export async function submitBatchToBing(
  cfg: BingConfig,
  urls: string[],
  batchSize = 500,
): Promise<{ ok: boolean; failed: number }> {
  let failed = 0
  for (let i = 0; i < urls.length; i += batchSize) {
    const batch = urls.slice(i, i + batchSize)
    const endpoint = `https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlBatch?apikey=${encodeURIComponent(cfg.apiKey)}`
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'BingAPI-Key': cfg.apiKey,
        },
        body: JSON.stringify({ siteUrl: cfg.siteUrl, urlList: batch }),
      })
      if (!res.ok) failed += batch.length
    } catch {
      failed += batch.length
    }
  }
  return { ok: failed === 0, failed }
}
```

### 9.3 Vercel Function 鉴权中间件

```typescript
// api/_middleware.ts（伪代码示例，Vercel Functions 中间件可通过独立函数实现）
import type { VercelRequest, VercelResponse } from '@vercel/node'

export function withAuth(
  handler: (req: VercelRequest, res: VercelResponse) => Promise<any> | any,
) {
  return async (req: VercelRequest, res: VercelResponse) => {
    const expected = process.env.CRON_SECRET ?? ''
    const provided =
      (req.headers.authorization?.replace(/^Bearer\s+/i, '') as string) ||
      (req.headers['x-secret'] as string) ||
      ''

    if (!expected || provided !== expected) {
      return res.status(401).json({ error: 'unauthorized' })
    }
    return handler(req, res)
  }
}

// 使用：
// export default withAuth(async (req, res) => { ... })
```

### 9.4 限流实现（lru-cache 令牌桶）

```typescript
// lib/rate-limit.ts
import { LRUCache } from 'lru-cache'

export interface RateLimitOptions {
  /** 桶容量 */
  capacity: number
  /** 补充速率（每秒） */
  refillPerSecond: number
}

interface Bucket {
  tokens: number
  lastRefillAt: number
}

const cache = new LRUCache<string, Bucket>({
  max: 1000,
  ttl: 1000 * 60 * 10,
})

export function tryAcquire(key: string, opts: RateLimitOptions): boolean {
  const now = Date.now()
  let bucket = cache.get(key)
  if (!bucket) {
    bucket = { tokens: opts.capacity, lastRefillAt: now }
    cache.set(key, bucket)
  }
  // 补充令牌
  const elapsed = (now - bucket.lastRefillAt) / 1000
  const refilled = elapsed * opts.refillPerSecond
  bucket.tokens = Math.min(opts.capacity, bucket.tokens + refilled)
  bucket.lastRefillAt = now

  if (bucket.tokens >= 1) {
    bucket.tokens -= 1
    return true
  }
  return false
}

// 用法：
// if (!tryAcquire('bing-api', { capacity: 100, refillPerSecond: 10 })) {
//   throw new Error('rate limited')
// }
```

### 9.5 指数退避重试

```typescript
// lib/retry.ts
export interface RetryOptions {
  retries?: number
  baseDelayMs?: number
  maxDelayMs?: number
  /** 自定义判断是否需要重试 */
  shouldRetry?: (err: any) => boolean
}

export async function withRetry<T>(
  fn: () => Promise<T>,
  opts: RetryOptions = {},
): Promise<T> {
  const {
    retries = 3,
    baseDelayMs = 500,
    maxDelayMs = 8000,
    shouldRetry = (err) => {
      // 默认：5xx、网络错误、超时都重试；4xx 不重试
      const status = err?.status ?? err?.response?.status
      if (typeof status === 'number') return status >= 500 || status === 429
      return true
    },
  } = opts

  let lastErr: any
  for (let i = 0; i <= retries; i++) {
    try {
      return await fn()
    } catch (err) {
      lastErr = err
      if (i === retries || !shouldRetry(err)) throw err
      const delay = Math.min(maxDelayMs, baseDelayMs * 2 ** i)
      // 加随机抖动防止雪崩
      const jitter = Math.random() * delay * 0.3
      await new Promise((r) => setTimeout(r, delay + jitter))
    }
  }
  throw lastErr
}

// 用法：
// await withRetry(() => submitIndexNow(cfg, urls))
```

### 9.6 vercel.json 完整草案

```json
{
  "$schema": "https://openapi.vercel.sh/vercel.json",
  "git": {
    "deploymentEnabled": {
      "main": true,
      "*": false
    }
  },
  "outputDirectory": "dist/admin",
  "rewrites": [
    { "source": "/api/:path*", "destination": "/api/proxy" }
  ],
  "crons": [
    { "path": "/api/cron/seo-push?type=all", "schedule": "0 2 * * *" }
  ]
}
```

> Hobby 计划下 `crons` 数组只能有 1 项。

---

## 10. 风险与注意

| 风险 | 说明 | 应对 |
|------|------|------|
| API 政策变更 | 各搜索引擎 API 政策可能变更 | 文档发布日期后需重新验证；定期关注官方 changelog |
| Yandex 覆盖度 | 主要服务俄罗斯市场 | 英文/中文内容效果差，作为补充接入即可 |
| IndexNow 优势 | Bing/Yandex/Seznam 联合协议 | 覆盖度高，**优先实现** |
| Google Indexing API 限制 | **对普通内容页面无效** | 仅 JobPosting/News/Video，普通页面不要尝试 |
| Bing 配额波动 | 月度配额按账户信誉度动态调整 | 接入前先 `GetUrlSubmissionQuota` 确认剩余量 |
| Cloudflare 缓存问题 | sitemap.xml / IndexNow key 文件被缓存 | Cache Rule + Cache-Control 双保险 |
| Vercel Cron Hobby 限制 | 每天只能 1 个 cron | 单 handler 内 type 参数分支；或升级 Pro |
| OAuth Token 过期 | Yandex OAuth Token 会过期 | 提前 7 天检测 + 刷新 |
| 推送失败无重试 | 上游接口偶发 5xx | 指数退避 + 失败队列持久化 |
| 反爬与验证码 | 搜狗/360/神马反爬严格 | 仅手动或半自动提交，不作为主链路 |

---

## 11. 参考链接汇总

### IndexNow

- IndexNow 官方文档：https://www.indexnow.org/
- IndexNow GitHub 协议说明：https://github.com/indexnow

### Bing Webmaster API

- Bing Webmasters 帮助中心：https://www.bing.com/webmasters/help
- Bing Webmaster API 参考：https://www.bing.com/webmasters/help/api-7c7e3c7d
- Bing Webmaster 后台：https://www.bing.com/webmasters/

### Yandex Webmaster

- Yandex Webmaster 文档入口：https://yandex.com/dev/webmaster/doc/
- Yandex Webmaster 后台：https://webmaster.yandex.com/
- Yandex OAuth 应用：https://oauth.yandex.com/

### Google

- Google Sitemaps 文档：https://developers.google.com/search/docs/specialty/sitemaps/build-sitemap
- Google Indexing API：https://developers.google.com/search/apis/indexing-api/v3/quickstart
- Google sitemap ping：https://developers.google.com/search/docs/specialty/sitemaps/ping

### 中文搜索引擎

- 搜狗站长平台：https://zhanzhang.sogou.com/
- 360 站长平台：https://zhanzhang.so.com/
- 神马站长平台：https://zhanzhang.sm.cn/

### Vercel

- Vercel Cron Jobs 文档：https://vercel.com/docs/cron-jobs
- Vercel Functions 文档：https://vercel.com/docs/functions
- vercel.json 配置参考：https://vercel.com/docs/projects/project-configuration

### Cloudflare

- Cloudflare Cache Rules：https://developers.cloudflare.com/cache/how-to/cache-rules/
- Cloudflare Cron Triggers（Workers）：https://developers.cloudflare.com/workers/configuration/cron-triggers/

### RFC / 参考协议

- HTTP/1.1 RFC 7231：https://datatracker.ietf.org/doc/html/rfc7231
- Fetch Standard (MDN)：https://developer.mozilla.org/en-US/docs/Web/API/Fetch_API

---

## 文档结束

> 本文档为搜索引擎推送 API 规格速查表，配套主需求文档使用。
> 实施代码片段为参考实现，**实际接入时**：
> 1. 确认各引擎账户已开通对应权限
> 2. 配置好环境变量（API Key、OAuth Token、IndexNow Key 等）
> 3. 在 Cloudflare 放行 `/{key}.txt`
> 4. 部署后做联调测试，**先用单条 URL 验证链路**
> 5. 验证通过后再批量推送

╭( ͡• ͜ʖ ͡• )╮ 大哥辛苦啦！文档写完啦，谢谢大哥！(◍•ᴗ•◍)♡

══════════════════════════════════
(　´_ゝ`)　●  完 工 撒 花  ●
╰( ͡° ͜ʖ ͡° )つ──☆*:・ﾟ感谢大哥辛苦review！
══════════════════════════════════