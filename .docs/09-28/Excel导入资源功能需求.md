# Excel导入资源功能需求

> 日期：2026-09-28
> 作者：0928-excel-import 会话（AI 代拟）
> 状态：已批准（用户 goal 模式授权：开发一步调试一步，dev 直连远程库，完成后提交代码）

## 1. 背景

站长手工整理了 4 份影视类网盘资源清单（动漫/电影/电视剧/综艺，共 1918 行），存于
`.docs/importExcel/`。每行含：名称、夸克网盘链接、百度网盘链接（两列，同一资源可能只有其一）、
影片类型/更新状态、分类、有效/失效状态。目前入库只能走脚本（影巢 hdhive 先例
`.temp/xlsx-share-import/`），无产品化入口。

本次需求：在管理后台新增「Excel 导入资源」功能——上传 xlsx → 识别 URL 列 → 洗净 → 入 share 表。
清洗规则中，结构性判断（URL 提取/平台识别/去重/状态映射）由代码完成；语义性判断
（断头链接修复确认、导入后资源→影视条目识别挂边）由 AI 承担——本次由 ZCode 会话（子 agent）直接执行，不消耗外部 LLM 额度。

### 样例数据形态（python 全量预分析结论）

| 文件 | 数据行 | 有效URL | 占位文本 | 空单元格 | 分类值域 | 状态值域 |
|------|-------|--------|---------|---------|---------|---------|
| 动漫 | 463 | 781 | 142 | 3 | 日韩/欧美/国产/合集 | 失效95/有效368 |
| 电影 | 601 | 1140 | 9 | 53 | 欧美/国产/日韩/港台/合集/印度/泰国 | 有效569/失效30/空2 |
| 电视剧 | 759 | 1441 | 23 | 54 | 国产剧/日韩剧/欧美剧/港台剧/泰剧/印度剧 | 失效122/有效631/空6 |
| 综艺 | 95 | 105 | 14 | 71 | 国产/日韩/空 | 有效20/失效47/空28 |

- 占位文本形态：`暂无，用百度` / `暂无，用夸克` / `更新中`（语义：该平台无链接）
- 脏 URL 实例：`ttps://pan.quark.cn/s/…`（首字母 h 缺失，可确定性修复）
- 同名行（如「小林家的龙女仆」×2）：不同平台版本/不同季，**不合并**，逐行导入（urlHash 去重兜底）

## 2. 目标

1. 管理后台分享管理页提供 Excel 导入入口：上传 → 预览统计 → 确认导入 → 进度 → 结果，全程页面化
2. 4 份样例 excel 全量导入远程库（dev 后端直连），预计新增 ≤ 3500 条 share 记录，与预分析统计对账一致
3. 重复执行幂等：重跑同一文件 0 重复插入
4. 导入后由 AI（本会话）完成条目识别挂边，使有效资源进入 C 端聚合可见口径（有条目边）

## 3. 范围

### 包含

- 后端：`POST /api/admin/share/import/excel/preview`（解析+洗净+查重预览）、`POST /api/admin/share/import/excel`（异步入库，jobId+WS 进度）
- 后端：`ShareExcelImportService`（解析/表头映射/洗净规则/入库），复用 `detectPlatform` / `getUrlHash` 既有工具
- 前端：分享管理页 toolbar 加「Excel 导入」按钮 + useModal 弹窗（上传/预览/执行/结果），WS 进度复用 `useShareAsyncJob`
- AI 识别（导入后数据运营，非接口）：`source=excel` 资源的条目识别挂边（share_item + share_item_map）
- dev 后端 `.env.development` 切远程库（122.51.117.18:23303）

### 不包含

- 不做导入批次/报告持久化表（统计随接口响应与 WS finished 事件返回，零新表零 DDL）
- 不做 excel 导出/模板下载
- 不做自动文件树探测与 TMDB 刮削（既有任务体系已有入口，导入后按需手动/定时触发）

### 后续

- 导入记录台账化（批次表+报告页）
- 其他格式 excel（不同表头）适配规则沉淀

## 4. 用户故事

作为 管理员
我想要 上传整理好的影视资源 excel
以便 批量把资源录入站点，经识别后对 C 端可见

## 5. UI/UX

- 入口：分享管理页 toolbar 左侧新增「Excel 导入」按钮（不依赖选中行）
- 弹窗流程（useModal，宽 560）：
  1. 拖拽/点击选 `.xlsx`（前端校验扩展名与 ≤10MB）
  2. 选中即调 preview 接口 → 展示统计：总行数 / 可导入条数 / 跳过明细（占位文本×n、空×n、文件内重复×n、库内已存在×n）+ 前 20 条样例（标题/平台/状态/分类映射结果）
  3. 「开始导入」（primary）→ 关弹窗 → WS 进度 toast（固定 key）→ finished 提示结果 → `refresh()` 刷新列表
- 边界：非 xlsx/超大 → 前端拦截；preview 报错 → 弹窗内红色错误文案；0 可导入 → 仅提示不开放导入按钮

## 6. API 契约

### 6.1 预览

```
POST /api/admin/share/import/excel/preview   (multipart/form-data, field: file)
Response.data: {
  sheetCount: number,
  totalRows: number,
  parsed: number,            // 洗净后可入库记录数（含文件内去重后）
  skipped: { placeholder: number, empty: number, invalidUrl: number, fileDup: number, dbExists: number },
  categoryUnmatched: string[],   // 未能映射到 share_category 的分类名
  samples: Array<{ row, sheet, title, url, platform, status, linkStatus, category, categoryMatched }>
}
```

