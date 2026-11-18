# 简历 PDF 导出失败修复改动记录

> 日期：2026-11-18
> 作者：icestone
> 关联：简历模块（编写/导出）；无独立需求文档——systematic-debugging 四阶段驱动的生产 bug 修复
> 流程：根因调查（稳定复现+对照实验）→ 模式分析 → 假设验证 → 修复 → 自测（dev）→ 部署 → 生产验证

## 1. 背景与症状

用户报告「简历的 PDF 导出全是 bug，尤其是正式环境」。生产实测复现：

- **带头像简历导出** → toast「导出失败」，无下载
- **无头像简历导出** → ✅「PDF 已导出」（对照实验，锁定头像为唯一变量）
- 生产画布头像 `naturalWidth=0`（裂图），fetch 监控显示 `zandian 域 /upload/xx.jpg → 200 text/html`（SPA 兜底页面而非图片）

## 2. 根因（双层断裂）

头像存**相对路径** `/upload/xx.jpg`，生产三域架构下两层同时断裂：

1. **边缘层**：zandian（CF Pages）与 www（Vercel）两个前端域的 SPA 兜底规则（`/* → index.html`）把 `/upload/*` 也兜成 HTML——浏览器拿到 text/html，画布裂图；html-to-image 导出时抓到 HTML 转不出图片 → toPng 抛错 →「导出失败」
2. **后端层**：生产跑 `adminBackend:prod`（dist 模式），`path.join(__dirname, '../upload')` 解析到 `dist/src/upload`——tsc 不复制图片，该目录**恒空**，历史上传（在 `src/upload`）全部 404「这里是无人之境」；且新上传写进 dist 会随重建丢失（数据风险）

dev 正常的原因：dev 跑 tsx（`src/app` → `src/upload` 正确）+ vite `/upload` 代理到后端。

**证据链**：生产带头像❌/无头像✅ 对照实验；fetchLog `200 text/html`；服务器 `dist/src/upload` 空目录、文件在 `src/upload`；`dist` 下无 `package.json`（walk-up 定位前提实测成立）。

## 3. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `backend/apps/crossPlatformBackend/src/app/index.ts` | 修改 | `findPkgRoot` 向上定位 package.json → `uploadDir` 固定为包根 `src/upload`；dev(src)/prod(dist) 双模式解析到同一真实目录 |
| `frontApps/apps/admin/public/_redirects` | 修改 | 新增 `/upload/* → https://api.fight4beauty.com/upload/:splat 200`（CF Pages 代理，置于 SPA 兜底之前） |
| `vercel.json` | 修改 | 新增 `/upload/:path* → https://api.fight4beauty.com/upload/:path*` rewrite（www 域=Vercel，对齐口径，插在 SPA 兜底之前） |

**生产数据操作**：无（文件已在 `src/upload`，无需迁移；`src/upload` 已 gitignore，部署 pull 不清空）。

## 4. 关键决策

- **代理而非改数据**：边缘 200 代理让 `/upload` 同源可达，避免把头像 URL 改成绝对地址（需迁存量数据且引入跨域抓图问题）；一处配置修好 zandian/www 两域 + 画布/导出/分享页全链路
- **walk-up 定位包根**而非硬编码层级：src 与 dist 的 `__dirname` 深度不同（`src/app` vs `dist/src/app`），向上找 `package.json` 对两种模式都稳定；`dist` 下无 package.json 已实测
- **不迁移 dist 潜在文件**：`dist/src/upload` 实测为空目录，无存量需搬

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| uploadDir 路径变更 | P2 | 上传写入/静态服务目录切换 | dev 回环实测 200；`src/upload` 已有历史文件；walk-up 双模式模拟验证 |
| CF Pages 200 代理外部域 | P2 | /upload 规则若不生效仍兜底 | 部署后 curl 三域验证 content-type；规则置于 `/*` 之前 |
| vercel.json rewrite 顺序 | P3 | 被 SPA 兜底遮蔽 | 插入位置在兜底规则之前（diff 已核对） |
| 后端存量 lint 35 错 | P3 | 与本次无关 | 均不在改动文件，未动（避免混入无关改动） |

## 6. 验证方式

- [x] 后端 `adminBackend:typecheck` 0
- [x] 后端 lint：`app/index.ts` 零错误（35 个存量错误均在未改动文件）
- [x] dev 上传回环：POST `/api/upload/image` → GET `/upload/xx.png` 200 image/png（直连 + vite 代理双路径）
- [x] `findPkgRoot` 双模式模拟：`src/app` 与 `dist/src/app` 均解析到 `<pkg>/src/upload`
- [x] dev 头像加载：`naturalW=500`（修复前 0）
- [x] dev 带头像 PDF 导出：「PDF 已导出」toast、fetchLog `200 image/jpeg`、零 JS 错误、exporting 状态清理
- [ ] **生产验证（部署后回填）**：三域 curl `/upload` 头像 → `image/jpeg`；生产带头像导出成功

## 7. 备注（关联发现，未修）

- 后端其余静态挂载（`../static/views`、`../static/icons`、`../logs`、`../../static/admin`）在 dist 模式下同样指向不存在的 `dist/src/...`（`dist/src/static` 仅存空 `video` 目录）——影响 mini-app H5/图标/日志下载/旧 admin 回退等非简历链路，**与本次 PDF 导出无关**，建议另立任务排查（同 walk-up 方案可复用）
- 后端 lint 存量 35 错（unused vars/不规则空白，散布 Blog/Workflow/Quiz 等）——基线问题，建议单独清理批次
