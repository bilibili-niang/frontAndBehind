# AI 短剧识别优化方案（2026-12-04，含文件树证据增强）

## 0. 核心洞察（2026-12-04 二次修订，含诊断纠偏）

调研 + 生产库只读探针（`.temp/share-recognition-audit/probe3.mjs`、`probe5.mjs`）得出：

1. **7,253 条 `unbound` 资源 100% 都建了 `share_item` 条目**——数据层没有缺失。
2. **`D斗L` / `D斗🍍` 系列 48 条全部 `status=0`（隐藏）**——用户根本看不到，不是"乱码上屏"的来源。
3. **真正让用户看到乱码的，是搜索页直接裸显 `share.title`**（展示层断链），与条目标题无关。
4. **`t:` 无外部ID条目 13,916 条 `status=0`**——系统本就支持"承认它是作品但不用外部 ID"（`externalSource='none'` + `t:${标题}:${kind}:${season}`）。**注意：`status=0` 是"正常/上架"而非隐藏**（见 §7 步骤 2 证伪），这些条目本就公开可见，问题是标题被防爬字母污染，而非被隐藏。

### ⚠️ 首版诊断纠偏（probe5 实测）

| 首版说法 | 实测真相 |
|---|---|
| `D斗L` 被写进展示标题、用户看得到 | 这 48 条全隐藏，用户看不到 |
| 乱码来自 `share_item.title` 被 `cleanTitle` 截断 | 展示层压根不读条目；`cleanTitle` 只作用于识别查询词 |
| 用"CJK<2"可识别残缺串 | `A计划` / `IT狂人` / `DNA恋人` / `G20危机` 等都是**合法作品名**，该启发式会误伤一大片 |

**结论：短剧 TMDB 无收录不是障碍，展示层裸显才是主痛点；残缺标题的修复要靠"与 shareTitle 参照比对"，不能靠数汉字。**

---

## 1. 现状链路（短剧从入库到展示）

```
爬虫写 share.title（原始标题，如"54.天亮之前屋里有人（59集）韩琪&...2026"）
  ↓
AI 审查（短剧实际走 code 引擎）：
  extractWorks（CodeReview/works.ts:440）从文件树 nameCandidates 提作品名
    → pickTitleCandidate（:383）选"第一个含汉字的候选"
      → D斗🍍 含"斗"且长度≥2 → 第一个命中，完整剧名"斗罗大陆2绝世唐门"虽在候选里却落选
  → match 校验：bestSim < 0.5 → mismatch + 高置信 → unbound（status.ts:12，本身正确不改）
  → enrichWorks → notFoundWork（title 原样保留 w.title）→ syncShareItems → normTitle → resolveItem
  ↓
share_item 建了 t: 条目，但 matchStatus=notFound + status=0（隐藏）
  ↓
展示层：
  - 搜索页 ResourceCard → 直接显示 share.title（原始标题）← 用户看到的乱码
  - 作品页 workCards → 读 share_item.title，但短剧条目 status=0 被过滤
```

### 关键代码定位

| 环节 | 文件:行 | 问题 |
|---|---|---|
| 残缺标题胜出 | `CodeReview/works.ts:383-387` | `pickTitleCandidate` "有汉字即可"，`D斗🍍` 击败完整剧名 |
| 条目标题来源 | `ItemService/index.ts:329` `normTitle(w.title)` | 用识别的 work.title，未参照 shareTitle |
| 无外部ID条目隐藏 | `ShareItem.ts:111-118` 默认 status | 13,916 条 `t:` 条目全 status=0 |
| 展示层不读条目 | `resource-card/index.tsx:86-90` | tmdbMeta prop 无 title 字段 |
| unbound 判定 | `CodeReview/index.ts:149-155`、`status.ts:12` | 本身正确不改 |

---

## 2. 文件树证据：现状与增强设计（本次新增）

用户诉求："把文件树的内容也加入 LLM 识别判断，它有一定依据"。

### 2.1 现状——已经在用，但用得很弱

**LLM 不是没拿到文件树**，链路如下：

