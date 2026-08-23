# SEO 主动推送 URL 索引功能需求

> 日期：2026-06-23
> 作者：AI（CC）
> 状态：草稿
> 关联文档：SEO推送引擎API规格参考.md（待补）/ 后续将出设计文档

---

## 1. 背景

`front-and-behind` 是一个面向 C 端消费者的**智能简历制作平台**（Vue 3 SPA + Koa 后端的 Monorepo），前端通过 **Vercel** 部署并走 **Cloudflare** 代理，后端 Koa + Sequelize 已部署在公网。当前项目最大的 SEO 隐患是：**前端是纯 SPA，搜索引擎爬虫抓不到任何真实内容**，导致自然搜索流量几乎为零。

业务侧已经反馈：竞品（如 Resume.io、Canva 简历模板）通过 Google/Bing/Yandex 长期获取"免费简历模板"相关的长尾搜索流量，而我们平台的简历模板页、公开作品页、落地页（landing / welcome / home）在搜索引擎结果页（SERP）几乎不可见。海外市场未做百度收录（域名未备案），但 Google Indexing API 现阶段只支持 JobPosting / News / Video 三类资源，普通简历模板页无法使用，因此本次不走 Google Indexing 通道，转而走 **Google Search Console sitemap 提交 + Bing + IndexNow + Yandex** 的多通道组合方案。

痛点归纳：

1. **SPA 内容不可索引**：Vercel SPA 默认是 CSR 壳，爬虫只能拿到根 `<div id="app"></div>`，看不到简历模板内容（Vite 配置见 `file:///Z:/utils/frontApps/apps/admin/vite.config.ts`）。
2. **sitemap 仍为静态**：当前 `frontApps/apps/admin/vite.config.ts:76-176` 只生成 robots/sitemap 静态文件，**不会随后端新增的公开简历/模板动态更新**，新内容需要重新构建才能被发现。
3. **多搜索引擎支持缺失**：除 sitemap ping 之外，没有 Bing Webmaster、IndexNow、Yandex 的主动推送通道，新页面收录依赖爬虫自然抓取，平均 1-3 周延迟。
4. **无监控无日志**：当前没有任何推送成功率、失败原因、推送时延的可观测性，问题暴露靠"用户反馈"。

## 2. 目标

可衡量的目标：

1. **收录速度**：新发布的公开简历/模板页面，从"上线"到"被至少 1 个搜索引擎收录"的 P50 时间从当前的 **7-21 天** 缩短到 **48 小时** 以内。
2. **推送成功率**：IndexNow / Bing / Yandex 三通道的 API 调用成功率 ≥ **95%**（按日维度统计），失败可在飞书告警收到。
3. **可视化运营**：管理员在后台「SEO 推送」页面**一键查看最近 30 天推送日志**、**手动补推**、**管理待推送 URL 列表**，不需要登录服务器或写脚本。

## 3. 范围

### 3.1 包含

- 前端预渲染（landing / home / welcome 等关键着陆页）
- 前端 `useSeoMeta` composable + `index.html` 完整 meta + `public/robots.txt`
- 后端新增 **SEO 模块**（schema / repository / service / controller / router）
- 4 个推送引擎封装：**Google Search Console sitemap 提交** / **Bing Webmaster API** / **IndexNow** / **Yandex Webmaster API**
- 后端**动态 sitemap.xml 生成接口**
- Vercel Cron Job + Vercel Serverless Function 转发到后端触发定时推送
- SSG（build 阶段）生成**公开简历详情页**静态文件
- 管理后台「SEO 推送」页面 + URL 列表管理
- 飞书/Sentry 告警通道
- SEO 推送日志表 + URL 列表表

### 3.2 不包含

- **百度站长平台**：域名未备案（业务在海外），百度 sitemap 提交/主动推送均强制备案，**明确跳过**。
- **Google Indexing API**：仅支持 JobPosting / News / Video 三类，普通简历模板页不可用，**明确跳过**。
- 公开简历详情页的**实时动态化**（如"在线预览"渲染）：本期只做 build 阶段 SSG，不做 ISR/SSR 实时拉取。
- 多语言（i18n）URL 自动注入 sitemap：本期先用单语言上线，i18n 留作后续。
- 推送配额智能调度（如自动按通道配额分配 URL）：本期每个 cron 全量推，后续再优化。

