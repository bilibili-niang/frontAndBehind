# share-item-backfill（item 化存量回填脚本组）

需求文档：`.docs/09-22/资源item化模型重构需求实现文档.md` 步骤 3（存量识别回填，执行者 = ZCode agent）。

## 三段式工作流

1. **导出**（脚本跑）：`export-trees.mts` 把「上架+活链+有树」资源导出为识别批次 `batches/batch-XXX.json`
   （每批 25 条，含 treeText 全路径缩进行；跳过 share_item 已有条目的资源，幂等增量）
2. **识别**（ZCode agent 跑）：读批次文件 → 识别 item（title/kind/seasonNumber/confidence/paths，
   剧集按季拆分，D1）→ 写 `identified/batch-XXX.items.json`；存量 share_film 已有刮削且核对匹配的
   标 `match:{verified:true}`（需求2：已有刮削信息经 AI 校验复用）
3. **落库**（脚本跑）：`apply-items.mts --batch batch-XXX` → 证据路径程序化回验（无效路径剔除）→
   元数据优先级「agent 校验复用 > agent 核对 ID > 按 kind 刮削（tmdb/RAWG/Google Books）」→
   规范化写入：`share_item` 条目按 groupKey resolve-or-create + `share_item_map` 挂边（语义见下节）

## 规范化模型后的写入语义（2026-09-23 起）

不再「一条资源一行 item」，改为条目实体 + 关联边表。条目 `share_item` 以 `groupKey`
（脚本导入后端 `service/Share/shared/itemGroupKey` 同源计算，外部 ID 在手走 `e:` 键、否则走 `t:` 规范标题键）
resolve-or-create；已存在时做**元数据合并**：可空字段 null 才补、`matchStatus` 只升不降
（verified>matched>pending/notFound）、`matchConfidence` 冲突取高者，不覆盖既有非空值。
随后向 `share_item_map`（uk itemId+shareId）resolve-or-create 挂边；边已存在时 `evidence.paths`
做并集（去重保序）、`contentConfidence` 取新。`--dry` 全程只读：findOne 模拟 resolve，
合并判定照算、只统计「将发生」的创建/合并数，不落任何写。

## 用法（backend/apps/crossPlatformBackend 目录下）

```bash
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/export-trees.mts --batches 3
# agent 识别 batches/batch-001.json → 手写 identified/batch-001.items.json
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001 --dry   # 先验
../../node_modules/.bin/tsx ../../../.temp/share-item-backfill/apply-items.mts --batch batch-001         # 落库
```

## 状态台账

| 日期 | 动作 | 结果 |
|------|------|------|
| 2026-09-23 | 脚本骨架创建 | export-trees / apply-items 两脚本 + 本 readme |
| 2026-09-23 | batch-001 识别+落库 | 25 资源 → 44 item 全 matched（TMDB 真实 ID 命中），dry 三轮迭代修校验（目录尾斜杠/NBSP 归一/前导空格候选集） |
| 2026-09-23 | batch-002 识别+落库 | 25 资源 → 92 item（77 matched/14 notFound/1 pending），标题党资源按内容识别（赌圣→16 短剧等），多季剧集包按季拆分 |
| 2026-09-23 | skip 名单 | skip-no-tree.json：542 条两轮补树仍无树（需码/风控），按 D3 不识别不出 item |
| 2026-09-23 | 基建 | TMDB fixedIp 过期修复（doh.pub 解析新 CloudFront IP 更新 cron_config） |
| 2026-09-23 | batch-005/006/008 识别+落库 | 115+80+66 item（风骚律师/火线/王冠/黑镜/纸钞屋/真探/浴血黑帮/神探夏洛克/冰血暴/曼达洛人/继承之战/最后生还者游戏），路径校验揪出 13 处推测目录名错误 |
| 2026-09-23 | 首页兜底组下线 | 用户截图反馈首页仍是合集卡：根因是无 item 资源走 id- 兜底组渲染旧 tmdbMeta。后端删兜底组+快路径+countItemGroups，dev total 2432→165，浏览器全回归 |
| 2026-09-23 | **生产库回填** | SSH→admin-prod 容器内 apply 6 批 479 item（batch-004 源文件先由 rebuild-batch-src.mts 重建），dry 与 dev 逐批一致；batch-002 首轮 15s 刮削超时中断后幂等重跑补齐；生产 total 2521→2550 |
| 2026-09-23 | 脚本改造 | apply-items 迁移规范化模型（groupKey 条目实体 + share_item_map 边表，写入语义见上节；旧 uk(shareId,title,kind,seasonNumber) upsert 废弃），--dry 改为真只读 |

累计：483 item / 覆盖 136 资源（batch-001/002/004/005/006/008 已落库；batch-003/007 无产物——003 编号历史空洞，007 与 006 内容重复导出）。