| 环节 | 代码位置 | 现状 |
|---|---|---|
| 采样 | `AiReviewService/index.ts:104-142` `sampleTree` | 目录全量 + 文件限量，**200 行上限**、深度 8、同级缺口标记 |
| 注入 | `AiReviewService/prompts.ts:15-24` `ReviewInput.treeText` | 以逐行缩进树文本塞进 user prompt（`:100-101`） |
| 指引 | `AiReviewService/prompts.ts:77` | 仅一句"忽略装饰符与防爬插入字符"，**无具体残缺串案例、无反推指引** |

对比 code 引擎：它是**结构化使用**全树（`analyzeTree` / `nameCandidates` / 集数统计 / evidence 路径），LLM 只拿到**采样文本**。这是能力不对称，而非完全遗漏。

### 2.2 三层增强方案

#### E1. 输入层——新增"候选名频次摘要"字段（结构性证据）

不改 `treeText`（避免 prompt 膨胀），新增 `treeEvidenceText`：

```
全树节点名频次 Top10（去噪后）：
  斗罗大陆2绝世唐门  8 次（目录 3 / 文件 5）
  D斗🍍              3 次
  ...
集数统计：连续编号视频 59 个（第001-059集）
形态：视频 59 / 其他 2，总大小 18.4GB
```

- 统计基于**全树**（复用 `CodeReview/legal.ts:143-153` `collectTreeNames` 的 2000 条上限），不受 200 行采样截断影响。
- 让 LLM 看到"完整名 vs 残缺串"的**频次对比**，自己做交叉验证——这正是人眼识别 `D斗🍍`→斗罗 的依据。
- token 增量约 200-400/条，相对 32768 输出预算可忽略。

#### E2. 判断层——prompt 明确"残缺名反推 + 短剧解耦"

在 `prompts.ts:75-83`（审查 4）补：

- 文件树节点名可能被防爬干扰成残缺串（如 `D斗🍍`、`D鬥LDA鹿2`），**works.title 必须结合分享标题与高频候选名还原完整剧名**，不要照抄残缺节点名；原文路径放 evidence.paths。
- 短剧/动态漫/AI 短剧即使 TMDB 无收录，也要输出 `kind=tv` 的媒体单元；判定信号：标题含"（N集）"/"完整版"/"动态漫"，或文件树是 N 个连续数字命名视频。
- `works` 与 `match` 解耦：短剧即使相对错误的 tmdbMeta 判 `mismatch`，works 照常输出。
- 保护正常作品名：`A计划`、`IT狂人`、`DNA恋人`、`G20危机` 等是合法片名，**不得按"字母+少汉字"规则截断**。

#### E3. 兜底层——code 引擎 `pickTitleCandidate` 参照比对

`CodeReview/works.ts:383-387` 改为打分制：

```
候选得分 = CJK 实义字符数 + 与 shareTitle 的汉字子序列重合长度
D斗🍍           → 1 汉字、重合"斗" 1 字 → 低分
斗罗大陆2绝世唐门 → 6 汉字、与 shareTitle 高度重合 → 高分 → 胜出
A计划            → = shareTitle → 高分 → 保留（不误伤）
```

**影响面最大（全库标题生成），需回归存量用例后再上。**

### 2.3 优先级与风险

| 层 | 收益 | 成本 | 风险 |
|---|---|---|---|
| E2 prompt 指引 | 新入库短剧标题干净、works 与 match 解耦 | 低（纯文本） | 低，可灰度抽检 |
| E1 频次摘要 | LLM 拿到全树结构证据，不再受 200 行采样限制 | 中（1 函数 + 测试） | 低，仅增输入 |
| E3 参照比对 | 治本，修 code 引擎残缺标题 | 中-高（核心逻辑） | 中，影响全库标题生成，需回归 |

**推荐顺序：E2 → E1 → E3**（先低成本 prompt，再补证据，最后动核心）。

---

## 3. 展示与数据修复四步（承接前版，术语修正）

### 步骤 4：displayTitle 三端一致（先止血）

