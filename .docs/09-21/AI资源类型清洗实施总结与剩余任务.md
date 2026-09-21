# AI资源类型清洗实施总结与剩余任务

> 日期：2026-09-21
> 作者：0920-ai-content-clean 系列延续会话
> 状态：**已实施**（M1~M4 与 T1~T3 全部落地并上线；剩余任务见 §5）
> 关联：[AI资源类型清洗与多领域元数据匹配需求.md](../09-20/AI资源类型清洗与多领域元数据匹配需求.md)（需求全文）、[AI资源类型清洗遗留任务与后续计划.md](../09-20/AI资源类型清洗遗留任务与后续计划.md)（任务清单原始登记）

---

## 1. 背景与目的

works 边混入大量非影视内容（漫画 zip 被 archive 兜底成 movie、带货课程伪影片、误匹配边等），单一影视模型无法承载。经 2026-09-19/20 两轮派对评审，用户拍板「**不清洗删除，走 AI 类型判定 + 按类型路由领域 API 匹配**」：影视→TMDB、书籍/漫画→Google Books、游戏→RAWG，其余降级为纯文本展示，信息不丢失。

本文档汇总该需求的最终实施结果（截至 2026-09-21）——**M1~M4 + T1~T3 + §5.4 HMAC 加固全部上线**——与剩余 3 项任务，作为后续维护与 M5 立项的入口文档。

## 2. 结论（先说结论）

- **核心链路已全量上线**：类型判定（code 规则 + LLM 兜底）→ kind 路由 → 领域 API 匹配 → C 端分级展示（影视海报卡 / 非影视纯文本行）
- **三个领域源全部经 Cloudflare Workers 反代复活**：Google Books（`gbooks.fight4beauty.com`）、RAWG（`rawg.fight4beauty.com`，含 key）、Bangumi（`bgm.fight4beauty.com`），生产实测全部命中
- **数据已清洗**：本地库 1730 条 + 线上库 780 条伪影片边完成类型落库；线上 detail 接口的 `Unknown column` 故障已随三列补齐修复
- **§5.4 HMAC 加固已落地**（2026-09-21）：三个反代 Worker 改加 X-Proxy-Timestamp + X-Proxy-Signature 验签；后端 provider 自动算签；密钥存 cron_config `proxy_secret`（CLAUDE.md §6 零兜底单一数据源）；密钥 64 字符 hex 由 `set-proxy-config.mts` 自动生成首次打印，运维粘到 CF Dashboard Vars.PROXY_SECRET
- **剩余任务收敛（2026-09-21 晚运维 + 深夜 M5）**：§5.4 运维侧（Worker 部署+密钥）、§5.2（lain 域）、§5.3（key 加固）、§5.5（低置信重判 no-op）**全部执行完毕**；M5 提链准入门槛四 stories 亦已实施（§5.1）；本需求全链路闭环，唯余可选项 §5.3 书籍卡化

## 3. 需求摘要

### 3.1 数据画像（清洗前）

| 指标 | 数值 |
|---|---|
| share 总量 / 有作品边 | 3162 / 3257（59% 为多边资源） |
| share_film_map 边总数 | 本地 9852 / 线上 10066（注：本地 9852 是 M4 实施后口径；原始需求文档 §1.1 为 9853，差异 1 行疑为本地库被恢复覆盖）|
| 伪影片边（tmdbId≤0） | 1789 条 / 涉及 684 share |
| share_film.mediaType 枚举 | 扩展为 movie/tv/game/book/comic/software/course/music/other |

### 3.2 三层处理流程

```
works 边 → ① kind 识别（CodeReview 纯规则默认引擎，零成本；新增 comic 识别）
        → ② 领域 API 路由（movie/tv→TMDB；game→RAWG；book/comic→Google Books；
           software/course/music/other→不匹配纯文本展示）
        → ③ LLM 兜底（仅 kind=other 或 API 未命中或低置信；复用 llmClient 三适配器）
        → 落库 share_film（mediaType + contentTypeSource/contentConfidence/extraMeta 三列）
```

### 3.3 展示分级（C 端「包含作品」区）

| 内容 | 展示形态 |
|---|---|
| 已匹配影视/游戏（tmdbId>0） | 可点海报卡（≥2 张才渲染，单卡语义由顶部详情卡承载） |
| book/comic 等非影视（tmdbId≤0 伪 ID 行） | 纯文本行：cleanTitle + 类型角标（书籍/漫画/课程…）+ sizeHint，弱视觉、不可点 |
| 低置信（confidence<0.7） | 维持 movie 占位被前端剔除（T4 重判后可恢复） |

