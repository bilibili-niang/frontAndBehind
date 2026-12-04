# AI 短剧识别优化方案（2026-12-04）

## 0. 核心洞察：短剧不是"识别不出"，是"识别了但展示链断了"

调研 + 生产库只读探针（`.temp/share-recognition-audit/probe3.mjs`）得出三个颠覆性事实：

1. **7,253 条 `unbound` 资源 100% 都建了 `share_item` 条目**——数据层没有缺失。
2. **但条目标题是 `D斗L`、`D鬥LDA鹿2`、`D斗🍍` 这种残缺串**——`cleanTitle` 的"CJK 间嵌孤立拉丁字母→前缀截断"规则（`cleanTitle.ts:74-78`）把 `斗罗大陆2绝世唐门` 切成了 `D斗`。这条规则本为**识别查询词**设计（宁可截断也不误匹配），却被原样写进了**展示用条目标题**，成为"乱码"的真正制造者。
3. **`t:` 无外部ID条目 13,916 条全部 `status=0`（隐藏）**——系统早就有"承认它是作品但不用外部ID"的能力（`externalSource='none'` + `t:${标题}:${kind}:${season}`），只是默认全隐藏，前端看不到。

**结论：短剧在 TMDB 无收录根本不是障碍——系统本来就允许无外部ID的作品条目。问题在于①标题被识别清洗函数截断成乱码、②这类条目默认隐藏、③展示层根本不读条目。三件都是工程问题，不是能力问题。**

---

## 1. 现状链路（短剧从入库到展示）

```
爬虫写 share.title（原始标题，如"54.天亮之前屋里有人（59集）韩琪&...2026"）
  ↓
AI 审查（code 引擎为主）：
  extractWorks 从文件树提取作品名
  → match 校验：bestSim < 0.5 → mismatch + 高置信 → aiReviewStatus='unbound'
    （CodeReview/index.ts:149-155 + status.ts:12）
  → enrichWorks：TMDB 查不到 → notFoundWork（title 原样保留 w.title）
    （enrich.ts:80-98）
  → syncShareItems → upsertItemsFromWorks → normTitle(w.title) → resolveItem
    （ItemService/index.ts:318-344）
  ↓
share_item 建了 t: 条目，但我 externalSource='none' + matchStatus='notFound' + status=0（隐藏）
  ↓
展示层：
  - 搜索页 ResourceCard → 直接显示 share.title（原始标题）← 用户看到的乱码
  - 作品页 workCards → 读 share_item.title，但短剧条目 status=0 被过滤、或标题是 D斗L
```

### 关键代码定位

| 环节 | 文件:行 | 问题 |
|---|---|---|
| 前缀截断制造乱码 | `ItemAutoMatchService/cleanTitle.ts:74-78` | CJK 间嵌字母→前缀截断，把"斗罗大陆"切成"D斗" |
| 条目标题来源 | `ItemService/index.ts:329` `normTitle(w.title)` | 用 LLM/识别的 work.title，未用清洗主词 |
| 无外部ID条目隐藏 | `ShareItem.ts:111-118` 默认 status | 13,916 条 `t:` 条目全 status=0 |
| 展示层不读条目 | `resource-card/index.tsx:86-90` | tmdbMeta prop 无 title 字段 |
| unbound 判定 | `CodeReview/index.ts:149-155`、`status.ts:12` | mismatch 高置信→unbound（**这条本身没错**，不改） |

---

## 2. 优化方案（四步，按依赖顺序）

### 步骤 1：修条目标题来源——别让识别清洗污染展示标题

**问题**：`upsertItemsFromWorks` 用 `normTitle(w.title)`，而 `w.title` 在 code 引擎里是 `extractWorks` 的产物、在 LLM 引擎里是 LLM 输出，两者都可能带截断/噪声。

**改法**：`notFoundWork` / `ruleWorkItem` 建条目时，`title` 用一个**展示友好的清洗**——复用 `cleanTitle` 但**关掉"前缀截断"那条**（`:74-78`），或新增 `displayTitle` 字段专供建条目：

- 输入 `斗罗大陆2绝世唐门·动态漫(合集)` → 清洗去掉 `(合集)`、`·动态漫` 等噪声 → 保留 `斗罗大陆2绝世唐门` 作为条目标题
- 输入 `54.天亮之前屋里有人（59集）韩琪&祭沅江&张靖涵&雅森2026` → 剥序号、集数、演员、年份 → 保留 `天亮之前屋里有人`

**关键点**：识别查询词可以继续用激进清洗（截断），但**写入 share_item.title 必须用保守清洗**（只去噪声、不截断语义）。两条清洗策略分离。

### 步骤 2：让无外部ID条目可见——但要防垃圾涌入