- 后端 DTO 统一产出 `displayTitle`，优先级：**tmdb 正式名 > 保守清洗 share.title**，完全绕开可能被污染的 `share_item.title`。
- Web `ResourceCard` + 详情页 `<h1>` + 小程序详情三端消费。
- 保守清洗 `cleanDisplayTitle`：去序号/集数/演员/年份/画质，**不做前缀截断**（保护 `A计划` 类合法名）。

### 步骤 1：标题清洗分离（修数据生成源头）

- 识别查询词继续用激进 `cleanTitle`（宁可截断也不误匹配）；写入 `share_item.title` 用保守清洗。
- 与 E3 配合：E3 修 code 引擎候选选择，本步修落库标题。

### 步骤 3：LLM prompt 短剧指引

- 即 E2，见 §2.2。

### 步骤 2：存量条目修复（2026-12-04 重新定性，原"定向放行"方案已废弃）

- ~~不全局翻 `status=1` / 仅放行"已上架+影视类+unbound"~~：经生产探针证伪，`status=0` 本就是正常可见，翻 `status=1` 是隐藏，原方案反向。
- 实际执行：修复 9,950 条可见条目的污染标题 + 合并 33 条重复条目（详见 §7），带备份与回滚。
- 用户已接受"朴素作品卡"（无海报、无 TMDB 信息，只有标题）出现在作品页——这些条目本就可见，无需放行。

**推荐执行顺序：4 → E2 → 1 → E1 → E3 → 2**。

---

## 4. 关于"短剧集数"的建模决策

短剧 60-100 集，**不需要按 N 个条目建模**：

- 现有 `item` 模型只有 `kind` + `seasonNumber`，无 `episode` 维度。
- 正确建模：**1 个作品条目（kind=tv）+ 文件树 N 个视频作为 evidence.paths**，零迁移。

---

## 5. 收益预期与风险总表

| 项 | 收益 | 成本 | 风险 |
|---|---|---|---|
| 4. displayTitle 三端 | 立刻消除乱码视觉 | 低-中 | 低：纯展示层 |
| E2. prompt 指引 | 新入库短剧标题干净 | 低 | 低，可灰度 |
| 1. 标题清洗分离 | 消除残缺条目落库 | 低 | 中：需回归存量 |
| E1. 频次摘要 | LLM 拿到全树证据 | 中 | 低 |
| E3. 参照比对 | 治本 | 中-高 | 中：影响全库 |
| 2. 定向放行 | 短剧在作品页可见 | 中 | 高：筛选口径须严格 |

---

## 6. 决策点（均已闭环）

1. ~~E3 是否纳入本轮~~ → 已完成（见 §7 E3 落地）。
2. ~~步骤 2 放行脚本~~ → 前提证伪，改为存量标题修复并已执行（见 §7）。
3. ~~E1 token 成本~~ → 已确认落地，约 200-400 token/条可接受。

---

## 7. 本轮已落地（2026-12-04 代码层）

已完成 **步骤 4（displayTitle 三端一致）+ 步骤 3 / E2（LLM prompt 短剧与文件树证据指引）**，未写生产库：

| 改动 | 文件 | 要点 |
|---|---|---|
| 展示标题纯函数 | `backend/.../Share/shared/displayTitle.ts` | 保守清洗（去序号/集数/演员/年份/画质，不截断）；**mismatch 错绑降级**（短剧挂"泰坦尼克号"时不采信 tmdb 名）；兼容 match 对象/JSON字符串/直接值三种投影形态 |
| 后端 DTO 注入 | `ShareService/index.ts`（列表+suggest）、`adminMutate.ts`（详情） | 三出口加 `displayTitle` 字段，保留 `title` 原文供管理端；列表投影补 `aiReviewResult.match` |
| Web 三端消费 | `packages/ui/.../resource-card`、`apps/admin/.../share/detail` | 卡片标题/alt/aria、详情页 h1/SEO/举报/播放器标题统一 `displayTitle || title`；`ShareItem` 类型补字段 |
| 小程序消费 | `mini-app/.../packageShare/pages/detail`、`api/share.ts` | 详情标题 `d.displayTitle || meta.title || d.title`；`ShareDetail` 类型补字段 |
| LLM prompt | `AiReviewService/prompts.ts` | 文件树列为标题一等证据、残缺串反推示例、合法短名保护、短剧无外部ID也输出 kind=tv、works 与 match 解耦 |
| 单测 | `display-title.test.ts`（12 例）、`ai-review-short-drama-prompt.test.ts`（5 例） | 本次 17/17 + 回归 23/23 通过；后端 typecheck 通过 |