### 3.3 后续（防止 scope creep）

- 百度（备案后接入）
- Google Indexing API（JobPosting 类型简历上线后再评估）
- 多语言 sitemap（hreflang）
- 搜索引擎收录状态实时查询（Bing / GSC 均提供 URL Inspection API）
- 推送失败自动重试退避策略
- 按引擎配额智能调度推送

## 4. 用户故事

### 用户故事 1 — 平台运营 / SEO 负责人

```
作为 平台运营 / SEO 负责人
我想要 在管理后台看到所有可被搜索引擎收录的 URL，并能一键手动推送到 Bing / IndexNow / Yandex
以便 紧急上新页面时（如热门模板）能立刻触发搜索引擎抓取，不必等爬虫自然发现
```

### 用户故事 2 — 平台管理员

```
作为 平台管理员
我想要 每天定时（Vercel Cron）自动把新增的公开简历/模板 URL 推送到所有搜索引擎，并在推送失败时收到飞书告警
以便 长期稳定地维护 SEO 收录率，不需要每天手动操作
```

### 用户故事 3 — 终端 C 端用户

```
作为 想找"免费简历模板"的 C 端用户
我想要 在 Google / Bing / Yandex 搜索 "AI 简历模板"、"在线简历制作" 时能直接看到平台页面的快照
以便 快速进入平台生成简历，而不需要先在社交媒体上找入口
```

### 用户故事 4 — 后端开发 / 运维

```
作为 后端开发 / 运维
我想要 看到 SEO 推送的完整日志（哪个引擎、推了几条、成功几条、失败原因、耗时多久）
以便 排查推送失败问题，定位是引擎 API 故障还是我们 URL 列表生成逻辑出错
```

## 5. UI/UX

### 5.1 关键页面：管理后台「SEO 推送」

- **路径**：`file:///Z:/utils/frontApps/apps/admin/src/views/seeting/seo/index.tsx`
- **样式**：`file:///Z:/utils/frontApps/apps/admin/src/views/seeting/seo/index.scss`
- 遵循 `AGENTS.md` 规范：组件文件夹 `seo/` 包含 `index.tsx` + `index.scss`，样式单独文件，不写在 `.tsx` 中。

#### 5.1.1 页面结构

```
┌──────────────────────────────────────────────────────────┐
│  SEO 推送管理                                          │
├──────────────────────────────────────────────────────────┤
│  [推送 Bing]  [推送 IndexNow]  [推送 Yandex]            │
│  [推送 GSC sitemap]  [一键推送全部]                      │
├──────────────────────────────────────────────────────────┤
│  [Tab1: 推送日志]  [Tab2: URL 列表管理]                  │
├──────────────────────────────────────────────────────────┤
│  推送日志 Tab：                                          │
│    - useSearchTable 列表（trigger / engine / counts /  │
│      duration / createdAt）                              │
│    - 失败行高亮，hover 显示 error_msg                    │
├──────────────────────────────────────────────────────────┤
│  URL 列表管理 Tab：                                      │
│    - useTableAction 表格（url / type / source /         │
│      is_active / last_pushed_at）                        │
│    - 「新增 URL」「编辑」「启用/停用」「立即推送此条」   │
└──────────────────────────────────────────────────────────┘
```

#### 5.1.2 关键交互

| 元素 | 行为 |
|------|------|
| 4 个引擎独立按钮 | 调 `POST /api/seo/push`，loading 态用 `Button.loading`，成功后 `successMsg: 'Bing 推送完成'`，失败 `reqToast({ showSuccess: false, errorMsg: 'Bing 推送失败' })` |
| 一键推送全部 | 顺序调 4 个引擎，每个独立 loading + 独立 toast，最后弹汇总 Modal 显示成功/失败条数 |
| Tab 切换 | URL params `?tab=log\|url`，刷新保留状态 |
| URL 列表「立即推送」 | 选中单条 URL 调 `/api/seo/push`，body 携带 `urls: [singleUrl]` |
| 失败重试 | 日志列表每行右侧「重试」按钮，重新触发该日志对应 URL 列表的推送 |

