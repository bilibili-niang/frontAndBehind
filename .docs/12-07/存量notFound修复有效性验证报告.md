# 存量 notFound 修复有效性验证报告

> 日期：2026-12-07
> 验证对象：`0e781bca`（标题清洗根治）对存量 24,372 条 `notFound` 条目的实际效力
> 方式：**只读验证**——生产 admin 接口抽样 + 本地跑项目真实源码函数 + 生产 TMDB 搜索接口拿候选
> 结论：**修复真实有效**，可恢复样本命中率从 4.2% 提升到 65.0%（净 +60.8 个百分点）

---

## 一、为什么单测不够，必须实测

单测只能证明"函数按设计跑"，证明不了"对存量那批脏数据真的有用"。本次验证回答三个单测答不了的问题：

1. 24k 条里到底有多少比例是"标题带可剥离噪声"的受害者（`recoverableNotFound` 筛得准不准）；
2. 新清洗后的查询词，在真实 TMDB 上命中率是多少；
3. 和旧逻辑比，净提升多少。

## 二、验证方法（复刻真实链路，绝不复刻判定函数）

存量恢复真实链路（`ItemEnrichJob.enrichOne` → `TmdbMetaService.enrichByTitle`）：

```
原标题 → deriveTitleVariants() → stripReleaseNoise() → TMDB 搜 movie/tv
       → guardFirstHitByTitle()（cleanName 包含 / dice≥0.3）判首位 → 命中
```

验证脚本 `.temp/verify-*.ts`：

- **判定函数全部 import 源码**，不复刻：`cleanSearchQuery`、`analyzeRecoverable`、`cleanName`（`titleMatcher.ts`）、`dice`（`utils/textSimilarity.ts`）。
  - 过程中我第一版曾复刻 `cleanName`，发现与源码差十几条正则——**这正是刚写入 AGENTS.md §15 的"禁止第二实现"的活教材**，已改为 import。
- 仅复刻编排逻辑（`stripReleaseNoise` 正则、`pickBest` 的 popularity 比较），均已逐行对照源码并注明行号。
- 对照口径：旧逻辑 = `cleanName(原标题)` 直接送 TMDB（模拟修复前弱清洗）；新逻辑 = 首选变体 `cleanSearchQuery → stripReleaseNoise`。
- 抽样：`GET /admin/share/items?matchStatus=notFound`，1~60 页各 20 条，共 **1,196 条**样本，其中 `analyzeRecoverable().recoverable=true` 的 **可恢复样本 120 条**（约 10%）。

## 三、结果

### 主验证（120 条可恢复样本，multi 搜索 + 真实守卫判定）

| 指标 | 旧逻辑 | 新逻辑 | 差值 |
|---|---:|---:|---:|
| 命中数 | 5 | 78 | +73 |
| 命中率 | 4.2% | **65.0%** | **+60.8 个百分点** |
| 仅新命中 | — | 77 | — |
| 仅旧命中 | 4 | — | 旧逻辑的 4 条多为误命中 |

### 多变体重试验证（`deriveTitleVariants` 逐个变体，命中即停）

| 指标 | 值 |
|---|---:|
| 首选变体命中 | 78（65.0%） |
| 后续变体额外救回 | 1（+0.8%） |
| 合计 | 79（**65.8%**） |

→ 说明 65% 是**准确值而非保守低估**；`deriveTitleVariants` 的后续变体几乎不起作用（原因见下）。

### 典型救回案例（旧 → 新）

| 原标题 | 旧查询词（0 命中） | 新查询词（命中） |
|---|---|---|
| `Palmer 2021 ATVP DDP5 1 -UBWEB` | `palmer atvp ddp5 1 ubweb` | `Palmer` → Palmer |
| `冲锋车 Two Thumbs Up 2015 -AilMWeb` | `冲锋车 two thumbs up ailmweb` | `冲锋车 Two Thumbs Up` → 冲锋车 |
| `热泪伤痕 Dolores Claiborne 1995 -CSWEB` | 带水印整串 | `热泪伤痕 Dolores Claiborne` → 热泪伤痕 |
| `黑豹2 HDR` | `黑豹2 hdr` | `黑豹2` → 黑豹2 |
| `封神第一部：朝歌风云 HDR` | `封神 朝歌风云 hdr` | `封神第一部：朝歌风云` → 命中 |

## 四、未命中的 42 条：残留问题分类

| 类型 | 样例 | 清洗后仍残留 | 性质 |
|---|---|---|---|
| 季词未剥 | `看不见的城市 ... 第1季`、`死前欲望清单 HDR 第1季` | `第1季` | **可低成本修**——`cleanTitle.ts` 已有季词正则，`cleanSearchQuery` 未复用 |
| 中文技术词未剥 | `钢琴家 HDR 杜比视界` | `杜比视界` | **可低成本修**——TECH_TOKENS 只有 `hdr`/`dolby`，无中文"杜比视界" |
| 平台词未剥 | `普通人 ... Viu -ZmWeb`、`Radiance 2017 NowPlayer` | `Viu`/`NowPlayer` | 可修，词表补齐 |
| 英文段拖累中文 | `鸟女 Sisters in Arms` | 整串搜 0，单独搜"鸟女"命中 11 条 | **策略问题**——中英双语标题应优先中文段 |
| 非中英语种 | `7인의 부활`、`東京リベンジ`、`Чингисийн` | `cleanName` 白名单只留中英数字，韩/日/俄被切碎 | 需改 `cleanName`，影响面大，谨慎 |
| 拼音标题 | `Shou Hu Jie Fang Xi` | 搜不到中文片 | 硬伤，非清洗可解 |
| TMDB 无片源 | `暂无出口`→只有"无处可逃" | — | 数据源真实缺失，正确行为 |

**关于"后续变体几乎无效"**：`deriveTitleVariants` 的 `stripped` 变体只作用于**原始标题**，不作用于 `cleanSearchQuery` 结果。所以"看不见的城市 ... 第1季"的变体是 `["...第1季", "...第1季", "...第1"]`——季词永远剥不干净，兜底失效。

## 五、结论与建议

**直接回答用户问题：新修复对存量数据真的有用。** 65% 的可恢复样本能被救回，相比修复前的 4.2% 是数量级提升。按此比例保守估算，24,372 条中若约 10% 是"标题带噪声"受害者（本次抽样口径），则约 **2,400 条可救回，实际能命中约 1,560 条**。

建议的操作顺序：

1. **先手工验证再批量执行**：调 `GET /admin/share/items/recoverable-notfound` 预览清单，抽查十几条，确认判定质量；
2. **分批重刮**：管理员勾选后走 `POST /admin/share/items/enrich`，每批不超过 500 条（`ITEM_ENRICH_MAX`），观察 WS 进度里的 `enriched/notFound` 比例；
3. **可选补强**（不在本次修复范围，需另立需求）：给 `cleanSearchQuery` 补 ① 复用 `cleanTitle` 季词正则 ② 中文技术词"杜比视界"等 ③ 中英双语时优先中文段。预计可把命中率从 65% 推到 70%+。

## 六、验证产物

- 脚本：`.temp/verify-notfound-recovery.ts`（主验证）、`verify-large-sample.ts`（大样本）、`verify-multivariant.ts`（多变体）、`verify-missed-diag.ts`（未命中诊断）、`probe-cleaned-miss.ts` / `probe-derive-variants.ts`（残留分析）。
- 全程**未对生产做任何写操作**；仅登录 + 只读查询 + 搜索接口。
