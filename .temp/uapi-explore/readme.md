# UAPI（uapis.cn）使用梳理

> 目的：项目对 uapi 的使用方式可能与接口真实能力不匹配（2026-09-08 用户指出"uapi 的使用方法不对"）。
> 本目录用请求实验梳理清楚 uapi 的真实接口行为，为修正 `uapiProvider.ts` 提供依据。

## 目录内容

| 文件 | 用途 |
|------|------|
| `readme.md` | 本概述：接口能力、参数、实测结论 |
| `find-apikey.mts` | 从 cron_config 表读出 uapi provider 配置（apiKey 打码），确认配置结构 |
| `request-engines.mts` | 请求 `GET /api/v1/search/engines`，拉取搜索引擎元信息（免费接口） |
| `verify-params.mts` | 小消耗实验：验证 page 翻页 / 独立 site 参数 / fetch_full 的真实行为 |
| `retest-inline-site.mts` | 复核实验：复刻项目真实参数（limit=50 + query 内嵌 site:）确认 500 是否偶发 |

## 项目当前的 uapi 配置（2026-09-08 查库）

- `cron_config` 表 `pan_crawl_default_provider` = `uapi_1788318587876`（**默认 provider 就是 uapi**）
- provider 配置（`pan_crawl_search_providers`）：

```json
{
  "id": "uapi_1788318587876",
  "type": "uapi",
  "isEnabled": true,
  "config": {
    "apiKey": "<45位>",
    "limit": 50,
    "timeoutMs": 20000,
    "siteFilters": ["bt.sosoba.org", "suenen.com", "aliyunpanba.com"]
  }
}
```

- 鉴权方式：`Authorization: Bearer <apiKey>`（header 携带；旧 body 方式会被识别为访客 40 次/天）

## GET /api/v1/search/engines 返回（2026-09-08 实测，免费接口，Bearer 鉴权）

```json
{
  "engine": {
    "name": "uapi-search",
    "display_name": "UAPI Pro Search",
    "version": "2.2",
    "description": "UAPI Pro 分级实时搜索引擎，按主通道到备用通道顺序执行并统一返回结果",
    "features": [
      "分级顺序搜索", "实时网页搜索", "统一结果映射",
      "语义与启发式混合排序", "主通道与备用通道自动切换",
      "站内搜索 (site:)", "文件类型过滤 (filetype:)",
      "分页浏览", "按时间排序", "时间范围过滤"
    ]
  },
  "limits": { "default": 10, "max": 100 },
  "supported_parameters": [
    "query (必需) - 搜索查询",
    "limit (可选) - 返回条数，默认10，最大100",
    "page (可选) - 页码，默认1",
    "site (可选) - 站内搜索，例如：github.com",
    "filetype (可选) - 文件类型，例如：pdf",
    "fetch_full (可选) - 是否获取完整正文",
    "timeout_ms (可选) - 当前会被忽略，统一按20秒超时处理",
    "sort (可选) - relevance(相关性,默认) / date(时间)",
    "time_range (可选) - day / week / month / year"
  ]
}
```

## 项目当前用法 vs 接口能力的差异点（待实测确认）

| # | 项目当前用法（uapiProvider.ts） | 接口能力 | 疑点 |
|---|-------------------------------|---------|------|
| 1 | 站内搜索把 `site:域名` **拼进 query**（`${query} site:${domain}`） | 有**独立 `site` 参数** | query 内嵌 `site:` 语法是否被识别？不识别则站内搜索实际失效 |
| 2 | 传 `page` 翻页（1~20 页实测） | 宣称支持"分页浏览" | 2026-09-08 实测 20 页返回重复结果（每页前 3 条完全相同），翻页疑似无效 |
| 3 | 只用 title/url/snippet，正文靠自研 pageLinkHarvester 二次抓取 | 有 **`fetch_full` 直接返回完整正文** | 若有效可替代自研抓取（当初删掉的 tomarkdown 付费线的免费替代） |
| 4 | POST `{query, limit, page}` 到 `/api/v1/search/aggregate` | 文档仅列参数，未区分 endpoint | aggregate 与 engines 描述的参数集是否一致待验证 |