### E3 已落地（2026-12-04 第二轮）

| 改动 | 文件 | 要点 |
|---|---|---|
| 去干扰字母 | `CodeReview/works.ts` `deinterfereTitle` | 只剥「汉字之间」孤立单字母（斗L罗→斗罗）；保护 `哆啦A梦`（同 enrich.ts 占位法）、`A计划`/`IT狂人`/`DNA恋人`（字母不在两汉字间）；不剥年份，区别于 `cleanName` |
| 参照打分 | `works.ts` `pickTitleCandidateWithRef` | 候选按「汉字+数字实义数 ×10 + 与 shareTitle 公共子串 ×3」打分；开头干扰字母（D斗破阴阳宅 vs shareTitle 斗破阴阳宅）判为投影并取 shareTitle 形态；`A计划` 因 shareTitle 同有 A 而保留 |
| 调用点全切换 | `works.ts` 4 处 | 含此前漏传 `shareTitle` 的单作品兜底分支（`:597`）——`D斗🍍` 正是从这条胜出的 |
| 单测 | `codereview-title-deinterfere.test.ts`（10 例） | 生产样本去干扰、合法片名保护、参照打分、纯外文片名 |

**实证收益（只读探针 probe6/probe7）**：生产库 17,702 条 `t:` 条目中 **2,488 条（14%）去掉插入字母后与 shareTitle 完全一致**、2,514 条高度重合；典型样本 `D斗L罗D大L陆J绝S世T唐M门2025` → `斗罗大陆绝世唐门2025`、`D斗破阴阳宅2023` → `斗破阴阳宅2023`。集成验证 `extractWorks(D斗🍍 树, 斗罗大陆2绝世唐门·动态漫)` → `斗罗大陆2绝世唐门 动态漫`，`A计划` 树 → `A计划`。

**验证**：单测 10/10 + 前轮 17/17 通过；回归 35/35（5 个失败均为 integration 测试连本地 MySQL 3306 失败，环境所致）；typecheck + lint 通过。

### E1 已落地（2026-12-04 第三轮）

| 改动 | 文件 | 要点 |
|---|---|---|
| 全树频次摘要 | `AiReviewService/treeEvidence.ts`（新增） | `buildTreeEvidenceText`：全树 2000 上限统计节点名频次 Top10 + 集数连续段 + 形态/大小，不受 200 行采样截断；纯函数零 IO |
| LLM 输入注入 | `prompts.ts` `ReviewInput.treeEvidenceText`、`index.ts` llm 分支 | user prompt 新增"全树候选名频次摘要"块，明确"高完整名与残缺串频次对比是一等证据" |
| collectTreeNames 兼容增强 | `CodeReview/legal.ts` | 返回项加可选 `type` 字段区分目录/文件，既有调用方零影响 |
| 单测 | `tree-evidence.test.ts`（5 例） | 250 节点采样截断、集数连续段、去干扰与合法片名、无树兼容、prompt 注入 |

### 步骤 2 重新定性 + 存量标题修复已执行（2026-12-04 第三轮）

**⚠️ 原方案前提证伪（生产只读探针 probe8/probe9/probe10 实证）**：

| 原方案说法 | 生产真相 |
|---|---|
| `t:` 条目 13,916 条 `status=0` 是隐藏 | **反了**：`share_item.status` / `share.status` 均为 `0=正常/上架`、`1=隐藏/下架`（见 `contracts/src/share.ts:13` 与 `ItemService` 全部 `status: 0` 查询），这 25,201 条 `t:` 条目本就公开可见 |
| 步骤 2 = 翻 `status=1` 放行 | 翻 `status=1` 等于**隐藏**，是反向操作；已废弃该方案 |
| 乱码来自隐藏条目 | 真正来源：**9,950 条正常可见条目的标题带防爬插入字母**（`D地球脉动 第2季`、`M没R人H会T听D到N你D的J尖J叫2026`），其中 9,836 条作品页可见 |

