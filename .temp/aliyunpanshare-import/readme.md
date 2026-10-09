# aliyunpanshare 网盘链接表格导入（2026-10-10）

## 任务
把 `C:\Users\icestone\Downloads\网盘链接汇总表_aliyunpanshare_2026-10-09.xlsx`（35085 条）导入 share 表：
影片信息直接用 Excel 的（不强走 TMDB）、导入后建文件树、支持树根为单个文件、新增刮削状态标识。

## 执行记录
1. **小范围试跑**：样本 10+8 条 → 走真实 `ShareExcelImportService`（tsx 脚本直调 service 层，不经 HTTP）→
   入库/提取码拆分（URL pwd 参数 → extractCode 列）/平台识别/幂等查重全部验证通过。
2. **建树**：`shareFileTreeService.startJob({ ids })` 复用现有链检探测——夸克 6/6、阿里 10/10 成功；
   百度 2 条「分享页缺 shareid」未建树（既有能力边界，noTreeProbedAt 哨兵 30 天后自动重试）。
3. **全量导入**：35067 条新增 / 0 重复 / 0 失败（源表 35085 减 18 条样本查重）。
   平台分布：夸克 29840 / 阿里 4099 / 百度 1145 / 迅雷 1（OTHER 口径）。
4. **noTree 建树队列**：35067 条待建树，由生产 cron「文件树补全（每 2 小时）」自动消化（每批 1000 条）。

## 代码改造
### 树根为文件（用户要求：根不一定是文件夹）
- `platformProbers/shared.ts` 新增 `composeTreeRoot`：根层唯一文件直接作树根，不包「分享根目录」合成壳。
- quark/aliyun/baidu 三个 prober 树根组装切换到该函数；计数/大小改为对根层列表计算。
- C 端 `ContentList.buildItems` 兼容 file 根（唯一清单项）；作品页 `realFileCount` 根 file 计 1。
- 存量树全是 dir 壳形态，消费方（AI 审查 walk/管理端 FileTree/作品页 walk）天然两形态兼容，未迁移存量。

### 刮削状态标识（用户要求：知道哪些走了 API 匹配刮削）
- `share.metaMatchStatus` 新列（unmatched=未刮削 / matched=API 匹配成功 / not_found=查过无结果）。
- 派生口径 `metaMatchStatusOf(meta)` 在 schema/share/Share.ts；**9 处写点同步双写**
  （enrichShareLazy/enrichShareNow/unbindTmdb/按IDs富化×2/autoEnrichBySource/manualBind/setPrimaryByItem/customBind）。
- Excel 导入默认 unmatched（影片信息保持 Excel 原貌，正是本需求）。
- DDL+存量回填：`.temp/aliyunpanshare-import/ddl-meta-status.mts`（幂等；回填 matched 3355/not_found 38）。
- 管理后台分享列表新增「刮削状态」表头列+筛选（ShareController→Service→query.ts 白名单→前端 constants/列）。

## 运行方式（全部在 backend/apps/crossPlatformBackend 目录）
```bash
# 预览（不写库）
NODE_ENV=development pnpm exec dotenv -e .env.development -- pnpm exec tsx R:/frontAndBehind/.temp/aliyunpanshare-import/import-run.mts
# 执行导入
NODE_ENV=development pnpm exec dotenv -e .env.development -- pnpm exec tsx R:/frontAndBehind/.temp/aliyunpanshare-import/import-run.mts --go <xlsx绝对路径>
# 建树（数量 [force]）
NODE_ENV=development pnpm exec dotenv -e .env.development -- pnpm exec tsx R:/frontAndBehind/.temp/aliyunpanshare-import/tree-run.mts 10 force
# 刮削状态回填对齐（幂等，部署后重跑一次清生产旧代码漂移）
pnpm exec tsx R:/frontAndBehind/.temp/aliyunpanshare-import/ddl-meta-status.mts
```

## 坑与注意
- **.env.development 连的就是生产库**（122.51.117.18:23303）——导入/DDL 直接生效生产。
- **dev 后端不能随意整起**：main.ts 启动块会触发 enabled 的 panCrawl 任务（无 env 门）。
  本次自测前临时 `UPDATE cron_job SET enabled=0 WHERE type='panCrawl'`，测完恢复。
- **3279 孤儿进程**：旧 dev 后端进程残留会占端口跑旧代码，nodemon 起不来（KILL_PORT 自动释放查不到 Windows 进程），
  需 `netstat -ano | grep 3279` + taskkill 手动清。
- **生产容器部署前写 tmdbMeta 不带 metaMatchStatus**（旧代码）——部署新代码后重跑 ddl-meta-status.mts 对齐漂移。
- **noTree 建树顺序**：push 部署新代码后，让 cron 消化队列——建出来的树直接是新形态（file 根）；
  若在旧代码容器里先建，单文件分享会落成旧 dir 壳形态（消费方兼容不炸，但不是目标形态）。
- 导入脚本直调 service 层：`seq.models` 需经 `(seq as any).default ?? seq` 取（CJS 互操作）；
  `Op` 从 `db.Sequelize.Op` 取（.temp 位置解析不到 sequelize 包）。
- openpyxl 给导入服务的 xlsx 不能有列头含「网盘」的非 URL 列（mapColumns 会误判为 URL 列）——
  专用导入表列名：资源名称/资源类型/分享链接/发布时间。

## 最终库内状态（2026-10-10 23:29）
- source=excel 共 39292 行（本次 35085 + 09-30 波次 4207）
- 全库刮削状态：unmatched 46087 / matched 3350 / not_found 39
- 待建树队列：35067（cron 每 2 小时 1000 条消化）
