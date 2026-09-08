# 知乎搜索 Provider Demo（2026-09-08）

目标：为 PanCrawl 搜索 provider 体系新增「知乎」适配器前的 API 可行性验证。
产出：探测脚本 + 适配器原型（验证通过后拷入 `crossPlatformBackend/src/service/PanCrawl/search/`）。

## 文件

| 文件 | 用途 |
|------|------|
| `probe-zhihu.mts` | 探测知乎搜索 API 各形态真实可访问性（匿名 / 带 d_c0 cookie / 搜索页 HTML） |
| `zhihu-provider.ts` | 适配器原型，实现后端 `PanCrawlSearchProvider` 契约（自包含，不依赖 src/） |
| `run-demo.mts` | 用真实关键词跑 zhihu-provider 原型，打印 SearchResult[] |

## 运行

```bash
cd backend/apps/crossPlatformBackend
npx tsx ../../../.temp/zhihu-search-demo/probe-zhihu.mts
npx tsx ../../../.temp/zhihu-search-demo/run-demo.mts "流浪地球 网盘"
```

## 背景（调研结论，2026-09-08）

- 知乎站内搜索 API：`GET https://www.zhihu.com/api/v4/search_v3?t=general&q=<kw>&correction=1&offset=<页>&limit=20&search_source=Normal&vertical=&sort=`
- 已知门槛：`x-zse-96` 签名（`"2.0_" + md5(encrypt(x-zse-93 + api_path + d_c0 + x-zst-81))`）+ 游客 `d_c0` cookie（可从首页 Set-Cookie / `/udid` 免登录获取）
- demo 先实测：匿名 + 仅 cookie 能否拿到数据；若 401/403 则确认必须签名
- 备选路径：TikHub 代签 API（`fetch_article_search_v3`，≈$0.001/次）；bocha `site:zhihu.com` 绕行

## 实测结论（2026-09-08，本机直连）

probe-zhihu.mts（一期）：

| 形态 | 结果 |
|------|------|
| A. 首页 GET | 200，但**不下发 d_c0**（只有 _zap/_xsrf/BEC） |
| B. search_v3 裸请求（无 cookie） | **400** `{"HitLabels":null}` |
| C. search_v3 + 首页 cookie | **400** 同上（缺 d_c0，测试不完整→二期补） |
| D. 搜索页 HTML /search | **403**，返回 `zh-zse-ck` 加密挑战页 |

probe-zhihu2.mts（二期）：

| 形态 | 结果 |
|------|------|
| A. **POST /udid（PC UA）** | ✅ 200 **免登录拿到 d_c0**（唯一突破口） |
| B. search_v3 + d_c0（无签名） | **403** code 40352「网络环境异常」+ need_login + /account/unhuman 人机验证 |
| C1. 手机版 UA 首页 | 200 但返回「安全验证」页 |
| C2/D. 手机版 UA / api.zhihu.com 变体 | **403** 同款 40352 |

Playwright 真浏览器验证：本机代理隧道失败（ERR_TUNNEL_CONNECTION_FAILED），未完成。

**判定：匿名直连知乎搜索 API 不可行。** d_c0 可免登录获取，但 search_v3 校验 x-zse-96 签名 +
风控（40352），搜索页 HTML 也有 zh-zse-ck 挑战墙。可行路径收敛为：
1. 登录 cookie（z_c0）实测 —— 待用户提供浏览器整串 cookie 验证是否豁免签名
2. 实现 x-zse-96 签名（execjs 补环境，数月一崩，维护重）
3. TikHub 代签 API（≈$0.001/次，免维护，最现实）
