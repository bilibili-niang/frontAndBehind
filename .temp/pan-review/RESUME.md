# pan-review 任务中断档案（2026-11-24 15:12 初版 / 17:50 更新）

## ⚠️ 17:50 状态：任务 1/3 完成，任务 2 因本机 DNS 间歇故障（ENOTFOUND 时好时坏）暂停

- **已回补 828 条提取码**（从 URL `?pwd=` 捕获 → extractCode 字段，17:05）——续跑时官方队列会带码重探
- 官方补树（scope=noTree）批次 1/2 已完成（基本全失败：DNS 故障窗口 + 百度骨架页风控），批次 3 到 229/1000 中止；**失败行无哨兵，续跑自动重探**
- 清单：no-code-baidu-resources.txt（1,169 条无码行，826 条其实 URL 带码已回补，剩 343 条真无码）
- 续跑前置条件：本机 DNS 恢复（`nslookup pan.baidu.com` 稳定返回）→ 起后端 → 循环触发 scope=noTree 批次至 total=0
- 判定软删（170 条已标）与恢复 cron（已恢复）均已做完，无需重复

---

以下为 15:12 初版档案（部分已完成，以本节为准）：

## 当前进度

| 步骤 | 状态 |
|------|------|
| 任务1：全量上架 + 未删除 | ✅ 完成（26,082 条重上架，deletedAt 本就全空） |
| 任务2：夸克/OTHER/PAN_115 三遍建树 | ✅ 完成（38 条，建树 4、失效 3） |
| 任务2：阿里三遍建树 | ⏳ pass3 进行到 931 条时中断（pass1/2 完成） |
| 任务2：百度三遍建树 | ⏳ pass1 完成 3,021/3,059；pass2 到 330 时中断；pass3 未开始 |
| 任务2：失败判定 + 软删 | ❌ 未执行（finalize-deletions.mts） |
| 任务3：7 条未审查资源 | ✅ 完成（全部 passed，剩余未审查 0） |
| 收尾：恢复本地 cron_job | ❌ **未做！本地 26 条定时任务仍处于禁用状态** |

## 中断时各遍次文件行数

- baidu pass1: s0=1511 + s1=1510（pass1 视为完成，最多 38 条漏探，续跑 pass2 会自动覆盖）
- baidu pass2: s0=185 + s1=145（进行中）
- aliyun pass3: 931（进行中）

## 续跑步骤（按顺序执行）

```bash
cd backend/apps/crossPlatformBackend

# 1. 阿里 pass3 收尾（并发 2 防风控）
npx tsx ../../../.temp/pan-review/fetch-trees.mts 3 2 ALIYUN

# 2. 百度 pass2 收尾（双分片）
npx tsx ../../../.temp/pan-review/fetch-trees.mts 2 8 BAIDU 0 2
npx tsx ../../../.temp/pan-review/fetch-trees.mts 2 8 BAIDU 1 2

# 3. 百度 pass3
npx tsx ../../../.temp/pan-review/fetch-trees.mts 3 8 BAIDU 0 2
npx tsx ../../../.temp/pan-review/fetch-trees.mts 3 8 BAIDU 1 2

# 4. 失败判定（先预览看数字，确认后加 --apply 软删）
npx tsx ../../../.temp/pan-review/finalize-deletions.mts
npx tsx ../../../.temp/pan-review/finalize-deletions.mts --apply

# 5. 恢复本地定时任务（必须做！）
npx tsx ../../../.temp/pan-review/restore-cron.mts
```

## 判定规则（已定稿，写在 finalize-deletions.mts）

- **删除（标 deletedAt）**：linkStatus=2（平台明确判定失效：cancelled/forbidden/链接不存在）
- **保留**：linkStatus=1 有效（含需提取码/页面缺 shareid/uk/阿里列目录空——后者在 429+0 建树背景下判定不可靠，全列报告待复核）
- **保留**：linkStatus=3 检测异常 / 0 未检测（不确定不判死）

## 关键事实备忘

- 一切只写本地库 127.0.0.1:3306/admin_project；远程生产库除黄金保留期配置外未动过
- 本地后端进程已停；探测走独立脚本直接 import 后端探测链（tsx 按 app tsconfig 解析 @/ 别名）
- 百度单条 p50 耗时 15s → 已用 budgetMs=6000 + 双分片（提速 ~5 倍）；阿里 429 敏感，并发必须 ≤2
- 进度逐条落在 .temp/pan-review/tree-progress-pass*.jsonl，尝试计数在 tree-attempts*.json