**问题**：13,916 条 `t:` 条目全 `status=0`，是因为历史上把"无外部ID"等同于"低质量/待确认"。但短剧是正当内容，不该一刀切隐藏。

**改法**（谨慎，需产品确认）：
- 不全局翻 `status=1`（会让 13,916 条垃圾/测试条目一起冒出来）。
- 改为**按来源受控放行**：仅对 `aiReviewStatus='unbound'` 且 `kind` 是影视类（movie/tv）且其**来源分享已上架**（`share.status=1`）的短剧条目，置 `status=1`。
- 需要一个一次性脚本（远程直连，类似 12-03 模式）做这个定向放行，带备份+回滚 SQL。

### 步骤 3：LLM prompt 补短剧指引——让识别阶段就输出干净标题

**问题**：`prompts.ts:26-87` 的 works 识别没有"短剧/无收录"指引，只有 `kind=other` 兜底；LLM 遇到 `54.天亮之前屋里有人（59集）韩琪&...2026` 时可能原样输出带噪声的 title。

**改法**：在 `buildSystemPrompt` 的"审查 4"补一段：
- 明确"短剧/动态漫/AI 短剧即使 TMDB 无收录，也要作为 kind=tv 的 media unit 列出，title 只写剧名本身，去掉序号/集数/演员/年份"
- 判定短剧信号：标题含"（N集）"/"完整版"/"Ai短剧"/"动态漫"，或文件树是 N 个连续数字命名的视频
- 与 `match` 字段解耦：短剧即使 `match=mismatch`（相对错误的 tmdbMeta），works 照常输出

### 步骤 4：展示层三端一致消费 displayTitle（承接上一份方案的 A 路线）

- 后端 DTO 统一产出 `displayTitle`：优先 `share_item.title`（刮削/清洗后）→ 无则 `cleanTitle(share.title).main` → 兜底 `share.title`。
- Web `ResourceCard` + 详情页 `<h1>` + 小程序详情三端都用这个字段。
- 这样即便步骤 1-3 尚未全量重跑，展示层也立刻不再裸显原始标题。

---

## 3. 关于"短剧集数"的建模决策

短剧动辄 60-100 集，但**不需要按 N 个条目建模**：

- 现有 `item` 模型只有 `kind` + `seasonNumber`，无 `episode` 维度（`ShareItem.ts:48-50`、`itemGroupKey.ts:34`）。
- `.docs/09-22/资源item化模型重构需求实现文档.md:209` D1 定调"剧集按季"。
- 正确建模：**1 个作品条目（kind=tv）+ 文件树 N 个视频作为 evidence.paths**（`upsertItemsFromWorks:345-353` 的 evidence 就是干这个的）。
- 这不改变现有数据模型，零迁移成本。

---

## 4. 收益预期与风险

| 步骤 | 收益 | 成本 | 风险 |
|---|---|---|---|
| 1. 标题清洗分离 | 消除 `D斗L` 类乱码条目 | 低（1 处清洗函数 + 单测） | 中：改清洗规则需回归存量匹配用例 |
| 2. 条目定向放行 | 短剧在作品页可见、有卡片 | 中（一次性脚本 + 备份回滚） | **高**：筛选口径不当会放垃圾进来，须严格限定"已上架 + 影视类 + unbound" |
| 3. LLM prompt | 新入库短剧标题干净 | 低（prompt 文本 + 抽检） | 低：prompt 改动可灰度 |
| 4. displayTitle 三端 | 立刻消除乱码视觉 | 低-中（后端 DTO + 三端） | 低：纯展示层 |

**推荐执行顺序：4 → 1 → 3 → 2**。先止血（4），再修数据生成源头（1、3），最后谨慎放行存量（2）。

---

## 5. 待用户确认的决策点

1. **步骤 2 是否做**：放行短剧条目意味着它们会在作品页出现（无海报、无 TMDB 信息，只有标题）。是否接受这种"朴素作品卡"？还是宁愿保持隐藏、只在搜索页用 displayTitle 显示干净标题？
2. **步骤 1 的清洗规则**：保守清洗只去噪声（序号/集数/演员/年份/画质），保留剧名原文——是否够用？有没有短剧命名特例需要补？
3. **执行节奏**：一次性全做，还是先做 4+1 验证效果再决定 2+3？

---

## 6. 附：数据与调研来源

- 探针：`.temp/share-recognition-audit/probe3.mjs`（mysql2 直连生产库，纯 SELECT，零写操作）。
- 关键数据：unbound 7253 条 100% 有条目；t: 条目 13916 条全隐藏；`D斗L`/`D鬥LDA鹿2`/`D斗🍍` 为清洗截断产物。
- 关联文档：`.docs/12-04/网盘资源标题未识别问题诊断与治理方案.md`（三层根因与 A/C/B 路线）。
- 本次未改任何业务代码、未写生产库。