#### 5.1.3 边界状态视觉

| 状态 | 视觉处理 |
|------|---------|
| 空数据 | 表格显示"暂无推送日志，点击上方按钮立即推送"占位插画 |
| 加载中 | 表格 `loading` 态用骨架屏（参考 `@pkg/ui` 的 Skeleton） |
| 加载失败 | 表格上方红色 Alert："日志加载失败，点击重试"，按钮调 `useSearchTable.refresh()` |
| 推送进行中 | 按钮变为 loading 图标 + 文字"推送中..."，禁用再次点击 |
| 推送全部完成 | 弹 Modal，顶部一行汇总："成功 4 / 失败 0 / 总耗时 12.3s"，下方按引擎分行明细 |
| 部分失败 | Modal 顶部红色提示，按钮「导出失败明细」可下载 JSON |
| 网络超时 | `reqToast` errorMsg: '推送超时，请检查网络或稍后重试' |

### 5.2 配色与样式约定

- 全部使用 `--ice-color-*` CSS 变量，**禁止** 硬编码十六进制颜色
- 失败行背景 `rgba(var(--ice-color-error), 0.08)`
- 成功行 hover 背景 `rgba(var(--ice-color-primary), 0.06)`
- 间距使用 `@pkg/styles` 的 spacing token

### 5.3 用户视角的"前/后"对比（落地页 SEO 可见性）

**Before**：访问 `https://yourdomain.com/landing` 后，view-source 只能看到 `<div id="app"></div>`。

**After**：view-source 看到完整标题、meta description、Open Graph 标签、关键文案与 `<a href="/resume/123">` 链接（来自 SSG 预渲染 + `useSeoMeta`）。

## 6. API 契约

> 统一响应格式：`{ code, success, msg, data }`，错误 `code` 非 0。列表接口 `data` 含 `records / total / current / size`（参考 `skills/backend-response-contract`）。

### 6.1 `POST /api/seo/push` — 主动推送

- **鉴权**：Header `Authorization: Bearer <JWT>` + `Blade-Auth: <JWT>`（与 admin 业务统一双 Token 机制）
- **请求体**：

```json
{
  "engine": "bing",
  "urls": [
    "https://yourdomain.com/landing",
    "https://yourdomain.com/resume/123"
  ],
  "triggerType": "manual"
}
```

- **响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "推送完成",
  "data": {
    "logId": 10086,
    "engine": "bing",
    "urlCount": 2,
    "successCount": 2,
    "failCount": 0,
    "durationMs": 1234,
    "errors": []
  }
}
```

- **错误码**：

| code | msg | 含义 |
|------|-----|------|
| 40001 | 引擎类型不支持 | engine 字段错误 |
| 40002 | URL 列表为空 | urls 数组为空 |
| 40003 | URL 格式非法 | 单条 URL 不符合 `https://domain/path` 格式 |
| 40004 | URL 数量超限 | 单次最多 100 条 |
| 40101 | 未登录 | JWT 缺失或失效 |
| 40301 | 无权限 | 非 admin/SEO 角色 |
| 50001 | 引擎 API 调用失败 | 上游搜索引擎报错，msg 含原始 error |
| 50002 | 引擎配置缺失 | 后端 env 中未配置对应 API Key |

### 6.2 `GET /api/seo/sitemap.xml` — 动态 sitemap

- **鉴权**：无需鉴权（公网开放）
- **响应头**：`Content-Type: application/xml; charset=utf-8` + `Cache-Control: no-store`（避免 Cloudflare 缓存）
- **响应体**（XML）：

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://yourdomain.com/landing</loc>
    <lastmod>2026-06-23T08:00:00.000Z</lastmod>
    <changefreq>daily</changefreq>
    <priority>1.0</priority>
  </url>
  <url>
    <loc>https://yourdomain.com/resume/123</loc>
    <lastmod>2026-06-22T15:30:00.000Z</lastmod>
    <changefreq>weekly</changefreq>
    <priority>0.8</priority>
  </url>
