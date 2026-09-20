# AI资源类型清洗实施总结与剩余任务

> 日期：2026-09-21
> 作者：0920-ai-content-clean 系列延续会话
> 状态：**已实施**（M1~M4 与 T1~T3 全部落地并上线；剩余任务见 §5）
> 关联：[AI资源类型清洗与多领域元数据匹配需求.md](../09-20/AI资源类型清洗与多领域元数据匹配需求.md)（需求全文）、[AI资源类型清洗遗留任务与后续计划.md](../09-20/AI资源类型清洗遗留任务与后续计划.md)（任务清单原始登记）

---

## 1. 背景与目的

works 边混入大量非影视内容（漫画 zip 被 archive 兜底成 movie、带货课程伪影片、误匹配边等），单一影视模型无法承载。经 2026-09-19/20 两轮派对评审，用户拍板「**不清洗删除，走 AI 类型判定 + 按类型路由领域 API 匹配**」：影视→TMDB、书籍/漫画→Google Books、游戏→RAWG，其余降级为纯文本展示，信息不丢失。

本文档汇总该需求的最终实施结果（截至 2026-09-21 凌晨全部上线）与剩余任务，作为后续维护与 M5 立项的入口文档。

## 2. 结论（先说结论）

- **核心链路已全量上线**：类型判定（code 规则 + LLM 兜底）→ kind 路由 → 领域 API 匹配 → C 端分级展示（影视海报卡 / 非影视纯文本行）
- **三个领域源全部经 Cloudflare Workers 反代复活**：Google Books（`gbooks.fight4beauty.com`）、RAWG（`rawg.fight4beauty.com`，含 key）、Bangumi（`bgm.fight4beauty.com`），生产实测全部命中
- **数据已清洗**：本地库 1730 条 + 线上库 780 条伪影片边完成类型落库；线上 detail 接口的 `Unknown column` 故障已随三列补齐修复
- **剩余 4 项**：M5 提链准入门槛（独立立项）、bangumi 海报域名被墙、低置信边存量重判、Google key 安全加固（可选）——均不阻塞现行功能

## 3. 需求摘要

### 3.1 数据画像（清洗前）

| 指标 | 数值 |
|---|---|
| share 总量 / 有作品边 | 3162 / 3257（59% 为多边资源） |
| share_film_map 边总数 | 本地 9852 / 线上 10066 |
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

### 5.1 M5 提链准入门槛（T4，独立需求立项）

- **问题**：works 提链入口（CodeReview extractWorks）仍会持续产出低置信边——本轮低置信层人工抽检通过率仅 ~80%；线上库低置信跳过 1009 条、本地 59 条维持 movie 占位被前端剔除
- **方向**：判定 confidence 门槛回灌提链（置信不足不建边或只建纯文本）；「作者：」后缀/「小说」尾词 → book 强规则；领域 API 可用后提链直接接 googlebooks/RAWG 首选命中
- **行动**：下次 works 质量复盘时立项

### 5.2 bangumi 海报域名被墙（可选优化）

- **问题**：`bangumiProvider` 返回的条目海报 URL 为 `lain.bgm.tv` 域——API 走 bgm 反代已通，但**海报图片域名仍是被墙域**，前端 `<img>` 直连会裂图（动漫条目）
- **可选方案**：bgm-proxy Worker 扩展按 hostname 分流代理 lain.bgm.tv（或新建 lain 子域 Worker）+ provider 层把海报 URL 域名替换为反代域
- **影响面**：仅影响 Bangumi 来源条目的海报显示，数据（标题/简介）不受影响

### 5.3 线上存量 book 行的领域元数据富化（可选）

- **现状**：T2 清洗只落了类型（mediaType=book + 判定标记），书籍的海报/作者/出版社等 `extraMeta` 未批量回填——纯文本展示形态下**不需要**；若未来做「书籍卡化」（海报卡可点，需求 §3.3 预留路线）则需要
- **行动**：书籍卡化立项时，对线上 book 行跑一轮 googlebooks 批量富化（复用 googlebooksProvider + cron_config key）

### 5.4 Google Books key 安全加固（可选，建议做）

- **现状**：`AIzaSyCbQ...` key 无任何限制，且反代 Worker 对任意来源开放——存在被第三方盗用耗尽配额的风险（免费档 25k/day）
- **行动**：① Google Cloud Console 给 key 加 API 限制（仅 Books API）；② gbooks/rawg/bgm-proxy Worker 增加 referer/secret 校验（如要求自定义 header，provider 端同步带上）
- **注意**：加限制前先确认 googlebooksProvider 请求形态，避免把自己限制掉

### 5.5 低置信边存量重判（并入 T4）

- 本地 59 条 + 线上 1009 条（conf<0.7 跳过写库，维持 movie 占位被前端剔除）；T4 立项后随新门槛一并重判

## 6. 风险与备注

| 项 | 说明 |
|---|---|
| apply.mts 的 DAY 常量 | 写死 `2026-09-20`（对应 report/ 判定文件名）；重判新批次需同步改 |
| 本地库恢复 | 若再次被恢复/重建，跑 `remap-judgments.mts` + `apply.mts --tag local2`（幂等） |
| googlebooks 熔断 | 网络/配额异常时熔断 10 分钟自愈，无需干预 |
| rawg 无 key 行为 | gameProvider 无 key 抛明确 BusinessError（config.apiKey 优先，env RAWG_API_KEY 兜底） |
| 反代滥用风险 | 三个 Worker 无鉴权，公开域名可被探测滥用（见 §5.4 加固建议） |

## 7. 关联文档与提交

- 需求全文：[../09-20/AI资源类型清洗与多领域元数据匹配需求.md](../09-20/AI资源类型清洗与多领域元数据匹配需求.md)
- 任务原始登记：[../09-20/AI资源类型清洗遗留任务与后续计划.md](../09-20/AI资源类型清洗遗留任务与后续计划.md)
- 提交链：`a80ba987`(M2) → `68aaa997`(M3/M4) → `154450d5`(手写迁移+--tag) → `96c406f7`(手动重绑摘旧边) → `085b17b4`(自动链路摘旧边+清理脚本) → `b4c4e492`(T2/T3) → `1d0dca2f`/`1132a490`/`91b57471`(T1 反代+key)
- 运维脚本：`.temp/ai-content-clean/`（dry-run / apply / remap-judgments / set-proxy-config / run-remote-apply / test-domain-providers，各含用途说明）
