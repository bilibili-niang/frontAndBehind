# AI 资源类型清洗遗留任务与后续计划

> 日期：2026-09-20
> 作者：0920-ai-content-clean 会话
> 状态：**T1 全部完成 + bangumi 反代补建（2026-09-21 凌晨）**——三反代（gbooks/rawg/bgm）+ 双 key 落库，Google Books / RAWG / Bangumi 富化全链路实测复活；仅剩 T4（M5 立项，独立需求）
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

### T1 CF Worker 反代 ✅（2026-09-20 深夜完成，含 RAWG key）

**执行记录**（ZCode 浏览器自动化 + 用户登录协作）：

1. Cloudflare Dashboard（用户登录）→ 通过 dashboard 会话 cookie 直调 v4 API 完成：上传 `gbooks-proxy` / `rawg-proxy` 两个 Worker（通用反代代码，透传 path+query）、建 zone DNS（A 192.0.2.1 proxied 占位）+ Worker Routes（`gbooks/rawg.fight4beauty.com/*`）。注：`POST /accounts/{id}/workers/domains` 在 dashboard 同源代理返回 405，用 DNS+Route 经典组合等效
2. RAWG key（用户注册 rawg.io @icestone 拿 key）已写入两库 `rawg_config.apiKey`；`gameProvider` 改为 config.apiKey 优先 + env 兜底，**并修正 API 路径 `/games` → `/api/games`**（官方现状，旧路径 404；实测反代搜索 The Last of Us 返回 10 条 ✓）
3. Google Books：匿名共享配额被 Workers 出口段打爆（稳定 429），`googlebooksProvider` 已加 `googlebooks_config.apiKey` 支持；Google Cloud 项目 disco-ethos-425609-a9 已启用 Books API 并创建 key（首次误抓历史 key——正确 key 为 AIzaSyCbQ..._-90，用户手动创建后提供）。双 key 已写入本地+远程两库 cron_config，provider 端到端实测：Google Books 命中 Re:ZERO Vol.7（长月达平/Yen Press）、RAWG 命中 Elden Ring ✓。**追加：bangumi 反代补建**（记忆中「反代就绪」实为未部署，生产 meta-search-all 的 bangumi 源一直 FAIL）——bgm-proxy Worker 同款部署 + bgm.fight4beauty.com 绑域 + bangumi_config 落两库，生产 search-all 实测 bangumi OK 10 条 ✓

### T1 原 CF Worker 反代说明（已完成，操作细节留档）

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

### T2 线上库存量清洗 ✅（2026-09-20 22:18 完成）

**问题**：M4 写库只覆盖本地库；线上库（admin_project@23303）的 1789 条伪影片边仍是旧 movie 占位，且三列未建 → 线上 C 端 detail 接口报 `Unknown column 'extraMeta'`（生产故障，works/list 接口不受影响）。

**执行记录**（`.temp/ai-content-clean/run-remote-apply.py`，paramiko；文档原命令有四处偏差，实测修正如下）：

1. **代码已在服务器**：webhook 部署在 push 时已 git pull 到 154450d5，无需手动 pull（服务器 .git 属 root，ubuntu 手动 pull 有 deploy key 环境问题）
2. **不能在容器内跑**：容器只挂载 `backend/ -> /app`，仓库根的 `.temp/` 容器内不可达（文档原命令 `../../../.temp/...` 在容器内解析为 `/.temp`）；改在**宿主直接跑**（宿主 node v20 + `backend/node_modules/.bin/tsx`）
3. **DB 连接需覆盖**：宿主解析不了 docker 网络名 `mysql`（.env.production 的 DATABASE_HOST），须前置 `DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303`（dotenv 不覆盖已有 env）
4. **日志权限**：宿主 `src/logs/` 属 root，ubuntu 跑 log4js 初始化 EACCES；用 `echo 密码 | sudo -S -p '' env PATH=$PATH ...` 以 root 身份继承 PATH 执行

**结果**：ensureColumns 补三列 → detail 接口立即恢复；写库 类型变更 530 + 仅标记 250（conf≥0.7），低置信 1009 跳过；伪影片终态分布 movie=955 / tv=374 / book=178 / software=156 / game=55 / music=33 / comic=26 / course=12。验证：线上 detail/works/list/health 全 200。

### T3 C 端视觉回归 ✅（2026-09-20 22:4x 完成）

**过程发现**：本地库已被恢复到清洗前状态（三列丢失、伪影片 movie=1265 旧态、且 film.id 与判定 jsonl 不同源——apply 输出「film 行缺失 1730」）。处理：

1. 新增 `.temp/ai-content-clean/remap-judgments.mts`：按 (shareId, filmTitle, tmdbId) 把旧判定 jsonl 重映射到当前库 filmId（9850/9852 成功，2 条缺失），输出 `content-type-judgments-2026-09-20-local2.jsonl`
2. `apply.mts --tag local2` 重跑：类型变更 1161 + 标记 569 全部命中（缺失 0），终态分布与首次 M4 一致（book=410 / software=281 / comic=65 …）
3. 浏览器实测（本地 3279/3300，样本 `87b028e415dd49009c899d6ecc124af1`）：「包含作品」区漫画卷正确显示「书籍/漫画」角标 + cleanTitle 纯文本行（弱视觉、无海报），暗色/亮色双主题角标对比度良好；纯影视样本（`0255bbfd…`）海报卡形态不变无回归

**注意**：本地库若再次被恢复/重建，重跑 `remap-judgments.mts` + `apply.mts --tag local2` 即可（幂等）。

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
- [x] T2：线上库清洗 ✅（2026-09-20 夜，详见 §T2 执行记录）
- [x] T3：C 端视觉回归 ✅（暗色/亮色 + 纯影视无回归，详见 §T3）
- [ ] T4：M5 需求立项（下次 works 质量复盘时）