</urlset>
```

### 6.3 `GET /api/seo/public-urls` — 列出所有可被收录的 URL

- **鉴权**：无需鉴权（**给前端 SSG 用**，需在 build 时由 Vercel Function 调用，避免公网暴露内部 URL 拼接规则）
- **实际鉴权**：Header `X-Build-Token: <SEO_BUILD_SECRET>`（与 `SEO_PUSH_SECRET` 区分）
- **响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "ok",
  "data": {
    "records": [
      {
        "url": "https://yourdomain.com/resume/123",
        "type": "dynamic",
        "source": "resume_public",
        "lastmod": "2026-06-22T15:30:00.000Z"
      }
    ],
    "total": 256,
    "current": 1,
    "size": 1000
  }
}
```

### 6.4 `GET /api/seo/cron-trigger` — Vercel Cron 入口

- **鉴权**：Header `X-Cron-Secret: <SEO_PUSH_SECRET>`（与 Vercel env 对齐）
- **响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "cron 推送完成",
  "data": {
    "totalUrls": 256,
    "engines": [
      { "engine": "google_sitemap", "ok": 1, "fail": 0, "durationMs": 234 },
      { "engine": "bing", "ok": 256, "fail": 0, "durationMs": 4521 },
      { "engine": "indexnow", "ok": 256, "fail": 2, "durationMs": 8901 },
      { "engine": "yandex", "ok": 256, "fail": 0, "durationMs": 3210 }
    ],
    "durationMs": 17866
  }
}
```

- **错误码**：

| code | msg | 含义 |
|------|-----|------|
| 40302 | Cron 鉴权失败 | X-Cron-Secret 缺失或不匹配 |
| 50003 | 推送过程中部分引擎失败 | 见 data.engines[].fail |

### 6.5 `GET /api/seo/log` — 推送日志（用 useSearchTable）

- **鉴权**：双 Token
- **请求**：

```
GET /api/seo/log?current=1&size=20&engine=bing&triggerType=manual&startDate=2026-06-01&endDate=2026-06-23
```

- **响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "ok",
  "data": {
    "records": [
      {
        "id": 10086,
        "triggerType": "manual",
        "engine": "bing",
        "urlCount": 2,
        "successCount": 2,
        "failCount": 0,
        "errorMsg": null,
        "durationMs": 1234,
        "createdAt": "2026-06-23T10:30:00.000Z"
      }
    ],
    "total": 124,
    "current": 1,
    "size": 20
  }
}
```

### 6.6 `POST /api/seo/url-list` — 增删 URL（管理后台）

- **鉴权**：双 Token + admin 角色
- **新增请求**：

```json
{
  "action": "create",
  "url": "https://yourdomain.com/new-page",
  "type": "static",
  "source": "hardcoded",
  "isActive": true
}
```

- **更新请求**：

```json
{
  "action": "update",
  "id": 12,
  "isActive": false
}
```

- **删除请求**：

```json
{
  "action": "delete",
  "id": 12
}
```

- **响应**：

```json
{
  "code": 0,
  "success": true,
  "msg": "操作成功",
  "data": { "id": 12 }
}
```

- **错误码**：

| code | msg | 含义 |
|------|-----|------|
| 40005 | URL 已存在 | 唯一约束冲突 |
| 40006 | URL 格式非法 | 不符合域名规范 |
| 40007 | 操作类型不支持 | action 字段错误 |
| 40401 | URL 记录不存在 | 删除/更新时 id 找不到 |

## 7. 数据模型

新增两张表，SQL 如下：