## 4. 已完成清单（按里程碑）

| 里程碑 | 内容 | Commit | 验证 |
|---|---|---|---|
| M1 | 需求评审定稿（方案 A 枚举扩展 + 三层流程） | — | 派对评审 v2 read-back |
| M2 | 枚举扩展 + enrich kind 路由 + comic 识别 + C 端纯文本降级 + dry-run 脚本 | `a80ba987` | code-review 单测 23/23 绿 |
| M3 | googlebooksProvider（熔断）+ extraMeta 透传 + 手动匹配接通 game 来源 | `68aaa997` | 本地 provider 实测 |
| M4 | 本地库存量写库（类型变更 1161 + 标记 569，低置信 59 跳过） | `68aaa997` | 终态分布 book=410/software=281/comic=65… |
| 纠偏 | **initDatabase 的 sync 不建新列**——三列改手写迁移 + dry-run/apply 支持 `--tag` 隔离多库判定 | `154450d5` | 远程库核验（10066 边、三列未建） |
| T2 | **线上库清洗**：补三列（修复 detail 接口 `Unknown column 'extraMeta'` 生产故障）+ 写库 530 变更/250 标记 | `b4c4e492`（脚本 `run-remote-apply.py`） | 线上 detail/works/list/health 全 200；终态 movie=955/tv=374/book=178/software=156… |
| T3 | **C 端视觉回归**（本地库被恢复后经 `remap-judgments.mts` 重映射重写库）：暗/亮双主题角标 + 纯影视资源无回归 | `b4c4e492`（脚本 `remap-judgments.mts`） | 浏览器实测样本 87b028e415dd / 0255bbfd |
| T1 | **领域 API 反代**：Cloudflare Workers `gbooks-proxy`/`rawg-proxy`/`bgm-proxy` ×3 部署绑域；RAWG key 与 Google Books key 写入两库 cron_config；provider 支持 `apiKey`、修正 RAWG 路径 `/api/games`、补建 bangumi 反代 | `1d0dca2f`、`1132a490`、`91b57471`（脚本 `set-proxy-config.mts`） | 生产 meta-search-all：game 10 条 Elden Ring ✓ / bangumi 10 条 ✓ / Google Books 命中 Re:ZERO Vol.7 ✓ |

### 4.1 运维备忘（复用路径）

- **线上库清洗/配置写入**：`.temp/ai-content-clean/run-remote-apply.py`、`set-proxy-config.mts`（宿主直跑 + `sudo env PATH` + `DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303` 覆盖；容器内不可达 `.temp`，文档原容器命令不可用）
- **本地库若再被恢复/重建**：跑 `remap-judgments.mts`（按 shareId+filmTitle+tmdbId 重映射判定）+ `apply.mts --tag local2`（幂等）
- **Cloudflare Worker 管理**：dashboard 会话 cookie 直调 `/api/v4/...`（`POST /accounts/{id}/workers/domains` 同源代理 405，用 DNS A 记录 proxied + Worker Routes 经典组合等效）

## 5. 剩余任务

### 5.1 M5 提链准入门槛（T4，独立需求立项）— ✅ **已实施（2026-09-21 深夜）**

- M5-1~M5-4 单提交全部落地（PRD 文末 §9 实施实录：落点/口径/验证），顺带修复 P5-8.8 回归（0917~0921 新资源 works 边断供，批量重审路径现已可修复该窗口资源）
- **问题**：works 提链入口（CodeReview extractWorks）仍会持续产出低置信边——本轮低置信层人工抽检通过率仅 ~80%；线上库低置信跳过 1009 条、本地 59 条维持 movie 占位被前端剔除
- **方向**：判定 confidence 门槛回灌提链（置信不足不建边或只建纯文本）；「作者：」后缀/「小说」尾词 → book 强规则；领域 API 可用后提链直接接 googlebooks/RAWG 首选命中
- ~~行动项~~（全部落地）：
  1. ✅ **confidence 门槛回灌**：`extractWorks` 输出 conf < 0.7 时不建边（仅落 evidence 到 aiReviewResult.rejectedWorks 待人工复核）
  2. ✅ **book 强规则扩展**：KIND_STRONG_RULES `作者：` 后缀 + `小说` 尾词（conf=1.0）；comic 强标记词 0.85
  3. ✅ **提链接 googlebooks/RAWG 首选命中**：game 走 RAWG 正命中直写正外部 ID（dice 守卫）；book 富化命中透传 contentConfidence；`nextPseudoId` 收窄到非影视域
  4. ✅ **资源类型准入**：judgeDroppable（纯课程/纯带货/伪标题）→ droppedWorks 剔除池