后续批次注意：
① 识别时对显示截断的文件行用其父目录路径作 evidence（校验集合含目录两种形态）；推测目录名前先用 python 从树里取真实目录名（多批次实测猜年份/空格必翻车，路径回验会兜底剔除，但要重跑）；
② 空壳引流资源（apk/二维码/无视频）不出 item，但会反复占用批次位——已发现的三个（09a8d8cc 怪奇物语、291c7d6f 暗黑、ce66c6af 暗黑）暂时无 skip 机制，建议下轮给 export-trees 加「无视频文件资源跳过」；
③ export-trees 编号已修为 max+1（原按目录文件数累加会覆盖同名旧批次，曾致 batch-004 导出被覆盖；覆盖后的源文件用 `rebuild-batch-src.mts --batch batch-XXX` 按识别产物 shareId 集合重建）；
④ TMDB 请求走 cron_config.fixedIp，失效时用 doh.pub 解析新 CloudFront IP 更新（2026-09-23 已修一次）；
⑤ 生产回填路径（本机连不上生产 MySQL 3306）：SSH（`sshexec.py`，凭证见 `.docs/服务器信息.md`）→ 宿主 cp 脚本到 /tmp/bf 并把 import 改成容器内绝对路径（`sed 's|\.\./\.\./backend/apps/crossPlatformBackend/|/app/apps/crossPlatformBackend/|g'`）→ `docker cp` 进容器 → 容器内 `docker exec -w /app/apps/crossPlatformBackend admin-prod ../../node_modules/.bin/cross-env NODE_ENV=production ../../node_modules/.bin/dotenv -e .env.production -- ../../node_modules/.bin/tsx /tmp/bf/apply-items.mts --batch batch-XXX`（dotenv 后必须 `--`，否则 --batch 被 dotenv-cli 吞掉）；apply 顺序写、单条刮削超时（15s）会整批中断，幂等重跑即可；SFTP 上传用 `sftpput.py`（远端路径写相对名，Git Bash 会把 `/home/...` 参数篡改成 Windows 路径）。

## 注意

- 前置：`share_item` + `share_item_map` 表已建（规范化模型，步骤 2；缺 `share_item_map` 时落库必报错）
- 树导出对 `fileTree.fileCount` 不信任（存储值不可信），真实文件数递归现算
- 识别产物路径必须来自批次文件 treeText 的原样行（apply 会程序化回验，无效路径剔除计数）
- 大树截断 800 行/条，截断标记行 `...` 开头不参与路径校验
| 2026-09-24 | batch-010 识别+落库 | 22 资源（3 空壳跳过）→ 54 item（37 新建+12 合并/重放时 19+6），53 matched/1 notFound；TLOU 剧集 3 资源归并 3 版本、TLOU 游戏 6 资源归并、绝命毒师 S1-5 全季合并至 5 版本、纸钞屋西 S1-5+韩 S1-2、无间道三部曲（文件名 tmdbid 直采）；**坑：生成器 shareId 写了 8 位前缀致 apply 全判无效路径，dry 拦截后改回 32 位全 id**；make-batch-010-items.py=目录前缀程序化取真实路径，告别手打路径 |
| 2026-09-25 | **旧 LLM 识别数据迁移** | migrate-legacy-films.mts：share_film×map（旧三级模型持久化的 LLM 识别结果，works JSON 落库前被剥离）→ share_item 重放。dev 3250 资源/条目 4403/首页 2548 部；**生产 3470 资源/条目 4583/首页 2696 部**。tmdbId<=0 的 1789(dev)/1861(prod) 条旧未命中边跳过不造噪音。幂等：groupKey findOrCreate，重放安全 |
| 2026-09-25 | **batch-011 收官：D6 覆盖率 100%** | 有树资源 2404 条全部有条目（仅剩 2 条 apk 空壳，export-trees 空壳过滤落实后待识别 0）。batch-011：3 资源 12 item（7 部短剧合集/异国日记漫画/猩球崛起新世界+老三部曲），5 matched/7 notFound（短剧无 TMDB 属预期）。export-trees 补两处：①已完成资源从边表取（规范化后 share_item 无 shareId 列）②空壳过滤（非媒体扩展跳过，落实台账建议②）|
| 2026-09-25 | **磁力链接全量检测** | magnet-check-loop.sh：生产 1587 条 MAGNET 链接定向批量 link-check（ids 定向 + limit=50/轮，32 轮约 35 分钟）。终态：**1524 格式有效 / 63 格式非法 / 0 待检测**。坑：①link-check 默认 limit=20 必须显式传 50 ②LEFT 查询偶发空响应应重试而非退出。dev 库未跑（同款脚本改 API 地址即可）|
| 2026-09-25 | 生产建树推进启动 | cron treeRefresh 首轮 + 手动触发，导入资源已建树 2030 条（TIANYI 500/批推进中）。工作树推进速率：约 500-700 条/小时。待全量 ~2.3 万条完成后，条目管理页可复核错配 |
| 2026-09-26 | **本地并行建树+识别脚本** | local-tree-identify.mts：本机直连生产库（122.51.117.18:23303 端口映射），本地代码跑「verifyPanLink→建树→LLM 识别→syncShareItems」全流程，与生产 treeRefresh cron 天然错开（本脚本按 createdAt DESC 从最新端推进，生产 cron ASC 从最旧端推进，互不重叠）。local-tree-test.mts=2 条天翼资源直测；local-progress.mts=进度统计。.temp/tree-refresh-seed.json=treeRefresh cron 建任务 body 存档。坑：脚本必须 `--batch=` 参数化小批量跑，单进程全量跑会长时间占库连接 |