```sql
-- 推送日志表
CREATE TABLE seo_push_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  trigger_type ENUM('cron', 'manual', 'content_change') NOT NULL COMMENT '触发类型：定时/手动/内容变更',
  engine ENUM('bing', 'indexnow', 'yandex', 'google_sitemap') NOT NULL COMMENT '推送引擎',
  url_count INT NOT NULL DEFAULT 0 COMMENT '本次推送 URL 总数',
  success_count INT NOT NULL DEFAULT 0 COMMENT '成功数',
  fail_count INT NOT NULL DEFAULT 0 COMMENT '失败数',
  url_list TEXT COMMENT 'JSON 数组，存本次推送的 URL 列表（最多 100 条）',
  error_msg TEXT COMMENT '失败时的错误信息（多条用 \n 分隔）',
  duration_ms INT COMMENT '本次推送耗时（毫秒）',
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  INDEX idx_engine_created (engine, createdAt),
  INDEX idx_trigger_created (trigger_type, createdAt)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='SEO 推送日志';

-- URL 列表表
CREATE TABLE seo_url_list (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  url VARCHAR(500) NOT NULL UNIQUE COMMENT '完整 URL',
  type ENUM('static', 'dynamic') NOT NULL COMMENT '静态页/动态页',
  source VARCHAR(50) NOT NULL COMMENT '来源：hardcoded / system_page / resume_public / template_public',
  is_active TINYINT DEFAULT 1 COMMENT '是否启用：1启用 0停用',
  last_pushed_at DATETIME COMMENT '最近一次推送时间',
  createdAt DATETIME DEFAULT CURRENT_TIMESTAMP COMMENT '创建时间',
  updatedAt DATETIME DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP COMMENT '更新时间',
  INDEX idx_source_active (source, is_active),
  INDEX idx_last_pushed (last_pushed_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COMMENT='可被搜索引擎收录的 URL 列表';
```

### 7.1 字段约束说明

- `seo_push_log.url_list`：存 JSON 数组字符串（如 `'["https://..."]'`），单条日志最多 100 条 URL，超出截断。
- `seo_url_list.source` 取值：
  - `hardcoded`：代码里硬编码的核心页（landing/home/welcome）
  - `system_page`：后端 `system_page` 表里 is_public=1 的页面
  - `resume_public`：后端 `resume` 表里 is_public=1 的公开简历
  - `template_public`：后端 `template` 表里 is_public=1 的模板
- `seo_url_list.last_pushed_at`：每次 cron 或 manual 推送成功后更新。

### 7.2 关联关系

- 本期两张表**无外键关联**（解耦设计，日志是流水，URL 列表可能被删除）。
- `seo_push_log` 与 `seo_url_list` 的关联通过 `url_list` 字段中的 URL 字符串软关联。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| URL 列表为空（首次部署） | cron 触发时跳过推送，记录日志 `url_count=0, success_count=0, fail_count=0`，不发告警 |
| 单条 URL 格式非法 | 跳过该条，记录到 `error_msg`，不影响其他 URL 推送 |
| 引擎 API Key 缺失 | cron 启动时检测 env，缺失则跳过该引擎并飞书告警"引擎 X 配置缺失" |
| 引擎 API 限流（如 IndexNow 10/秒） | 后端内置 `p-queue` 限流器，超过排队等待；3 次重试后失败计入 `fail_count` |
| 引擎 API 返回 5xx | 退避重试 3 次（间隔 1s/3s/9s），最终失败计入 `fail_count` 并飞书告警 |
| 引擎 API 返回 4xx（如 URL 已被收录返回 429） | 不重试，计入 `fail_count`，error_msg 记录原始响应 |
| Vercel Cron 触发失败（网络问题） | Vercel Function 内捕获，调用飞书告警"cron 推送失败"，不抛 5xx（避免 Vercel 反复重试） |
| Cloudflare 缓存 cron 响应 | cron URL 加 `?ts=<timestamp>`，避免命中缓存 |
| Cloudflare 缓存 sitemap | sitemap 响应头 `Cache-Control: no-store` + Vercel 端也加 |
| 后端 DB 连接失败 | cron Function 整体失败，飞书告警，返回 500，Vercel 自动重试 1 次 |
| 管理后台手动推送时网络超时 | `reqToast({ showSuccess: false, errorMsg: '推送超时，请稍后重试' })` |
| 管理后台 URL 列表为空 | Tab 显示空态插画 + 「去添加 URL」按钮，弹 Modal 引导填写 |
| 管理员删除正在被 cron 引用的 URL | 软删除（`is_active=0`），下次 cron 自动跳过；30 天后清理任务物理删除 |
| 公开简历被用户设为私密 | 后端 `system_page` / `resume` 状态变更事件触发 `seo_url_list.is_active=0`，推送时自动跳过 |
| 搜索引擎收录状态查询失败（GSC URL Inspection） | 本期不实现，留作后续 |
| 同一 URL 短时间内重复推送 | 不做去重，搜索引擎自身会处理（IndexNow 是幂等的） |
| Vercel Cron 频率超过套餐限制 | 免费版每天最多 2 次 cron（已规划：每天 1 次 08:00 UTC），如需更高频率升级 Pro |

