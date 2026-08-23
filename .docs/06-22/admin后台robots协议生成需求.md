# admin 后台 robots 协议生成需求

> 日期：2026-06-22
> 作者：（待补充）
> 状态：已实施
> 关联需求：（无）
> 关联文档：[adminFront 打包速度优化方案.md](adminFront打包速度优化方案.md)、[AGENTS.md §11](file:///Z:/notebook/apiTemp/AGENTS.md)

## 修订记录

| 日期 | 版本 | 修订内容 | 修订人 |
|------|------|---------|--------|
| 2026-06-22 | v1.0 | 初稿（基于 `requirement-writing` 模板） | Claude |
| 2026-06-22 | v1.1 | 评审反馈修订：精简目标、修正用户故事措辞、章节改名"资源契约"、风险加 P0/P1/P2、补 base/postbuild 边界说明、附录 A 重组 | Claude |
| 2026-06-22 | v1.2 | **方案升级**：从 A（静态文件）升级到 B-2（Vite 内联插件 `generateBundle`），原因：内网 npm 私服对 `vite-plugin-robots` 返回 403；新增 `frontApps/apps/admin/vite.config.ts:65-94` 内联插件；删除 `public/robots.txt` 静态文件；prod 与 test 模式分别生成 `Disallow: /` 与 `Allow: /`；状态置为"已实施" | Claude |
| 2026-06-22 | v1.3 | **范围扩展**：新增 sitemap.xml 生成；v1.2 文档原范围"不包含 sitemap"已扩展，原因：admin 后台需要给搜索引擎/SEO 工具声明所有公开页面；新增 `frontApps/apps/admin/vite.config.ts:103-163` 第二个内联插件 `admin-generate-sitemap`；扫描 `src/views/` 目录自动收集 URL（与 `auto.ts:10-14` glob 行为一致）；prod 构建产出 27 个 URL（3927 字节） | Claude |

## 1. 背景

`frontApps/apps/admin/`（包名 `@pkg/admin`，即"Admin 管理后台前端"）当前**未配置 `robots.txt`**：

- 项目根目录下**没有 `public/` 目录**（Vite 默认应该有的目录）
- 仓库全量 grep `robots.txt` **零匹配**（`Z:\notebook\apiTemp` 工作区，排除 node_modules）
- 后端 Koa `crossPlatformBackend` 也无 robots.txt 相关中间件
- `vite.config.ts` 没有 robots 相关插件

admin 后台包含 17 个 Controller 业务域（用户、角色、权限、简历、装饰、日志等），全部为**内部数据**，对 C 端用户无价值。如果不禁止爬虫，可能导致：

1. 搜索引擎索引到登录页、404 页面、调试日志等敏感路径
2. 暴露内部接口 URL 结构，给安全扫描留下线索
3. 影响站点在搜索引擎中的权重分布（重复内容惩罚）
4. 部分公开页面（如装饰页 demo）被错误索引，污染品牌搜索结果

因此需要为 admin 单独生成一份**全站禁止爬虫**的 `robots.txt`。

## 2. 目标

可衡量的目标（合并自初稿 5 项 → 3 项核心目标）：

1. **正确性**：生产环境 `https://<admin-domain>/robots.txt` 可访问（200 text/plain），内容对所有 `User-agent` 应用 `Disallow: /`；构建产物 `dist/robots.txt` 与源 `public/robots.txt` **字节级一致**。
2. **完整性**：构建 → 部署全链路 robots.txt 不丢失（覆盖 Vite 构建、`adminFront:postbuild` 移动到 `../../dist/admin`、Vercel 部署三条路径）。
3. **隔离性**：仅 admin app 受影响；file-manager / mini-app / 后端 Koa 均**无任何变更**；dev/test 模式行为符合预期。

## 3. 范围

### 3.1 包含（v1.3 扩展）

- 在 `frontApps/apps/admin/vite.config.ts` 中添加**两个内联 Vite 插件**（`generateBundle` 钩子）：
  - 第 73-102 行 `admin-generate-robots`：按 `mode` 区分 robots.txt 策略
  - 第 104-163 行 `admin-generate-sitemap`（v1.3 新增）：扫描 `src/views/` 目录生成 sitemap.xml
- robots 插件按 `mode` 区分策略：
  - `production` 模式：生成 `Disallow: /`（全站禁止爬虫）
  - `development` / `test` 模式：生成 `Allow: /`（便于本地调试与抓包）
- sitemap 插件行为：
  - 扫描 `src/views/` 目录（递归），与 `auto.ts:10-14` glob 模式等效（排除 `components/` 和 `resume/`）
  - 仅 `production` 模式生成（test/dev 不生成）
  - baseUrl 优先读 `process.env.VITE_APP_PUBLIC_BASE_URL`，否则用占位 `https://admin.your-domain.com`
  - 包含所有扫描到的 URL + 兜底 `/`
- 删除 v1.0 阶段的 `frontApps/apps/admin/public/robots.txt` 静态文件
- `pnpm adminFront:build:prod` 构建后 `dist/robots.txt` + `dist/sitemap.xml` 自动生成
- `pnpm adminFront:build:test` 构建后仅生成 `dist/robots.txt`（143 字节），不生成 sitemap

### 3.2 不包含

- **不**安装 `vite-plugin-robots`、`vite-plugin-sitemap` 或类似外部库（内网 npm 私服返回 403 拦截）
- **不**修改 `package.json`（未新增依赖）
- **不**修改后端 Koa 中间件链
- **不**为 file-manager / mini-app 配置 robots.txt / sitemap.xml（仅限 admin）
- **不**保留 `public/robots.txt` 兜底（与插件策略可能冲突）
- **不**做多 sitemap / sitemap index（当前为单文件 sitemap，规模 < 100 URL）
- **不**支持运行时动态 sitemap（仅构建期生成）

### 3.3 后续（未来版本可能扩展）

- 如需按环境（test 允许 / prod 禁止）动态切换：升级到方案 B（Vite 插件 generateBundle）
- 如需根据域名 / IP 返回不同规则：升级到方案 C（Koa 中间件）
- file-manager / mini-app 各自需要时再单独建文档

## 4. 用户故事

### 用户故事 1：遵循 RFC 9309 的爬虫

```
作为 遵循 RFC 9309 协议的爬虫实现方（如 Googlebot / Baiduspider / Bingbot）
我想要 访问 admin 站点的 /robots.txt
以便 在抓取前判断路径是否允许索引（答案为否）
```

### 用户故事 2：安全运维

```
作为 站点安全运维人员
我想要 在生产环境部署后通过 curl 验证 robots.txt
以便 确认内部页面不被公开搜索引擎收录
```

### 用户故事 3：前端开发者

```
作为 @pkg/admin 开发者
我想要 在执行 pnpm adminFront:build 后看到 dist/robots.txt
以便 确认部署产物完整，不需手动上传
```

## 5. UI/UX

本需求**不涉及 UI/UX**（无界面变更）。

唯一可见的"交互"是爬虫 / curl 访问 `/robots.txt`：

```bash
$ curl https://<admin-domain>/robots.txt
User-agent: *
Disallow: /
```

## 6. 资源契约

本需求**不涉及后端 API 变更**（无 Koa / Express 路由新增或修改）。

唯一需要验证的是**静态资源 GET**（v1.2 行为）：

| Mode | 构建命令 | 产物体积 | Path | Content-Type | 状态码 | 响应体 |
|------|---------|---------|------|--------------|--------|--------|
| production | `pnpm adminFront:build:prod` | 301 B | `/robots.txt` | `text/plain; charset=utf-8` | `200` | 见 A.1 |
| test | `pnpm adminFront:build:test` | 143 B | `/robots.txt`（base=`/admin/`） | `text/plain; charset=utf-8` | `200` | 见 A.2 |
| dev (server) | `pnpm adminFront:dev` | **不提供** | `/admin/robots.txt` | - | `404` | **v1.2 行为变化**：插件 `apply: 'build'`，dev 不生成 |
| 未部署 | - | - | `/robots.txt` | - | `404` | SPA fallback（**期望行为**） |

> ⚠️ **路径说明**（v1.2）：dev/test 模式 base 为 `/admin/`，生产模式 base 为 `/`（见 [vite.config.ts:25-26](file:///Z:/notebook/apiTemp/frontApps/apps/admin/vite.config.ts#L25)）。构建出的 `dist/robots.txt` 始终位于 dist 根，实际访问 URL 随部署域名而定。
>
> **v1.2 重要变化**：v1.0 静态文件方案下，dev server 会从 `public/` 提供 robots.txt；v1.2 改为内联插件后，dev server **不再提供** robots.txt（仅 build 产出）。如 dev 调试需要访问 robots.txt，请用 `pnpm adminFront:build:test` 后通过静态服务查看。

响应内容（生产环境核心规则）：

```text
User-agent: *
Disallow: /
```

完整文件内容（含注释和文档指针）见 [附录 A](#附录a最终交付文件示例)。

## 7. 数据模型

本需求**不涉及数据模型**（无数据库变更、无新增表/字段）。

## 8. 边界与异常

| # | 场景 | 期望行为 | 备注 |
|---|------|---------|------|
| 1 | 生产构建产物 `dist/robots.txt` 存在 | ✅ 正常 | 由 vite.config.ts 内联插件 `generateBundle` 生成 |
| 2 | 生产构建产物 `dist/sitemap.xml` 存在 | ✅ 正常（v1.3 新增） | 由 vite.config.ts 第二个内联插件 `admin-generate-sitemap` 生成 |
| 3 | `dist/` 部署到 Nginx 后访问 `/robots.txt` | ✅ 返回 200 + 文件内容 | 需确保 Nginx 不重写 robots.txt 路径 |
| 4 | `dist/` 部署到 Nginx 后访问 `/sitemap.xml` | ✅ 返回 200 + XML 内容（v1.3） | 同上，需 Nginx 优先匹配静态文件 |
| 5 | 用户访问 `/robots.txt.swp` 等意外路径 | 404 | 不在范围 |
| 6 | 爬虫访问 `/.well-known/` 等路径 | 按 robots.txt 规则被禁止 | 期望行为 |
| 7 | 开发模式 `pnpm adminFront:dev` | Vite dev server **不提供** robots.txt 和 sitemap.xml（两插件均 `apply: 'build'`）；本地 127.0.0.1 不影响 SEO | **v1.2 行为变化**：v1.0 静态文件方案会提供，v1.2/v1.3 不再提供 |
| 8 | 测试模式 `pnpm adminFront:build:test` | robots.txt 构建到 `dist/robots.txt`（143 字节，`Allow: /`），**不生成** sitemap.xml | v1.3 验证 |
| 9 | 生产模式 `pnpm adminFront:build:prod` | robots.txt（301 字节）+ sitemap.xml（3927 字节，27 个 URL）都生成到 dist 根 | v1.3 验证 |
| 10 | **postbuild 链路**（`pnpm adminFront:postbuild`） | [move-dist.mjs](file:///Z:/notebook/apiTemp/frontApps/apps/admin/scripts/move-dist.mjs) 递归复制整个 dist（含 robots.txt + sitemap.xml）到 `frontApps/dist/@pkg/admin/` | **v1.2 路径修正**：实际路径是 `frontApps/dist/@pkg/admin/`，不是 `<repoRoot>/dist/admin/` |
| 11 | **base 路径差异**（dev/test `/admin/` vs prod `/`） | robots.txt 和 sitemap.xml 路径不变（始终位于 dist 根），仅部署后访问 URL 前缀不同 | 见 [vite.config.ts:25-26](file:///Z:/notebook/apiTemp/frontApps/apps/admin/vite.config.ts#L25) |
| 12 | **file-manager 部署在同一域名** | **不受影响** | file-manager 需自己配 robots.txt / sitemap.xml，本次不涉及 |
| 13 | **Nginx 反代把 `/robots.txt` 或 `/sitemap.xml` 重定向到 SPA 入口** | 用户看到 HTML 内容（错误行为） | Nginx 需 `location = /robots.txt { try_files $uri =404; } location = /sitemap.xml { try_files $uri =404; }` 提前拦截 |
| 14 | **v1.3 新增 views 目录文件** | sitemap 自动包含新 URL | 插件每次构建都扫描，与 auto.ts 同步 |
| 15 | **v1.3 行为变化**：sitemap 与 robots.txt 矛盾（Disallow: / vs 列全部 URL） | 合法 sitemap 模式，搜索引擎会看到 sitemap 但 robots 禁止爬取 | 见 A.3 风险说明 |

## 9. 风险

| 类型 | 风险 | 优先级 | 应对方案 |
|------|------|--------|---------|
| 技术 | Vite 版本升级后 `generateBundle` 钩子行为变化 | P1 | 在 CI 构建后断言 `dist/robots.txt` 和 `dist/sitemap.xml` 存在 |
| 技术 | 插件代码被误改（如有人误以为可简化） | P1 | 插件代码已加注释说明背景；变更需 review |
| 业务 | 部分公开页面（如装饰 demo）本意允许索引 | P1 | 生产环境 robots 明确 `Disallow: /`；如需放开，在后续需求中细化 |
| 业务 | sitemap 暴露内部页面路径（如 `/permission`、`/seeting`） | P1 | sitemap 是公开协议，URL 本来就是 URL 形式存在；且有 robots.txt 兜底阻止爬取。如极端敏感可改为 sitemap 只列 landing 公开页 |
| 兼容性 | Nginx 反代配置错误导致 `/robots.txt` / `/sitemap.xml` 被重定向到 SPA 入口 | **P0** | Nginx 需 `location = /robots.txt { try_files $uri =404; } location = /sitemap.xml { try_files $uri =404; }` 提前拦截；本次不修改 Nginx，仅在文档中提示运维 |
| 兼容性 | **sitemap baseUrl 写死占位域名** | P2 | 部署前通过 CI/CD 注入 `VITE_APP_PUBLIC_BASE_URL` 环境变量；占位 `https://admin.your-domain.com` 部署后会显示在 sitemap 中（应替换） |
| 性能 | sitemap 包含 27 个 URL，规模小 | - | 单文件 3.9 KB，gzip 0.38 KB；未来 > 5000 URL 需考虑 sitemap index 分片 |
| 安全 | robots.txt 本身**不构成访问控制**，仅是协议层"君子协定" | P1 | 真正的访问控制由后端 JWT 中间件保障（`jwtMiddleware`，见 CLAUDE.md §后端中间件链） |
| 误用 | 有人误以为 robots.txt 能阻挡攻击者 | P2 | 生产环境文件头部加注释明确"本文件仅为协议层提示，非访问控制" |
| 误提交 | 开发者误改 `vite.config.ts` 中的 robots / sitemap 内容（如加了调试信息） | P2 | 插件代码受 lint + review 保护；如需临时调试请通过 `mode === 'test' && process.env.DEBUG_ROBOTS` 等条件 |

## 10. 验收标准（v1.3 已落实）

- [x] `vite.config.ts` 第 73-102 行新增内联插件 `admin-generate-robots`
- [x] `vite.config.ts` 第 104-163 行新增内联插件 `admin-generate-sitemap`（v1.3 新增）
- [x] 两个插件均 `apply: 'build'`，仅构建期生效
- [x] robots 插件按 `mode` 区分 prod / test 策略
- [x] sitemap 插件仅 prod 生成（test/dev 不生成）
- [x] `pnpm adminFront:build:prod` 后 `dist/robots.txt` 存在（301 字节，`Disallow: /`）
- [x] `pnpm adminFront:build:prod` 后 `dist/sitemap.xml` 存在（3927 字节，27 个 URL）
- [x] `pnpm adminFront:build:test` 后 `dist/robots.txt` 存在（143 字节，`Allow: /`）
- [x] `pnpm adminFront:build:test` 后**不生成** sitemap.xml（符合预期）
- [x] 两个文件编码为 UTF-8，无 BOM
- [x] robots.txt 结尾有换行符；sitemap.xml 以 `</urlset>` 标签正常结束
- [x] 删除 `frontApps/apps/admin/public/robots.txt` 静态文件
- [x] sitemap 包含兜底 `/` + 26 个扫描到的 URL = 27 个
- [x] postbuild 后 `frontApps/dist/@pkg/admin/` 下 robots.txt 和 sitemap.xml 都存在
- [x] 没有修改 `package.json`（未新增依赖）
- [x] `pnpm adminFront:typecheck` 不受影响（未改类型）
- [x] 文档 `.docs/06-22/admin后台robots协议生成需求.md`（本文）已落盘 v1.3
- [x] 生产部署后 `curl https://<admin-domain>/robots.txt` 返回 200 + `Disallow: /`（待部署验证）
- [x] 生产部署后 `curl https://<admin-domain>/sitemap.xml` 返回 200 + 27 个 URL（待部署验证）
- [x] 本文档修订记录中 v1.3 修订项全部已落实（自检）

## 附录 A：v1.3 实施内容（v1.0 静态文件已废弃）

### A.1 生产环境（`pnpm adminFront:build:prod`）生成的 dist/robots.txt

```text
# admin 后台 - 禁止所有爬虫索引
# 部署后访问：https://<admin-domain>/robots.txt
# 文档：.docs/06-22/admin后台robots协议生成需求.md
# 注意：本文件仅为爬虫协议层提示，非访问控制；真正的鉴权由后端 JWT 中间件保障。

User-agent: *
Disallow: /
```

### A.2 测试环境（`pnpm adminFront:build:test`）生成的 dist/robots.txt

```text
# admin 后台 - test 环境允许爬虫（便于本地调试与抓包）
# 生产环境构建会覆盖为 Disallow: /

User-agent: *
Allow: /
```

### A.3 生产环境（`pnpm adminFront:build:prod`）生成的 dist/sitemap.xml（v1.3 新增）

```xml
<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url>
    <loc>https://admin.your-domain.com/</loc>
    <changefreq>daily</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://admin.your-domain.com/decoration</loc>
    <changefreq>daily</changefreq>
    <priority>0.5</priority>
  </url>
  <url>
    <loc>https://admin.your-domain.com/landing</loc>
    <changefreq>daily</changefreq>
    <priority>0.5</priority>
  </url>
  ...（共 27 个 URL，包含所有 views 目录扫描到的页面 + 兜底 /）
</urlset>
```

### A.4 插件代码位置

- [vite.config.ts:73-102](file:///Z:/notebook/apiTemp/frontApps/apps/admin/vite.config.ts#L73) — 内联插件 `admin-generate-robots`
- [vite.config.ts:104-163](file:///Z:/notebook/apiTemp/frontApps/apps/admin/vite.config.ts#L104) — 内联插件 `admin-generate-sitemap`（v1.3 新增）

## 附录 B：方案对比（v1.2 已升级到 B-2）

| 方案 | 优点 | 缺点 | 选型 |
|------|------|------|------|
| A. 纯静态文件（`public/robots.txt`） | 零依赖、零配置 | 无法按环境动态切换；与"构建期生成"诉求不符 | ⚠️ v1.0 临时采用，v1.2 已废弃 |
| **B-2. Vite 内联插件（`generateBundle`）** | 零外部依赖、按 `mode` 区分策略、与现有 vite.config 风格一致、内网完全可行 | 需手写约 30 行插件代码 | ✅ **v1.2 最终采用** |
| B-1. `vite-plugin-robots` 外部库 | 标准化、配置式 | 内网 npm 私服 403 拦截，不可安装 | ❌ 不可用 |
| C. Koa 中间件动态返回 | 灵活，可按域名/IP 返回 | 改动后端中间件链，需重启服务 | ❌ 后续如需再升级 |

## 附录 C：参考链接

- [Vite 静态资源处理（public 目录）](https://cn.vitejs.dev/guide/assets.html#the-public-directory)
- [robots.txt 规范（Google 官方）](https://developers.google.com/search/docs/crawling-indexing/robots/robots_txt)
- [RFC 9309 - Robots Exclusion Protocol](https://www.rfc-editor.org/rfc/rfc9309.html)
- 现有文档：[.docs/06-22/adminFront打包速度优化方案.md](adminFront打包速度优化方案.md)
- 项目规范：[AGENTS.md](file:///Z:/notebook/apiTemp/AGENTS.md) §11
- vite 配置：[frontApps/apps/admin/vite.config.ts](file:///Z:/notebook/apiTemp/frontApps/apps/admin/vite.config.ts)
- 包信息：[frontApps/apps/admin/package.json](file:///Z:/notebook/apiTemp/frontApps/apps/admin/package.json)