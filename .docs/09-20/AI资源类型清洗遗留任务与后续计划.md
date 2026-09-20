# AI 资源类型清洗遗留任务与后续计划

> 日期：2026-09-20
> 作者：0920-ai-content-clean 会话
> 状态：**进行中**（M2/M3 代码与本地库 M4 已完成并推送部署；本文档登记剩余待办）
> 关联：[AI资源类型清洗与多领域元数据匹配需求.md](AI资源类型清洗与多领域元数据匹配需求.md)（需求全文与里程碑定义）

---

## 1. 背景与当前状态

2026-09-20 当日完成 M2（kind 路由 + LLM 判定 dry-run）、M3（googlebooksProvider + 手动匹配接通 game）、M4（本地库存量写库）三个里程碑，三次提交均已 push 并经 webhook 自动部署验证（生产 health 200）：

| Commit | 内容 |
|---|---|
| `a80ba987` | M2：ShareFilm 枚举扩展 + enrich kind 路由 + comic 识别 + C 端纯文本降级 + dry-run 脚本 |
| `709d429b` | 群聊登记补记 |
| `68aaa997` | M3/M4：googlebooksProvider（熔断）+ extraMeta 透传 + game 接通 + apply.mts 写库脚本 |

**本地库写库已完成**：置信分级 conf≥0.7 写 1730 条（1161 类型变更 + 569 判定标记），低置信 59 条跳过；伪影片行终态分布 book=410 / tv=347 / software=281 / movie=385 / other=95 / game=91 / comic=65 / course=64 / music=52。

脚本与报告全部在 `.temp/ai-content-clean/`（dry-run.mts / apply.mts / verify-works.mts / report/，详见其 readme.md）。

---

## 2. 遗留任务清单

### T1 CF Worker 反代（前置：需用户 Cloudflare 账号操作）

**问题**：Google Books（www.googleapis.com）/ RAWG（api.rawg.io）/ Open Library 国内直连全部被墙（2026-09-20 实测 000），领域 API 富化当前处于熔断跳过态。

**操作步骤**：

1. Cloudflare Workers 建两个反代（模式同 Bangumi 反代先例 `bgm.fight4beauty.com`）：
   - `api.rawg.io` → 例如 `rawg.fight4beauty.com`
   - `www.googleapis.com` → 例如 `gbooks.fight4beauty.com`（Worker 需透传 path 与 query，注意配额）
2. RAWG 还需 API key：https://rawg.io/apidocs 注册（免费 20k 次/月），配置到 backend `.env` / `.env.production` 的 `RAWG_API_KEY`（`gameProvider` 未配置时会抛明确错误）
3. 写 cron_config 配置（本地+远程两库，KV JSON）：
   - `googlebooks_config` = `{"host":"https://gbooks.fight4beauty.com"}`
   - `rawg_config` = `{"host":"https://rawg.fight4beauty.com"}`
   - 无需改代码、无需重启（`resolveHost` 5 分钟缓存自动生效；googlebooks 熔断 10 分钟后自愈）
4. 验证：管理端手动匹配弹窗搜游戏名出 RAWG 结果；对一条 book 伪影片行重跑审查看海报/作者回填

### T2 线上库存量清洗（前置：68aaa997 已部署 ✅）

**问题**：M4 写库只覆盖本地库；线上库（admin_project@23303）的 1789 条伪影片边仍是旧 movie 占位。

**操作步骤**（判定报告已随 commit 入库，服务器 git pull 后文件就在）：

1. 服务器容器内执行（参照 `sync-series-full.ts` 先例；容器内 `.env` 的 127.0.0.1 是死配置，真配置在 `.env.production`）：

   ```bash
   cd /opt/projects/frontAndBehind && git pull
   docker exec -it admin-prod bash
   cd /app/apps/crossPlatformBackend
   NODE_ENV=production ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts --dry   # 先核对统计
   NODE_ENV=production ../../node_modules/.bin/tsx ../../../.temp/ai-content-clean/apply.mts         # 正式写库
   ```

2. `apply.mts` 在 `NODE_ENV=production` 时自动读 `.env.production`，并自动补 contentTypeSource/contentConfidence/extraMeta 三列（幂等；若部署时 sync 已建列则跳过）
3. 验收：终态分布与本地一致（book≈410 / software≈281 / comic≈65 量级）；线上 C 端任一「网文书包」资源详情页出现纯文本内容行

### T3 C 端视觉回归（前置：无，随时可做）

**问题**：纯文本降级行只做了数据层验证（findShareWorks 返回 book/comic(伪) + extraMeta），未实机截图。

**操作步骤**：

1. 本地起 `pnpm adminFront:dev`（3300）+ `pnpm adminBackend:dev`（3279；注意现跑着的 3279 进程是旧代码，需重启加载三列 model）
2. 打开已验证样本资源详情页（本地库 shareId 前缀 `87b028e4` / `64afe3a6` / `b2317a4b`，各含 6~9 条非影视边）
3. 检查：「包含作品」区影视海报卡与非影视纯文本行（类型角标+标题，虚线分隔弱视觉）并存；暗色模式下角标对比度；`works` 为纯影视的老资源无回归

### T4 M5 提链准入门槛（独立需求，待立项）

**问题**：本次清洗只治存量与新链路路由；works 提链入口（CodeReview extractWorks 的识别质量）还会持续产出低置信边（低置信层抽检通过率仅 ~80%）。

**方向**（下次 works 质量复盘时评审）：

- dry-run 判定的 confidence 门槛回灌提链：works 项 kind 置信不足时不建边（或只建纯文本）
- 「作者：」后缀 / 「小说」尾词 → book 强规则（抽检 #63/#65 两例可被消灭）
- 领域 API 可用后，works 提链即接 googlebooks/RAWG 首选命中

---

## 3. 风险与注意

| 项 | 说明 |
|---|---|
| apply.mts 的 DAY 常量 | 当前写死 `2026-09-20`（对应 report/ 内 jsonl 文件名）；未来重判新批次时需同步改 |
| 线上写库时点 | 避开容器重启窗口即可（纯 UPDATE film 行，无锁表风险；1161+569 条本地实测秒级） |
| googlebooks 熔断 | 被墙时每 10 分钟重试一次（每次 15s 超时）；反代配好后自动恢复，无需干预 |
| 低置信 59 条 | 刻意跳过未写库（抽检通过率仅 ~80%），保持 movie 占位被前端剔除；T4 立项后可重判 |

---

## 4. 后续行动

- [ ] T1：用户建 CF Worker ×2 + RAWG key → cron_config 写配置 → 验证富化复活
- [ ] T2：服务器容器内跑 apply.mts（--dry 先核对）→ 线上分布核对
- [ ] T3：本地起 dev 浏览器截图回归（暗色 + 明色）
- [ ] T4：M5 需求立项（下次 works 质量复盘时）