## 9. 风险

### 9.1 技术风险

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| Vite SPA 预渲染构建时间长 | build 时间从 30s → 5min+，影响 CI/CD | 仅预渲染核心着陆页（landing/home/welcome 3 个），其他页保持 SPA |
| SSG build 阶段拉后端 URL 列表，后端故障导致 build 失败 | 部署失败 | SSG 步骤 catch 异常后使用上次成功构建的 URL 列表兜底（CI cache） |
| 后端 Koa 进程被 kill 导致 cron 推送失败 | 当日所有 URL 未推送 | Vercel Function 内做健康检查，连续 3 天失败飞书告警 |
| Sequelize 大表查询慢 | seo_push_log 日积月累变慢 | 按月分区（PARTITION BY RANGE），历史数据归档到冷库 |

### 9.2 业务风险

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| 百度强制备案，无法收录 | 损失国内搜索流量 | 文档明确告知不做；海外业务为主；后续备案后接入 |
| Google Indexing API 仅支持 JobPosting | 普通页面无法走 Google Indexing 实时通道 | 走 GSC sitemap 提交兜底；长期观察 JobPosting 类型简历上线 |
| 推送频率过高被搜索引擎视为 spam | 域名被降权 | 严格遵守各引擎文档的速率限制（IndexNow 10/秒、Bing 100-500/天） |
| 推送错误 URL（含敏感数据） | 公网泄露 | 后端 `push` 接口对 URL 列表做白名单校验（必须是 `yourdomain.com` 子域） |

### 9.3 兼容性风险

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| 旧 robots.txt / sitemap 被覆盖 | 已收录的 URL 列表丢失 | 迁移前备份 `public/robots.txt`，新 sitemap 兼容旧 URL |
| 已有 `frontApps/apps/admin/vite.config.ts:76-176` 静态生成逻辑需要重构 | 改动面较大 | Phase 1 重构时保留向后兼容（旧的静态 sitemap 文件保留 1 个月，HTTP 301 重定向到新动态接口） |
| 旧管理后台菜单没有 SEO 入口 | 用户找不到新功能 | 发布时附带 changelog + admin 后台首页 Banner 提示 |
| 公开简历 SSG 改变路由结构 | 旧 URL 失效，权重丢失 | 重定向规则 `/resume/:id` → `/r/:id`，sitemap 双写兼容 |

### 9.4 性能风险

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| sitemap 含 10w+ URL，生成慢 | 接口超时 | 后端流式生成（`res.write` 分块输出），不一次性拼字符串 |
| 推送 10w+ URL 时 CPU/内存占满 | 后端 OOM | 分批推送（每批 100 条）+ `p-limit` 控制并发 |
| Vercel Function 10s 超时限制 | cron 大批量推送失败 | Vercel Function 仅做"接收任务 + 入队"，真正推送由后端 Worker 异步执行 |
| Cloudflare 缓存 cron URL 响应 | 搜索引擎收到过期数据 | cron URL 强制 `?ts=<timestamp>`；sitemap `Cache-Control: no-store` |

### 9.5 安全风险

| 风险 | 影响 | 应对方案 |
|------|------|---------|
| Vercel Cron 入口被恶意调用 | 浪费搜索引擎配额 | `X-Cron-Secret` 校验，错误 403 |
| SSG `X-Build-Token` 泄露 | 攻击者拉取 URL 列表 | 仅 build 时使用，env 不落到前端 bundle；定期轮转 |
| 后端 push 接口被越权调用 | 推送垃圾 URL 攻击搜索引擎 | admin 角色校验 + URL 白名单（域名限制） |
| API Key 泄露 | 攻击者伪造推送消耗配额 | API Key 存后端 env，不进 Git；定期轮转 |
| SEO 推送日志含 URL 含敏感信息 | 泄露用户私密数据 | 推送前过滤 `is_public=1` 的 URL；日志中 URL 字段加密存储（可选） |

