# Excel导入资源功能实施记录

> 日期：2026-09-28
> 作者：0928-excel-import 会话（AI 代拟）
> 关联需求：[Excel导入资源功能需求](./Excel导入资源功能需求.md)
> 状态：已完成

## 1. 背景

站长整理的 4 份影视资源清单（动漫/电影/电视剧/综艺，共 1918 行）需录入站点。本次落地管理后台
「Excel 导入」功能：上传 → 识别 URL 列 → 代码规则洗净 → 异步入库 → AI（ZCode 会话子 agent）
条目识别挂边，使有效资源进入 C 端聚合可见口径。dev 后端直连远程库（122.51.117.18:23303）开发调试。

## 2. 实施范围

| 维度 | 内容 |
|------|------|
| 工作区 | backend + frontApps（admin） |
| 涉及模块 | Share 域（新 Controller/Service + eventKey + 路由）、分享管理列表页（toolbar + 弹窗组件 + api） |
| 数据 | 远程库 share 表新增 3441 行（source='excel'）、share_item 新增 1831 行、share_item_map 新增 3441 行；零 DDL |
| 新依赖 | backend app 新增 `exceljs`（xlsx 解析） |

## 3. 实施步骤

### Phase 1：后端导入服务与接口

| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 1 | WS 事件 key 注册（excel-import 三处：正则/工厂/白名单/parse） | `backend/.../src/realtime/eventKey.ts` | ✅ |
| 2 | 核心服务：表头识别（URL 列泛化=列头含「网盘/链接」）、洗净规则、分片 bulkCreate、SequentialItemJob 异步任务 | `backend/.../src/service/Share/ShareExcelImportService/index.ts` | ✅ |
| 3 | Controller：preview（同步）+ trigger（异步 jobId），multipart 前置校验（.xlsx/10MB） | `backend/.../src/controller/Share/ShareExcelImportController.ts` | ✅ |
| 4 | 路由注册 | `backend/.../src/router/share/index.ts` | ✅ |

### Phase 2：前端导入入口

| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 1 | API：adminImportExcelPreview / adminImportExcel（FormData）+ 负载类型 | `frontApps/apps/admin/src/api/share/index.ts` | ✅ |
| 2 | 弹窗组件：自绘拖拽区 + 预览统计 + 样例表 + 开始导入按钮 | `frontApps/apps/admin/src/views/admin/share/list/components/ExcelImportModal/` | ✅ |
| 3 | 宿主接线：toolbar「Excel 导入」按钮 + useModal + useShareAsyncJob（任务挂宿主，弹窗卸载不影响 WS 进度） | `frontApps/apps/admin/src/views/admin/share/list/index.tsx` | ✅ |

### Phase 3：全量导入与 AI 识别挂边

| # | 任务 | 文件 | 状态 |
|---|------|------|------|
| 1 | dev env 切远程库 | `backend/.../.env.development` | ✅ |
| 2 | 4 份样例全量导入（105+1132+778+1426=3441） | 接口执行 | ✅ |
| 3 | 条目识别：1844 distinct 名称 → 13 个子 agent 并行（首批 13 并行遇速率限制，3 批重试成功） | `.temp/excel-share-import/identified/` | ✅ |
| 4 | 落库脚本：share_item resolve-or-create + share_item_map 挂边（幂等） | `.temp/excel-share-import/apply-excel-items.mts` | ✅ |

## 4. 关键决策记录

| 决策 | 背景 | 选择 | 理由 |
|------|------|------|------|
| AI 识别不进接口 | 识别需世界知识（剧场版/合集/杂项判定） | 导入接口纯代码规则；识别由 ZCode 子 agent 导入后批量执行 | 接口可复用无 LLM 依赖；用户明确「这部分你可以来识别，额度足够」（子 agent 免费先例） |
| 状态映射：失效行 status=1+linkStatus=2 | 站长标注「失效」是长期积累判断 | 有效→上架+未检测（交验活任务）；失效→下架+已失效 | C 端不现站长已判死的资源；避免 504 条失效链接被误检 |
| seasonNumber 全 0，标题保留季数 | 「绝命毒师S1-S5」拆季有误判风险 | t: 键按规整标题归并，TMDB 富化后走 e: 键归并 | 不丢用户信息；首页一影片一卡按 workKey（去季）聚合不受影响 |
| 合集不特判 | 「周星驰电影合集」是合法展示单元 | 按 sheet kind 挂边，conf 0.7 | C 端合集卡正常出卡；低置信可后续人工清 |
| 任务挂宿主而非弹窗 | 弹窗关闭触发 useShareAsyncJob teardown | 确认后 emit 给宿主执行 job | 弹窗卸载不杀 WS 进度（组件卸载自动退订坑） |

## 5. 遇到的问题

| # | 问题 | 影响 | 解决 | 状态 |
|---|------|------|------|------|
| 1 | `@body()` 传裸对象 → `bodySchema.parse is not a function` | preview 500 | 改 `@body(z.object({}))`（Upload 先例） | 已解决 |
| 2 | 编辑误吃换行致 TSX 两条语句同行 → vite babel 白屏 | 页面打不开 | 修复换行 | 已解决 |
| 3 | IAB 不支持文件上传 | 浏览器自测无法选文件 | evaluate 构造 File+DataTransfer 塞原生 input + dispatchEvent('change') | 已解决（技术） |
| 4 | 13 个子 agent 并行遇账户速率限制 | 3 批失败 | 逐个重试成功 | 已解决 |
| 5 | batch-08 整批 150 行缺 ct 字段 | 落库 notNull 报错 | 脚本兜底回落原名（空格归一同 groupKey 口径） | 已解决 |
| 6 | apply 脚本首次漏传 groupKey | 落库 notNull 报错（软删行占位坑的兄弟：模型必填字段必须显式传） | 补传重跑，前 13 条边靠 uk 幂等复用 | 已解决 |

## 6. 验证结果

| 验证项 | 方法 | 结果 |
|--------|------|------|
| preview 对账 | 4 文件接口统计 vs python 预分析 | 通过（含 2 条 `ttps://` 断头链接自动修复、尾部空行剔除均可解释） |
| 全量导入 | 远程库 `source='excel'` 计数 | 通过（3441 = 105+1132+778+1426，QUARK 1987/BAIDU 1654，上架 2937/下架 504） |
| 幂等 | 4 文件重跑 | 通过（全部「没有可导入的新记录」，jobId=''） |
| WS 进度 | 浏览器触发 1132 条导入，后端日志逐片推进 | 通过（2.3s 完成，列表自动刷新） |
| 幂等 UI | 浏览器重复导入同文件 | 通过（库内已存在 1132、可导入 0、按钮禁用） |
| C 端可见 | `/api/share/items?keyword=绝命毒师` / `/api/share/list` | 通过（条目归并在列，导入资源进公开列表） |
| 类型检查/Lint | 未跑（§15 默认不主动执行） | 未验证，如实报告 |
| 浏览器自测 | IAB 全流程（按钮/弹窗/预览/导入/进度/防呆） | 通过 |

## 7. 遗留与后续

- TMDB 刮削未做（matchStatus='pending'）：跑既有「匹配 TMDB」任务/tmdbIngest 可富化海报与评分
- 文件树探测未做：导入资源无 fileTree，C 端可见依赖条目边口径（0928 演进口径）
- conf=0.5 的模糊条目（约 150 个）可人工复核
- dev `.env.development` 已指向远程库（23303）——本地开发注意写操作直连生产数据