### 6.2 执行导入

```
POST /api/admin/share/import/excel           (multipart/form-data, field: file)
Response.data: { jobId: string, total: number }
WS topic: share:excel-import:{jobId}:progress  → { current, total, inserted, skipped }
WS topic: share:excel-import:{jobId}:finished  → { inserted, skipped, dbExists, errors, byPlatform }
```

- 鉴权：与分享管理接口一致（`permissionMust('share:manage')`）
- 响应契约：`{ code, success, msg, data }`（`skills/backend-response-contract`）

### 6.3 洗净规则（代码部分）

1. 表头识别：列头含「网盘」的列全部视为 URL 列；「名称/标题」列取第一命中；「分类」「状态」「影片类型」「更新状态」模糊匹配列名
2. 单元格洗净：trim → 正则提取 URL（`https?://` / `magnet:?` / `ed2k://`）→ 提取不到：`暂无`/`更新中` 类占位文本计入 placeholder，空计 empty，其他计 invalidUrl
3. 确定性修复：`^ttps://` → `https://`（h 缺失，仅此一种自动修复，其余存疑不计入）
4. 平台：`detectPlatform(url)`；urlHash：`getUrlHash(url)`（与库内 `uk_share_urlHash` 同源）
5. 状态映射：`有效`→ status=0（上架）+ linkStatus=0（未检测，交给既有验活任务）；`失效`→ status=1（下架）+ linkStatus=2（站长已判失效，避免误检）；空/未知→ status=0 + linkStatus=0
6. 分类映射：excel 分类名 → `share_category` 表名精确匹配 → 去「剧」后缀再匹配（欧美剧→欧美）→ 仍未命中落默认分类（ShareCategory order ASC 第一个，影巢先例），分类名进 `categoryUnmatched` 报告
7. 去重：文件内 urlHash 去重 + 对库分片查 `Share.urlHash`（`paranoid:false` 含软删行）
8. 入库字段：title=名称列，sourceType='import'，source='excel'，userId=icestone，extractCode 从 URL 文本中提取提取码（若 url 后缀带 `?pwd=xx` 或文本含「提取码:xx」），searchQuery=`[影视] <影片类型> | <更新状态> #excel#<sheet>#r<行号>`（元数据留存，行尾放置避免污染搜索首 token，影巢先例同位）

### 6.4 AI 识别部分（导入后执行，本会话承担）

- 对 `sourceType='import' AND source='excel'` 的资源：按名称（去 S1-S5/季数噪声）聚类识别影视条目，写 `share_item`（去重按 groupKey）+ `share_item_map` 边（evidence 记 excel 来源）
- 有条目边的有效资源即满足 C 端公开口径（0928 口径演进），无需文件树即可见

## 7. 数据模型

零新表、零 DDL。全部落既有 `share` 表（字段见 6.3.8）与 `share_item` / `share_item_map`。

依赖新增：backend app 新增 `exceljs` 依赖（xlsx 解析，MIT，活跃维护）。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 非 .xlsx 文件 | 前端拦截 + 后端 400 |
| 文件 >10MB | 前端拦截 |
| 表内无 URL 列 | preview 报错「未识别到网盘链接列」 |
| 全部重复/跳过 | preview 正常返回 0 可导入，导入按钮置灰 |
| 导入中 WS 断线 | 安全超时（total×50ms+30s）释放前端占用，任务服务端跑完写库 |
| 远程库不可达 | 接口 500 契约错误，前端 toast |
| 同名行 | 不合并，逐行入库（urlHash 去重兜底真重复） |

## 9. 风险

| 风险 | 应对 |
|------|------|
| dev 直连远程库（生产数据）写入 | 仅 INSERT 新 share 行 + item 挂边；urlHash 幂等可重跑；出问题按 `source='excel'` 一键软删回滚；启动 sync 无 alter（database-check.ts 已确认），零 DDL |
| 启动时 initDatabase 误清表 | 已核 database-check.ts：sync() 不带 alter 只建缺失表；非空孤儿表默认跳过；必要时 `DB_DROP_UNREGISTERED=false` 双保险 |
| exceljs 解析内存（千行级小文件） | 单文件 ≤10MB 约束；流式读无需，直接整读 |
| 与 0928-magnet-filetree 会话并发写 share | 该会话持有 ShareRepository.ts，本功能不动该文件；INSERT 不与其 UPDATE 语义冲突；群聊板已登记范围隔离 |
| C 端误现脏资源 | 失效行落 status=1（下架），有效行还需条目边才进公开口径；上架态但未挂边资源 C 端不可见 |

## 10. 验收标准

- [ ] preview 接口对 4 份样例返回统计，与 python 预分析对账（parsed+skipped 对齐、byPlatform 合理）
- [ ] 导入接口全量跑完，远程库行数增量 = parsed
- [ ] 重跑同文件：dbExists=parsed，0 新增
- [ ] 管理端列表 `sourceType=import` 筛选可见新资源；失效行 status=1、有效行 status=0
- [ ] AI 识别挂边完成，有效资源在 C 端首页/作品页可聚合可见
- [ ] 前端浏览器自测通过（上传/预览/导入/进度/结果全流程）
- [ ] 代码提交（群聊板声明范围，dev env 改动一并入库——.env* 本仓入库惯例）