## 10. 验收标准

### 10.1 功能验收

- [ ] 推 1 条 URL 到 Bing API，HTTP 状态码 200，返回 successCount=1
- [ ] 推 1 条 URL 到 IndexNow API，HTTP 状态码 200，返回 successCount=1
- [ ] 推 1 条 URL 到 Yandex API，HTTP 状态码 200，返回 successCount=1
- [ ] GSC sitemap 提交（手动），Google Search Console Dashboard 显示提交成功
- [ ] Vercel Cron 实际触发，Vercel Dashboard → Functions → Cron Jobs 看到 history 记录
- [ ] 后端 `seo_push_log` 表有完整记录（trigger_type / engine / counts / duration / createdAt 全部正确）
- [ ] 飞书告警能收到：人为制造一次推送失败（如把 IndexNow API Key 改错），5 分钟内飞书群收到告警
- [ ] `view-source:https://yourdomain.com/landing` 能看到完整内容（标题、meta、关键文案）
- [ ] `view-source:https://yourdomain.com/robots.txt` 中 `Sitemap:` 指向 `/api/seo/sitemap.xml`
- [ ] `https://yourdomain.com/api/seo/sitemap.xml` 返回有效 XML，URL 列表与 `seo_url_list` 表一致
- [ ] 公开简历详情页 SSG 产物在 `dist/admin/resume/{id}/index.html`（至少生成 10 个公开简历）
- [ ] 管理后台 SEO 推送页面 4 个引擎独立按钮可点击，loading 态正常
- [ ] 「一键推送全部」按钮触发后弹汇总 Modal，4 个引擎结果分行显示
- [ ] 推送日志 Tab 可按 engine / triggerType / 时间范围筛选，分页正确
- [ ] URL 列表管理 Tab 可新增 / 编辑 / 启用停用 / 删除

### 10.2 边界验收

- [ ] URL 列表为空时 cron 触发不报错，日志 url_count=0
- [ ] 引擎 API Key 缺失时优雅跳过 + 飞书告警
- [ ] 单条 URL 格式非法被跳过，其他 URL 正常推送
- [ ] 网络超时管理后台 toast 提示正确
- [ ] URL 删除走软删除（is_active=0），cron 不再推送该 URL
- [ ] Cloudflare 缓存命中验证：sitemap 响应头含 `Cache-Control: no-store`

### 10.3 性能验收

- [ ] sitemap 接口响应时间 P95 < 1s（10w URL 量级）
- [ ] 推送 1000 条 URL 总耗时 < 5min
- [ ] Vercel Function 入口响应 < 3s（仅做入队，不阻塞）
- [ ] 管理后台 SEO 页面首屏加载 < 2s

### 10.4 文档验收

- [ ] `AGENTS.md` 已更新 SEO 模块章节
- [ ] `skills/INDEX.md` 新增 SEO 模块 skill（如有）
- [ ] 本需求文档已通过 `requirement-review` skill 审查
- [ ] 推送引擎 API Key 配置文档化（README 中加 `SEO_BING_API_KEY` 等说明）
- [ ] Vercel Cron 配置步骤文档化

### 10.5 测试验收

- [ ] 单元测试：4 个推送引擎封装覆盖率 ≥ 80%
- [ ] 单元测试：sitemap 生成器覆盖率 ≥ 80%
- [ ] 集成测试：完整 cron 触发 → 推送 → 落库链路通过
- [ ] 集成测试：管理后台手动推送链路通过
- [ ] E2E 测试（可选）：管理后台 SEO 页面 Playwright 跑通

---

## 附录 A：5 阶段实施路径