### 5.2 bangumi 海报域名被墙（可选优化）— ✅ **已落地（2026-09-21 晚运维）**

- bgm-proxy Worker 已绑 `lain.fight4beauty.com` 路由 + DNS A 记录（192.0.2.1 proxied）；provider 侧 `rewriteImageHost` 已部署（e7a08eb7）
- **实施修订**：Worker 端 lain 作为「公开图片域」跳过 HMAC 验签（浏览器 `<img>` 直连无签名头，原文案"不依赖 HMAC 验签"在原脚本上不成立）——实测 lain 图片直连 200 image/jpeg，bgm API 域验签不受影响

- **问题**：`bangumiProvider` 返回的条目海报 URL 为 `lain.bgm.tv` 域——API 走 bgm 反代已通，但**海报图片域名仍是被墙域**，前端 `<img>` 直连会裂图（动漫条目）
- **推荐方案**：**bgm-proxy Worker 扩展按 hostname 分流**（方案 A，比新建 lain Worker 更经济）
  1. Worker 路由增加 `lain.fight4beauty.com/*` → 同 Worker 处理，根据 `host` 判断上游：原 host `api.bgm.tv` → `api.bgm.tv`；新 host `lain.bgm.tv` → `lain.bgm.tv`
  2. `bangumiProvider.fetchDetail` 返回前对 `posterPath` 做域名替换：`posterPath.replace('lain.bgm.tv', 'lain.fight4beauty.com')`（仅 poster/backdrop 域做替换，不动其他 URL）
  3. CF Dashboard 绑 `lain.fight4beauty.com` 子域（同 `bgm-proxy` Worker 关联）
- **备选方案**：新建独立 `lain-proxy` Worker + 子域（成本更高、收益相同；不推荐）
- **影响面**：仅影响 Bangumi 来源条目的海报显示，数据（标题/简介）不受影响

### 5.3 线上存量 book 行的领域元数据富化（可选）— ✅ **已实施（2026-09-21 深夜，书籍卡化）**

- **数据层**：`enrich-books.mts` 对 book/comic 行按标题搜 Google Books 回填 poster/overview/year + extraMeta{authors,publisher,volumeId}；守卫=繁简折叠+卷号剥离后 dice≥0.35 或双向包含（防错配封面）；幂等跳过已有封面。本地 475 行 → 富化 50（35 行有封面），其余未命中/低相似维持纯文本；线上 204 行同脚本执行
- **展示层**：C 端 detail「包含作品」区有封面的 book/comic 行升级为海报卡（封面+书籍/漫画角标+年份/作者+简介，纯展示不可点——volumeId 跳转留 M6）；无封面维持纯文本行；书籍卡不受影视卡 ≥2 渲染门槛约束（单书资源不丢展示）
- **验证**：本地 dev 浏览器实测书籍卡渲染正常（封面/角标/作者/简介）

### 5.6 P5-8.8 回归窗口 works 边回填 — ✅ **已执行（2026-09-22 凌晨）**

- `backfill-works-edges.mts`：窗口（0917~0922）内已审资源 175 条定向重跑 review→enrich→attach，**145 条补上 works 边**（30 条无树可提、0 失败）；只补边不动审查结论
- 配套 enrich 增强：**系列名前缀重试**——合集单元标题为相对部名（「第6部：万罚朝中」）直搜 TMDB 必 miss，主搜失败且标题不含系列名时按「系列名+N（parseCnNumber 换算）→ 系列名+副题 → 系列名+原查询」三级换算重搜（TMDB 只认「电锯惊魂6」紧凑形态）；runner/批量/backfill 均传 franchiseTitle
- 生产视觉验证：星际之门 SG-1 详情页 S1~S10+电影 季卡墙 11/11 封面正常
### 5.4 Google Books key 安全加固（可选，建议做）— ✅ **已实施（2026-09-21）**

