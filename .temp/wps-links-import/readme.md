# wps-links-import · .docs/wps 网盘链接清单导入（2026-09-30）

## 是干什么的

把 `.docs/wps/` 下两份 WPS 文档（站长分享合集：夸克 38 页 + 迅雷 19 页）里的网盘链接
提取洗净，走管理后台 Excel 导入功能（`ShareExcelImportController`）录入站点。

## 文件

| 文件 | 说明 |
|------|------|
| `extract-and-build.mts` | 提取+建表脚本：UTF-16LE 游程扫描 .wps 全文 → 按 URL 切分取标题 → 去重 → exceljs 生成 `wps-links.xlsx`（名称/网盘链接两列，表头命中导入服务的列映射） |
| `wps-links.xlsx` / `pairs.json` | 全量 930 行导入产物 / 提取明细 |
| `wps-links-small.xlsx` / `pairs-small.json` | 5 行小批量试跑件 |
| `token.txt` | dev 后端登录 token（临时，勿提交后复用） |

跑法：`cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/wps-links-import/extract-and-build.mts`

## 提取口径（要点）

- 只导 **QUARK**：`PLATFORM_PATTERNS` 无 XUNLEI 模式，迅雷链接会落 OTHER 脏平台
  （OTHER 平台 09-29 已全量硬删清场，不引入新 OTHER）——迅雷 115 条留待平台枚举扩容后单独决策
- 链接正则锚定 12 位 hex 完整匹配，尾随字母数字 = 游程截断噪声，弃（1 条）
- 标题 = 两链接之间的文本段（剥 HYPERLINK 域残留/URL 显示文本/「链接：」标记），
  质量门：≥2 个 CJK 字符（滤 `Excel" :`、`（2020）` 类噪声，弃 17 条）
- 跨文档按链接 id 去重（迅雷文档内 75 条夸克链接全部与主文档重复）

## 导入结果（2026-09-30，dev 后端 3279 → 远程库）

| 步骤 | 结果 |
|------|------|
| preview（930 行） | 可导入 922，dbExists 8（4 条历史已存在 + 4 条小批量），全部 QUARK/有效 |
| 小批量 5 行试跑 | 新增 4 / 重复 0 / 失败 0，字段全对（status=0 上架、linkStatus=0 未检测、source=excel） |
| 全量导入 | 新增 922，chunk 日志 200×4+122 无失败；会话合计入库 926 = 4+922，urlHash 零重复 |

## 后续（2026-09-30 深夜已全部完成）

- **条目识别挂边 ✅**：880 distinct 标题 7 批子 agent 识别（{i, ct, k, conf}，个别乱码标题
  还原了原作），`apply-wps-items.mts` 挂边——新建条目 794 + 复用 132（含与 0928 批次同键
  复用 8），926 条边零跳过；共条目引用计数与 0928 语义一致
- **TMDB 富化 ✅**：`enrich-standalone.mts` 独立进程（dev 后端内存任务反复被重启杀掉后的
  替代方案，直连 tmdbMetaService，逻辑与 ItemEnrichJob.enrichOne 同源）两轮收割：
  matched 178 / notFound 343 / pending 281（other 类不刮削，设计内终态），失败 0
- 链接验活：linkStatus=0 交给生产验活任务自然覆盖

## 富化踩坑（本轮新增）

- **dev 后端内存任务不可靠**：SequentialItemJob 状态在内存，后端进程被并行会话的 tsx
  watch 重启就静默丢任务（当晚两次：19:48 / 22:45 各卡死一次）——长批量跑批一律用
  独立进程直连服务层（`enrich-standalone.mts` 模式），不走 HTTP 触发的后端任务
- 识别产物可能有乱码/截断标题（wps 游程噪声传导），子 agent 能检索还原大部分
- TMDB 反代偶发 15s 超时，失败行保持 pending，重跑脚本幂等收割

## 坑

- `share_item_map.evidence` 是 JSON 列（裸字符串插入报 Invalid JSON text）、边表主键 id 无默认值——0928 已有同类教训，本轮在挂测试边时再次踩中
- app_log 的 dbAppender 异步写有乱序（chunk 日志与完成日志交错），核对任务结果以库计数为准
- .wps 提取按「可打印字符游程」启发式，URL 尾随截断/标题粘连是主要噪声源，靠完整性校验+质量门兜住