| Phase | 内容 | 预计 | 关键文件 |
|-------|------|------|---------|
| **P1 预渲染 + SEO meta** | `vite-plugin-prerender-spa` 渲染 landing/home/welcome + `useSeoMeta` composable + 完整 index.html meta + `public/robots.txt` | 1-2 天 | `file:///Z:/utils/frontApps/apps/admin/vite.config.ts`、`file:///Z:/utils/frontApps/apps/admin/src/composables/useSeoMeta.ts`（新增）、`file:///Z:/utils/frontApps/apps/admin/public/robots.txt` |
| **P2 后端 SEO 模块** | Schema/Repository/Service/Controller/4 引擎封装 + sitemap 动态生成 | 2-3 天 | `file:///Z:/utils/backend/apps/crossPlatformBackend/src/controller/SeoController.ts`、`file:///Z:/utils/backend/apps/crossPlatformBackend/src/service/seo/`、`file:///Z:/utils/backend/apps/crossPlatformBackend/src/schema/seo/` |
| **P3 Vercel Cron + Function** | `vercel.json` 加 cron → Function 转发到后端 → 鉴权链 | 0.5 天 | `file:///Z:/utils/frontApps/apps/admin/vercel.json`、`file:///Z:/utils/frontApps/apps/admin/api/cron/seo-push.ts`（Vercel Function） |
| **P4 SSG 公开简历详情** | build 阶段拉后端公开简历列表生成静态详情页 | 2-3 天 | `file:///Z:/utils/frontApps/apps/admin/scripts/ssg-resume.ts`（新增）、`file:///Z:/utils/frontApps/apps/admin/vite.config.ts` |
| **P5 监控 + 管理后台** | 飞书/Sentry 告警 + 后台"立即推送"入口 + 推送日志页 | 1-2 天 | `file:///Z:/utils/frontApps/apps/admin/src/views/seeting/seo/index.tsx`、`file:///Z:/utils/frontApps/apps/admin/src/views/seeting/seo/index.scss`、`file:///Z:/utils/backend/apps/crossPlatformBackend/src/utils/feishuAlert.ts`（新增） |

**总工作量估算**：8-12 人天。

## 附录 B：推送渠道一览

| 渠道 | 状态 | 鉴权 | 限额 | 备注 |
|------|------|------|------|------|
| **Google Indexing API** | ❌ 跳过 | - | - | 仅 JobPosting/News/Video，普通页不可用 |
| **Google Search Console sitemap 提交** | ✅ 必需 | Google 账号 OAuth | sitemap ping 速率限制 | 走 `ping.sitemaps.org` + GSC Dashboard |
| **Bing Webmaster API** | ✅ | API Key (在 Bing WMT 后台生成) | 100-500/天 | 接口：`https://ssl.bing.com/webmaster/api.svc/json/SubmitUrlbatch?apikey=<KEY>` |
| **IndexNow**（Bing/Yandex/Seznam 共用） | ✅（**重点推**） | API Key (32 hex) | 10/秒 | 接口：`https://api.indexnow.org/indexnow`，一次推送 Bing+Yandex+Seznam 全部生效 |
| **Yandex Webmaster API** | ✅ | OAuth Token | 速率限制 | 兜底用，IndexNow 已覆盖大部分场景 |
| **搜狗站长平台 sitemap** | ✅（不需 API） | 站长平台账号 | sitemap 提交 | 仅 sitemap 提交，不做主动推送 |
| **360 站长平台 sitemap** | ✅（不需 API） | 站长平台账号 | sitemap 提交 | 仅 sitemap 提交 |
| **神马站长平台 sitemap** | ✅（不需 API） | 站长平台账号 | sitemap 提交 | 仅 sitemap 提交 |
| **百度** | ❌ 跳过 | - | - | **强制备案**，sitemap 提交也要备案 |

## 附录 C：P0 关键风险提示

- **SPA 内容不可索引**：Vercel SPA 默认不预渲染，爬虫抓不到内容 → **必须 Phase 1 解决**，否则后续所有推送都是空壳。
- **Cloudflare 缓存**：cron 触发 URL 加 `?ts=<timestamp>` 避免缓存；sitemap 设 `Cache-Control: no-store`。
- **百度强制备案**：明确告知不做，国内 SEO 流量不在本期范围内。

---

> 文档结束。下一步：走 `requirement-review` skill 自我审查 → 输出设计文档 → 启动 Phase 1。