- **现状**：`AIzaSyCbQ...` key 无任何限制，且反代 Worker 对任意来源开放——存在被第三方盗用耗尽配额的风险（免费档 25k/day）
- **实施**（commit 见 §7）：
  1. ✅ **HMAC 验签工具** `backend/.../MetaProvider/proxySigner.ts`：单一密钥源 `cron_config.proxy_secret`（hex 64 字符）；`buildSignedHeaders(method, host, path, query)` 反代域名（`.fight4beauty.com`）自动签名，官方域名不签；secret 缺失抛 BusinessError(500) 不静默降级
  2. ✅ **三 provider 接入**：`googlebooksProvider` / `gameProvider` / `bangumiProvider` 全部走 `buildSignedHeaders`；POST 请求 method 进签名（body 不签——TLS 保护 + Worker 必原样转发）
  3. ✅ **单测覆盖** `backend/.test/crossPlatformBackend/unit/service/proxy-signer.test.ts`：9 用例覆盖签名/排序/域名识别/缺失抛错/method 大小写不敏感
  4. ✅ **运维脚本** `.temp/ai-content-clean/set-proxy-config.mts` 扩展：自动生成 64 字符 hex 密钥并存 cron_config；首次打印到 stdout；env `PROXY_SECRET` 覆盖支持；DB 沿用旧值支持
  5. ✅ **Worker 端脚本** `.docs/09-21/反代HMAC验签Worker脚本.md`：三个 Worker（gbooks-proxy/rawg-proxy/bgm-proxy）共用一份代码，按 host 分流到上游；常量时间比较防时间侧信道；OPTIONS 预检 204 放行；method/path/sortedQuery/ts 进签名
- **运维侧已全部完成（2026-09-21 晚，详见 [运维清单.md](运维清单.md) 执行实录）**：
  - ✅ 三个 Worker Dashboard 部署 + Vars.PROXY_SECRET 注入（dashboard 同源 API 直调；过程中修正 Worker 脚本 3 处 bug：module env 绑定 / rawg 上游路径 / HMAC 密钥编码两端不一致）
  - ✅ Google Cloud Console key 加 HTTP referrers `https://gbooks.fight4beauty.com/*` + 仅 Books API（provider 已补 Referer 头前置兼容，A/B 实测 200/403）
  - ✅ lain 公开图片域跳过验签分支（§5.2 配套）
- **回退**：把三个 Worker 的 Vars.PROXY_SECRET 删除 + cron_config.proxy_secret 删除 = 全部 401（永久拒绝直到重新配齐）

### 5.5 低置信边存量重判（并入 T4）— ✅ **已执行（2026-09-21 晚），结论 no-op**

- 本地 1009 / 远程 1009 条规则低置信边重判跑完（dry-run 补 `--provider` 提信层 + 伪标题守卫、apply 补 `--day`），**0 条可被 Provider 有意义拯救**（仅 2 条文件名型伪命中被守卫拦截）——低置信边实为无信号垃圾边，不是"差一点判对"的边
- DB 原样未动（apply 0 写入），C 端本就剔除这些边；处置转 M5：M5-1 阻新增、M5-4 洗入剔除池
- 全过程见 [低置信边存量重判方案.md §9](低置信边存量重判方案.md)

## 6. 风险与备注

| 项 | 说明 |
|---|---|
| apply.mts 的 DAY 常量 | 写死 `2026-09-20`（对应 report/ 判定文件名）；重判新批次需同步改 → **建议改为 `--day=YYYY-MM-DD` CLI 参数**（参考现有 `--tag` 参数；多行改动落地） |
| 本地库恢复 | 若再次被恢复/重建，跑 `remap-judgments.mts` + `apply.mts --tag local2`（幂等） |
| googlebooks 熔断 | 网络/配额异常时熔断 10 分钟自愈，无需干预 |
| rawg 无 key 行为 | gameProvider 无 key 抛明确 BusinessError（config.apiKey 优先，env RAWG_API_KEY 兜底）—— **env 兜底违反 CLAUDE.md §6「配置零兜底单一数据源 cron_config」规范，建议 M5+ 移除 env 兜底，仅保留 cron_config 单一来源** |
| 反代滥用风险 | 三个 Worker 无鉴权，公开域名可被探测滥用（见 §5.4 加固建议） |
| **运维备忘** | 远程清洗必须用 `run-remote-apply.py`（paramiko + 宿主直跑 + `sudo env PATH` + `DATABASE_HOST=127.0.0.1 DATABASE_PORT=23303` 覆盖）；文档原容器命令四处偏差已踩过坑，不要再用容器内 `.temp/...` 路径 |

## 7. 关联文档与提交