**实际执行（已授权写生产库）**：

- 修复口径：`item.title` 是 fileTree 节点名提取的污染串，`share.title` 才是干净原始输入 → 取两者 `cleanDisplayTitle` 清洗后"干扰字母更少"的结果，保留 item 季号，语义护栏防 share 错绑跨作品合并。
- 分批执行：`--limit 50` 试写 → 全量 → 3 轮补漏（放宽 MySQL `[一-龥]` 漏配扩展汉字、小写插入字母、`s.status=0` 过滤漏掉未上架资源、语义护栏过严），每轮 dry-run 验证 + 事务 + 备份表 `share_item_title_repair_backup_20261204` / 合并备份表。
- 重复条目合并：清洗后与已有干净条目同名的 33 条，迁边（`INSERT IGNORE` 防重复）后删污染条目，带重合度护栏防误合。
- 唯一键冲突：批次内目标键去重 + 已存在键跳过，累计跳过约 800 条撞名（后续由合并流程处理或本就无需改）。
- **结果**：严重污染（≥2 插入字母）**9,950 → 32**；任意插入字母 9,950 → 136（余为 `A计划`/`L伦敦呼叫`/`实习医生G蕾` 等合法或单字母前缀，人眼可读，不再冒险改）；作品页可见 `t:` 条目 25,201 → 25,168（合并 33 条重复）。
- 典型修复：`12 J旧W雾W未S散...` → `旧雾未散，人已远行`；`32 L龙D都M猛H虎...` → `龙都猛虎`；`01 B半X夏...` → `半夏`；`M没R人H会T听D到N你D的J尖J叫2026` → `没人会听到你的尖叫`。
- 回滚：备份表保留全部原值，回滚脚本 `repair-titles.mjs --rollback` / `merge-duplicates.mjs --rollback`。

**展示层同步增强**：`displayTitle.ts` 的 `cleanDisplayTitle` 加入"确认污染后剥所有紧贴汉字的孤立单字母"（≥2 插入字母才触发），使搜索页/详情页/小程序对新老数据都显示干净标题；`A计划`/`IT狂人`/`哆啦A梦`/`实习医生G蕾`/`The Matrix` 等合法片名受保护。单测 34/34、typecheck、lint 全通过。

### 验证口径
- 单测：`cd backend/apps/crossPlatformBackend && npx cross-env NODE_ENV=test dotenv -e .env -- tsx --test ../../.test/crossPlatformBackend/unit/service/{display-title,ai-review-short-drama-prompt}.test.ts`
- lint/typecheck：后端 `adminBackend:typecheck` 通过；`adminBackend:lint` 有 2 处历史遗留告警（`ILLEGAL_REVIEW_STATUS` 未用、UserService `plain` 未用），均非本次引入。
- 前端/小程序：本次改动文件类型错误清零；`vue-i18n` 模块缺失与 Taro JSX 全局类型是环境/历史问题。

---

## 8. 附：数据与调研来源

- 探针：`.temp/share-recognition-audit/probe3.mjs` / `probe5.mjs`（mysql2 直连生产库，纯 SELECT）。
- 关键数据：unbound 7253 条 100% 有条目；t: 条目 13916 条全隐藏；`D斗🍍` 48 条全隐藏；`A计划` 等合法名证实启发式会误伤。
- 代码事实：LLM 已通过 `treeText` 消费文件树（`sampleTree` 200 行），prompt 缺的是指引与结构证据。
- 关联文档：`.docs/12-04/网盘资源标题未识别问题诊断与治理方案.md`、`.docs/09-14/AI资源审查需求.md`、`.docs/09-22/资源item化模型重构需求实现文档.md`。
- 本轮改了代码层（展示+prompt），未写生产库、未跑批量重识别。