## 实测结论（2026-09-08，verify-params.mts + retest-inline-site.mts）

| # | 疑点 | 实测结果 | 判定 |
|---|------|---------|------|
| 1 | page 翻页 | `page=1` 与 `page=2` 返回**完全相同**的 25 条（连顺序都一样）；昨日任务 20 页每页重复与此吻合 | ❌ **翻页无效**，引擎文档"分页浏览"特性对 aggregate 接口不生效；结果池上限约 20~25 条 |
| 2 | site 语法 | query 内嵌 `site:域名`（复刻项目参数 limit=50）→ HTTP 200 且域名锁定正确；**偶发 HTTP 500**（主通道抖动）。独立 `site` 参数 → HTTP 200 且域名锁定 | ✅ 项目当前用法**基本可用**；独立 `site` 参数更正规，但收益不大 |
| 3 | fetch_full | `fetch_full: true` 时每条结果多 `full_content` 字段（实测 5763 字符 markdown 正文，含页面标题+正文） | ✅ **有效**——免费的二级解析能力，可替代已删除的 tomarkdown 付费线 |
| 4 | limit 参数 | `limit:5` 返回 25 条；`limit:50` 返回 20 条 | ⚠️ **limit 形同虚设**，返回条数由引擎结果池决定，不受该参数控制 |

### 附带发现

- 普通聚合搜索"从零开始的异世界生活"（不带 site）返回的全是**小说/资讯站**（起点、知乎、潇湘书院、豆瓣图书）——该 IP 是轻小说，裸词搜索不会命中网盘资源帖；`searchSuffix`（网盘关键词后缀）对结果相关性至关重要
- 昨日/今日任务走的是 siteFilters 站内模式（bt.sosoba.org / suenen.com），站内确实没有"从零"的资源帖，返回的全是站内其他影片的热门帖——**0 入库的根因是站内无货，不是接口调用错误**
- `GET /api/v1/search/engines` 为免费接口；`POST /api/v1/search/aggregate` 消耗配额（429 = 当日额度耗尽，次日 0 点重置）
- `timeout_ms` 参数文档自述"当前会被忽略，统一按 20 秒超时处理"

### 对项目改造的启示（2026-09-08 已实施 fetch_full）

1. ~~pageLimit > 1 无意义~~：uapi 翻页无效已实锤（默认 pageLimit 已改 20 但实测无效，建议回退待拍板）
2. **✅ 已实施：`fetch_full: true`**（2026-09-08）：
   - `uapiProvider.ts`：请求体加 `fetch_full: true`；`full_content` 塞入 `SearchResult.pageHtml`；客户端超时下限放宽到 45s（fetch_full 服务端抓正文慢，实测波动 6s~20s+，20s 默认值会掐掉 suenen 通道）
   - `pageLinkHarvester.ts`：已带 `pageHtml` 的结果跳过二次抓页直接透传（省每关键词最多 6 次页面 fetch）
   - `types.ts`：`pageHtml` 注释更新（provider 可预填）
   - 端到端验证：任务 `a7e59ced` extractedCount=1（full_content 正文提链成功，去重正确拦截旧链接）
   - **关于"是否完整/要不要二次处理"**：full_content 不是完整 HTML，是服务端提取的正文 markdown（约为原页 1/10，YAML 头 + 正文 + 相关帖链接）；无需 cheerio 二次解析，URL 明文可直接正则提链（extractPanLinks 自带 stripMarkdownUrlTail 清洗 markdown 残渣）；实测盘链与原始 HTML 对比零遗漏
3. **siteFilters 站点池是产出瓶颈**：3 个站内无"从零"资源就是搜不到；扩大站点池或部分流量走普通聚合搜索（带网盘后缀）更有效