- 需求全文：[../09-20/AI资源类型清洗与多领域元数据匹配需求.md](../09-20/AI资源类型清洗与多领域元数据匹配需求.md)
- 任务原始登记：[../09-20/AI资源类型清洗遗留任务与后续计划.md](../09-20/AI资源类型清洗遗留任务与后续计划.md)
- Worker 脚本：[反代HMAC验签Worker脚本.md](反代HMAC验签Worker脚本.md)
- M5 PRD：[M5提链准入门槛需求.md](M5提链准入门槛需求.md)
- Google Books key 加固：[GoogleBooksKeyAPI限制操作清单.md](GoogleBooksKeyAPI限制操作清单.md)
- §5.5 重判方案：[低置信边存量重判方案.md](低置信边存量重判方案.md)
- 晚间运维总清单：[运维清单.md](运维清单.md)
- 提交链：`e00c80ad`(P5 写路径对齐 film/map 前置) → `42186036`(P5-8.8 works JSON 字段下线) → `a80ba987`(M2) → `68aaa997`(M3/M4) → `154450d5`(手写迁移+--tag) → `96c406f7`(手动重绑摘旧边) → `085b17b4`(自动链路摘旧边+清理脚本) → `b4c4e492`(T2/T3) → `1d0dca2f`/`1132a490`/`91b57471`(T1 反代+key) → **`53f6f2a8`**(§5.4 HMAC 加固：proxySigner + 三 provider 接入 + 单测 + set-proxy-config 扩展 + Worker 脚本) → **`3108bdf0`**(§5.1/§5.3/§5.5 立项 + §5.2 Worker 扩展) → **`e7a08eb7`**(§5.2 bangumi 海报域修复：rewriteImageHost + 测试 6/6 绿)
- 运维脚本：`.temp/ai-content-clean/`（dry-run / apply / remap-judgments / set-proxy-config / run-remote-apply / test-domain-providers，各含用途说明）

## 8. 评审变更日志（2026-09-21）

派对模式多角色对照代码 / 群聊 / 需求文档逐节评审后的修订：

- **§3.1 数据画像**：补口径说明（本地 9852 vs 原始 9853，疑本地库恢复覆盖 1 行）
- **§5.1 M5 行动项**：3 项展开为 4 项（增 confidence 门槛回灌 / 资源类型准入）
- **§5.2 bangumi 海报域**：明确推荐 bgm-proxy Worker 扩展按 hostname 分流（方案 A），给出 provider 层 `posterPath.replace('lain.bgm.tv', ...)` 改写路径
- **§5.4 Google Books key 加固**：原"两措施"扩为 HMAC 验签完整方案（Worker 端验签 + provider 端 `signRequest` 工具 + rawg/bangumi 共用）；密钥存 cron_config proxy_secret（CLAUDE.md §6 单一数据源规范）
- **§6 风险**：apply.mts DAY 常量建议改 `--day=YYYY-MM-DD` CLI 参数；rawg env 兜底建议 M5+ 移除（违反 CLAUDE.md §6）；新增"运维备忘"固化 run-remote-apply.py 远程清洗命令（避免文档原容器命令四处偏差再踩坑）
- **§7 commit 链**：补 `e00c80ad`(P5 写路径对齐) + `42186036`(P5-8.8 works JSON 下线) 前置依赖

## 9. §5.4 加固实施变更日志（2026-09-21）

本会话在本节实施后的关键设计修订：

- **签名串**从 §5.4 草案 `path|query|ts` 升级为 `METHOD|path|sortedQuery|ts`：加入 method 字段防止 POST/GET 跨语义重放；query 升序拼接，URL 编码层不参与（与 Worker 端 byte-for-byte 一致）
- **POST body 不签**：TLS 已保证 body 不被第三方篡改，Worker 端**原样透传 body** 即可（不让 Worker 篡改以免破坏上游 API 语义）
- **未配 secret 不静默降级**：原 §5.4 文档"未配 secret 走直连兜底"违反 §6 零兜底单一数据源；改为抛 BusinessError(500) 明确指引 Dashboard 配 Vars.PROXY_SECRET
- **反代域名识别**：硬编码子域列表改为 `hostname.endsWith('.fight4beauty.com')`，未来新加反代（如 lain）自动覆盖，无需改识别逻辑
- **密钥格式**：`hex(32 字节随机)` = 64 字符。Worker 端 Web Crypto 直接 import hex；运维可肉眼比对
- **set-proxy-config.mts** 三种语义：env 指定强制覆盖 / DB 沿用旧值 / 首次自动生成——避免误跑覆盖生产密钥
