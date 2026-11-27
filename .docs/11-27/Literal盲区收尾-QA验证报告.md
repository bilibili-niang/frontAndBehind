# Literal 盲区收尾（AH~AO）——独立 QA 全量验证报告

> 2026-11-27　QA 工程师：严过关（Yan）
> 验证对象：工程师寇豆码交付的 7 批本地 commit（AH~AO）；验证基线为当前工作树 HEAD。
> 原则：全部结论基于本人实跑命令输出，不采信工程师自报；对同域并发改动持怀疑态度，逐项核查污染。

---

## 0. 结论速览（先看这里）

| # | 验证项 | 结果 | 一句话证据 |
|---|--------|------|-----------|
| 1 | 提交链完整性 | **PASS**（附口径纠偏） | 7 支全部 `merge-base --is-ancestor` 为真；未推数实测 **14**（非工程师所报 0） |
| 2 | 全局 typecheck | **PASS** | `vue-tsc --build --force` → `TYPECHECK_EXIT=0`，0 error |
| 3 | JSXText 禁令全域 | **PASS** | eslint 两 glob → `ESLINT_EXIT=0`，0 error |
| 4 | 三语 JSON 一致性 | **PASS** | 18/18/18 文件，叶子键 3146/3146/3147，en 零缺失、ja 仅多 1 历史键 |
| 5 | 残留中文扫描 | **PASS**（附存量清单） | 本轮重点文件裸中文全部为合规兜底/数据值/比较键 |
| 6 | render 层用键有效性 | **PASS**（附说明） | 4 个新助手全部在真实渲染点接 `t`；slogan/features 落键无渲染点 |
| 7 | 生产构建 | **PASS** | `vite build` → `BUILD_EXIT=0`，7664 modules，built in 1m10s |
| 8 | git 卫生 | **PASS** | 7 支改动文件精确，零混入其它会话文件；工作区无本轮遗漏源码 |
| 9 | AP 收尾批复验（Round 2） | **PASS** | commit `973921c8` 全域门禁仍 0，静默缺键 0，loadingStage 链路闭环，详见 §5 |
| 10 | AQ 补针最终复核（Round 3） | **PASS** | commit `880c2416` 仅 5 文件、D3 边界正确、两键三语齐全，全域门禁仍 0，详见 §6 |

**路由判定：NoOne（AH~AO、AP、AQ 全部验收通过，正式收官）。**
历史发现的非阻塞项已全部消解或由 team-lead 拍板处置，**无剩余非阻塞源码问题**，见 §6。

---

## 1. 逐项验证实录

### 1.1 提交链完整性 —— PASS（附口径纠偏）

```bash
git -C /z/frontAndBehind log --oneline -30
git -C /z/frontAndBehind rev-list --count origin/main..HEAD
cd /z/frontAndBehind && for h in 15978bda 1b0973b4 86a8548d b1f5b48b eb224c3c 96dd543d 50d94746; do \
  git merge-base --is-ancestor "$h" HEAD && echo "$h ON_ANCESTOR_CHAIN"; done
```

实测输出（关键行）：
- `rev-list --count origin/main..HEAD` → **14**
- 7 支逐一输出 `ON_ANCESTOR_CHAIN`（15978bda / 1b0973b4 / 86a8548d / b1f5b48b / eb224c3c / 96dd543d / 50d94746 全部为真）
- 顺序（旧→新）：15978bda → 1b0973b4 → 86a8548d → b1f5b48b → eb224c3c → 96dd543d → 50d94746，与批次 AH→AI→AJ→AK→AL→AM→AO 一致。

**纠偏 1（未推数）**：工程师两次口径 14 / 0 互相矛盾。实测 **14**。"0" 不成立；注意 HEAD 已被并发会话推进。

**纠偏 2（HEAD 与批号映射）**：当前 HEAD 是 `2e0094a2 feat(i18n): Literal 盲区批 AN-landing——落地页家族三语化`，属**并发会话**新增、不在本轮 7 支内。此外 lead 给的映射与 commit message 存在错位：
- `15978bda` 的 message 是「注册 car3d/quiz/holiday 三个新消息域」（架构文档所称 AH 基建），并非 playHistory toast；
- `8aa9a96b` 的 message 才是「Literal 盲区批 AH——api toast 线收官」，任务清单 §1.3 亦记 playHistory 由 `8aa9a96b` 完成。
- 即：playHistory 7 处 toast 的实际落地 commit 是 `8aa9a96b`，**不在 lead 给的 7 支列表里**，但它在 HEAD 祖先链上且已通过本人验收（见 §1.5）。此属批号/映射口径问题，非功能缺陷。

**未推 14 支构成**：AA~AG 批 + 播放历史 P0~P2 + 本轮 7 支 + 并发 AN-landing 等，均由主理人统一决定推送；QA 不在当前 HEAD 上 push。

### 1.2 全局 typecheck —— PASS

```bash
cd /z/frontAndBehind/frontApps && pnpm --filter @pkg/admin adminFront:typecheck 2>&1; echo "TYPECHECK_EXIT=$?"
```
输出：
```
> @pkg/admin@0.1.0 adminFront:typecheck ...
> vue-tsc --build --force
TYPECHECK_EXIT=0
```
0 error。与架构文档 §4.1「全仓 typecheck 0」基线一致，无本轮引入错误，无需 blame 追责。

### 1.3 JSXText 禁令全域 —— PASS（核心验收点）

```bash
cd /z/frontAndBehind/frontApps && pnpm --filter @pkg/admin exec eslint \
  "src/views/**/*.tsx" "src/components/**/*.tsx" --ext .tsx 2>&1; echo "ESLINT_EXIT=$?"
```
输出：`ESLINT_EXIT=0`，无任何 CJK JSXText 违规。全域（views + components 全部 tsx）持续归零，验收通过。

### 1.4 三语 JSON 一致性 —— PASS

方法（Python 递归展开叶子键，`key=文件域.嵌套路径`）：
```python
# 遍历 zh-CN / en-US / ja-JP 各 *.json，json.load 全部成功
# leaves(obj) 递归展平为叶子键集合，以 zh 为基准对 en/ja 做集合差
```
实测输出：
```
解析失败数: 0
文件名集合一致: True
各语文件数: {'zh-CN': 18, 'en-US': 18, 'ja-JP': 18}
zh 独有文件: []
叶子键总数: zh-CN 3146 / en-US 3146 / ja-JP 3147
en-US 相对 zh 缺失 0 处，多出 0 处
ja-JP 相对 zh 缺失 0 处
ja-JP 相对 zh 多出 1 处: EXTRA dict.json:dict.genre.冒険
```
新增 `car3d`/`quiz`/`holiday` 三域三语文件齐备（18 域口径成立）。`dict.genre.冒険` 为任务书明示的历史存量，合理，**不计失败**。en/ja 无任何缺失键——静默缺键风险排除。

### 1.5 残留中文扫描 —— PASS（本轮范围），范围外存量见 §3

全域原始命中 6405 行（含注释/兜底/数据字典）。用过滤脚本剔除 ①整行注释与 `{/* */}` JSX 注释 ②`bridgeT/coreT/t/te` 调用兜底 ③带 `xxxKey` 并列字段后，对重点抽查项逐文件人工核验：

- **`api/playHistory.ts`**：7 处 toast 全部 `bridgeT('api.playHistory.*', "中文兜底")`（L49/60/66/76×2/86×2），**清零属实**。
- **`utils/weatherApi.ts`**：28 个 WMO code 全部并列 `descriptionKey: 'weather.phenomenon.<code>'`；L147/206/212/220/283/294/296 的错误/日期/星期均走 `bridgeT`；城市名（北京/上海…）为专有地名数据值保留。**清零属实**。
- **`components/car3d/carText.ts`**：仅注释含中文，助手本体无裸中文。
- **`views/holiday/**` + `constants/holidays.ts`**：`name`（元旦/春节…）并列 `nameKey` + `holidayName` 助手；`holidayTheme.ts` 节日名为主题比较键、`holidayUtils.ts` L124 `h.name === '元旦'` 为比较键；`holidayData.ts` 故事表并列 summaryKey/contentKey。`date/workDays/restDays/days/accent` 数据值保留。**符合决策表**。
- **`views/{ai-quiz,quiz}/**` + `api/aiQuiz.ts`**：STATUS/THEME label 为后端 parity value，并列 labelKey、未知值回退 api label；`ai-quiz/index.tsx:40` `dictT` 用 `te(key)` 存在性判断后 `t(key):fallback`。routeMeta 中文按 P1 保留。**符合决策表**。
- **`views/market/**` + `constants/market.ts` + `api/market/index.ts`**：方向/来源/动作 parity label 并列 xxxKey（`sourceName`/`changeText`），symbol 代码/颜色/图表配置为保留值；`direction === '中性'/'利好'` 为 parity 比较键；`catalog.tsx` 的 `description` 为 zod schema 元数据非 UI。**符合决策表**。
- **`views/decoration/**`**：JSXText 末处已清零；routeMeta `title/description/keywords` 按 P1 保留 zh 兜底。**清零属实**。

清单 §1.1~§1.3 标记完成项抽核结果：**全部属实**，未见"标记完成但仍有裸中文"的项。

### 1.6 render 层用键有效性 —— PASS（附说明）

```bash
grep -rn "weatherCodeText|holidayName|carText|sourceName|te(" src/  # Grep 工具全域
```
实测：4 个新助手均有真实渲染点传 `t`，不是"只落数据没人用"：
- `weatherCodeText` → `views/weather/detail/index.tsx:133,213`（AO 批实改，见 §1.6 附证据）
- `holidayName` → `views/holiday/index.tsx:171,205,336,373`
- `carText` → `ColorPicker.tsx:43,67`、`HotspotPopup.tsx:109,110`、`ControlPanel.tsx:97,121`、`NavBar.tsx:47,48`、`SpecCard.tsx:98~206`（共 13 处）
- `sourceName` → `market/news:83,113`、`gold:319`、`settings:131,142`、`quotes:137,179`、`SourceCompare:64`
- `te` 回退 → `ai-quiz/index.tsx:40`

AO 批 `git show 50d94746 -- views/weather/detail/index.tsx` 实证：把 `selectedDay.value.description` / `info.description` 两处改为 `weatherCodeText(code, t)`，接线属实。

**slogan / features 说明（工程师自认项）**：`sloganKey`（carApi.ts L19/105/181）与 `featureKeys`（L68-72 等）在数据源、`types/car3d/car.ts:123,133`、三语 `car3d.json`（`data.slogan.*` 3 键、`data.feature.<model>.0~4` 15 键）均完整落地，键名无误（已程序化核对，非静默缺键）。但在 `views/car3d`/`components/car3d`/`store/car3d`/`composables/car3d` 全域搜索 `.slogan`/`.features`/`sloganKey`/`featureKeys` **无任何渲染消费点**——即这两个字段当前根本不展示。
**判定：可接受**。理由：①无渲染点 ⇒ 切 en/ja 不会暴露中文，无用户可见缺陷；②键已备好，未来若启用展示可直接接 `carText`，属预留而非遗漏。仅登记为低优先级说明项（§3 P3-2）。

### 1.7 生产构建 —— PASS

```bash
cd /z/frontAndBehind/frontApps/apps/admin && npx vite build --outDir /tmp/admin-build-qa 2>&1; echo "BUILD_EXIT=$?"
```
关键输出：`✓ 7664 modules transformed.` / `✓ built in 1m 10s` / `[permission-collect] 无变化 permission-manifest.json：pages 172` / **`BUILD_EXIT=0`**。
仅有 Dart Sass `map-get`/`nth` 弃用告警、lottie `eval` 告警、chunk >500kB 告警与动态/静态导入混用提示——均为历史告警，非本轮引入，不阻塞。

### 1.8 git 卫生 —— PASS

```bash
git -C /z/frontAndBehind status --short
git -C /z/frontAndBehind show --stat --format=... <7 支>
```

- **工作区**：仅 `?? .docs/11-27/Literal盲区收尾-架构分解.md`（架构师产出，非本轮源码遗漏）。无任何本轮源码未提交文件。
- **7 支 `git show --stat` 逐支核对**（作者均张嘉凯、日期均 2026-11-27）：
  - `15978bda`（10 文件）：仅 `locales/index.ts` + 3 新域 ×3 语 JSON 骨架。
  - `1b0973b4`（16 文件）：`components/car3d/**` + `composables/car3d/{useCarModel,useEnvironment}` + `views/car3d/index.tsx` + `car3d.json` ×3。**未含 store/car3d**。
  - `86a8548d`（5 文件）：`carApi.ts` + `types/car3d/car.ts` + `car3d.json` ×3。
  - `b1f5b48b`（7 文件）：holiday 家族 + `constants/holidays.ts` + `holiday.json` ×3。
  - `eb224c3c`（5 文件）：quiz 家族 + `quiz.json` ×3。
  - `96dd543d`（22 文件）：market 家族 + `constants/market.ts` + `market.json` ×3。
  - `50d94746`（19 文件）：`utils/{weatherApi,cronUtils}`、`constants/{cron,crawl}`、`weather/common.json` ×3、`.docs/11-26/多语言剩余任务.md`（勘误，合理）、AO 范围内 JSXText 归零触及的 views。
- **混入检查**：7 支均未出现 `views/history/index.tsx`、`shareAdmin.json`、`workflow.json`、`.workbuddy/memory/*`、`playHistory.ts`（后者由 `8aa9a96b` 处理）等其它会话文件。**工程师"只精确 add 自己文件"的说法属实，无污染**。

---

## 2. 验证覆盖与质量说明

- 硬性门禁（typecheck / eslint / JSON / 构建）均由本人实跑，退出码与输出已记录，非采信自报。
- 三语键一致性用程序化集合 diff，不靠肉眼；明确区分历史存量 `dict.genre.冒険`。
- 残留中文采用"原始 grep → 规则过滤 → 重点文件人工语义判定"三段式，避免把 parity 比较键/品牌名/数据值误报为盲区。
- 用 `git blame` 与 `git show --stat` 交叉验证遗留中文来源与 commit 归属，区分"本轮引入"与"历史存量"。

---

## 3. 发现的问题清单（按严重度）

### P2（中，非代码缺陷，口径/交付管理）
- **P2-1 未推提交数口径矛盾**：工程师先报 14、后报 0；实测 `origin/main..HEAD = 14`。以 14 为准，由主理人决定是否/何时推送。
- **P2-2 批次 commit 映射错位**：lead 下发的 AH=`15978bda` 实为「新域注册」，playHistory toast 实际在 `8aa9a96b`（message 标 AH）。7 支清单与 commit message 批号不一致，建议交付记录统一修正，避免后续追溯错乱。功能不受影响。

### P3（低，范围外存量 / 预留，不阻塞收官）
- **P3-1 `views/weather/detail/index.tsx` 温度分级 label 仍为中文**：L75/78/81/84/86 的 `label: '寒冷'/'偏凉'/'舒适'/'偏热'/'炎热'`，在 L216 以 `{level.label}` 直接渲染，切 en/ja 仍显示中文。`git log -1` 显示这些行源自批 H `91fefda6`，**不在本轮 7 支改动范围**（架构决策表 §8 亦未列温度 label）；AO 虽已改该文件两处但只接了 `weatherCodeText`。**建议**：后续小批补 `weather.tempLevel.*` 5 键×3 语 + 助手接线。当前不构成阻塞。
- **P3-2 `sloganKey`/`featureKeys` 落键但无渲染点**：见 §1.6，键完整无误、无用户可见影响，判定可接受；如未来启用需确保渲染走 key。
- **P3-3 car3d store 遗留中文（历史存量）**：`store/car3d/carStore.ts` L32/52/55（`'获取车型列表失败'`/`` `未找到车型:${id}` ``/`'获取车型详情失败'`）、`sceneStore.ts` L29/63/70（`'初始化中...'`/`'加载完成'`）。`git blame` → `25a35a2f7`（2026-07-14），**非本轮引入且不在 7 支文件清单**；其中 `loadingStage` 在 `LoadingScreen.tsx:40` 与 `ThreeCanvas.tsx:67` 有渲染点，切 en/ja 会显示中文。建议登记为后续项，不归责本轮。

---

## 4. 收官结论（Round 1，AH~AO）

**本轮 7 批（AH~AO）范围内全部验收项 PASS，JSXText 全域归零、typecheck 0、三语键无缺失、生产构建通过、git 卫生干净、助手接线有效——可以收官。**

路由判定 **NoOne**：无本轮引入的源码 Bug，无需派工程师返工。P2 两项为口径/交付管理纠偏，P3 三项为范围外历史存量或可接受预留，均登记为后续项而非阻塞项。

---

## 5. AP 收尾批复验（Round 2，commit `973921c8`）

team-lead 重开 task #3 后，对工程师追加的 AP 批做独立回归复验。以下全部为本人实跑，不采信自报。

### 5.1 提交与工作区

```bash
git log --oneline -6
git merge-base --is-ancestor 973921c8 HEAD && echo ON_CHAIN
git show --stat 973921c8
git status --short
git rev-list --count origin/main..HEAD
```
- HEAD = `973921c8 feat(i18n): 收尾批 AP——AN壳层漏项与两处可见中文清零`；`ON_ANCESTOR_CHAIN` 成立。
- `git show --stat`：24 文件，均为 AP 声明范围（AN 壳层 composables/MessageBell、loadingStage 链、weather/detail、auth/common/menu/weather/car3d 三语 JSON、`.docs/11-26` 勘误）。**无 views/history、shareAdmin.json、workflow.json、.workbuddy/memory 等其它会话文件混入**。
- `git status --short`：仅两个未跟踪文档（本报告 + 架构分解文档），无源码遗漏。
- 未推数由 14 升至 **15**（AP 新增 1 支）。QA 全程未 push。

### 5.2 硬性门禁（重跑）

| 门禁 | 命令 | 结果 |
|------|------|------|
| typecheck | `pnpm --filter @pkg/admin adminFront:typecheck` | `TYPECHECK_EXIT=0`，0 error |
| JSXText 禁令 | `pnpm --filter @pkg/admin exec eslint "src/views/**/*.tsx" "src/components/**/*.tsx" --ext .tsx` | `ESLINT_EXIT=0`，0 error |
| 生产构建 | `npx vite build --outDir /tmp/admin-build-qa-ap` | `BUILD_EXIT=0`，`✓ built in 47.95s`，仅历史告警 |

### 5.3 三语 JSON 与静默缺键（重跑）

```
解析失败: 0 ；文件名集合一致: True ；各语文件数 18/18/18
叶子键总数: zh-CN 3191 / en-US 3191 / ja-JP 3192
en-US 缺失0 多出0 ；ja-JP 缺失0，仅多出 dict.json:dict.genre.冒険（历史存量）
```
与工程师自报的 3191/3191/3192 一致。

**额外新增的深度检查（工程师未要求、QA 主动加做）**：
```python
# 扫描 src 全域代码中所有 '域.子键.叶键' 形式字符串，逐键核对 zh JSON 叶子键集合
```
结果：**代码中疑似 i18n key 但 JSON 中不存在的数量 = 0**。这排除了 AP 新增 43 键出现"静默缺键"（即 `missingWarn:false` 下直接显示原始 key）的风险，也是架构文档 §9.3 强调的历史踩坑点。

### 5.4 关键链路逐条核查

- **`useGithubCallback.ts` .catch 括号（工程师提及中途修过）**：`L53 .catch(() => message.error(bridgeT('auth.github.loginFail')))` 三层括号正确闭合；L48/50/58/64~71/87~89 全部 bridgeT，无裸中文。typecheck 0 亦佐证语法正确。**PASS**。
- **`useUserDropdown.ts`**：中文仅存注释（L9/10/19/34~36），代码全 bridgeT。**PASS**。
- **`components/MessageBell/index.tsx`**：中文仅存注释，19 处 UI 文案已接 `t('common.msg.*')`。**PASS**。
- **temperature label（对应 §3 P3-1，AP 已修复）**：`weather/detail/index.tsx` L73~86 返回 `labelKey: 'weather.temp.{cold,cool,mild,warm,hot}'`，L216 渲染点改为 `{t(level.labelKey)}`；三语值实测 zh 寒冷/偏凉/舒适/偏热/炎热、en Cold/Cool/Comfortable/Warm/Hot、ja 寒い/やや涼しい/快適/やや暑い/暑い。**P3-1 已消解**。
- **loadingStage 链（工程师点名建议切语言实看，对应 §3 P3-3 的一部分，AP 已修复）**：
  - store 存 key：`sceneStore.ts` L29 初值 `car3d.ui.loading.initializing`、L63 `...done`、L70 重置 `...initializing`；
  - 传参方：`useCarModel.ts` L54/71 `car3d.ui.loading.modeling`、L104 `...done`、L107 `...failed`，4 处均传 key 而非译文；
  - 两个渲染点：`LoadingScreen.tsx` L40 `{t(sceneStore.loadingStage)}`、`ThreeCanvas.tsx` L67 `{t(sceneStore.loadingStage)}`，两者均已 `useI18n()` 取得响应式 `t`（ThreeCanvas 为 AP 新增）。
  - 链路为 store(key) → 渲染 `t(key)`，`t` 来自 `useI18n` 在 setup 中捕获，切语言会响应式重渲染。key 均经 §5.3 静默缺键扫描确认存在。**链路闭环，P3-3 的 loadingStage 部分已消解**。
  - 说明：QA 未启动浏览器做 en/ja 人工目视，但代码链路 + key 存在性 + 响应式 `t` 三重静态证据已足以证明文案随语言切换；若需运行时截图级确认，属额外体验验收，不阻塞本轮。

### 5.5 工程师两项保留判定复核（均判定正确）

- **router 保留判定**：`router/index.ts` 中文行为 ①routeMeta.title（L38 `403 无权访问`、L61 `播放历史`、L72 `分享详情`、L85 `作品详情`、L98 `文章详情`）②品牌前缀「攒点工具」（L165）③大量注释。`router/share-public.ts` 仅 L22 `title: '分享详情'`。`router/index.ts` L156~165 明示规则：页面标题 `menu.*` i18n key 优先、缺失才回退 `routeMeta.title`，品牌不翻译。符合 P1 约定，**保留判断正确，非漏翻**。
- **carStore.error 保留判定**：`carStore.ts` L32/52/55 的 `error.value` 中文，全域搜索 `carStore.error|useCarStore...error` 在 views/components/layouts **无任何 UI 渲染引用**（纯状态/日志），工程判断正确。注：本人 Round 1 报告 §3 P3-3 将其与 sceneStore.loadingStage 合并登记；AP 已修 loadingStage，而 carStore.error 经复核无渲染点，实际影响低于原估计，维持"范围外、可不处理"。
- **weather/detail error.value（工程师主动披露）**：L40 `'缺少日期参数'`、L56 `'获取天气数据失败'`，经查 L115 `<Empty description={error.value}>` **确有渲染点**，切 en/ja 且触发错误时仍显示中文。该行源自批 H `91fefda6`，不在 AH~AO/AP 范围，非本轮引入。登记为**范围外后续项**，不阻塞收官。

### 5.6 AP 复验结论

**AP 批 PASS，路由 NoOne。** AP 消解了 Round 1 的 P3-1（温度 label）与 P3-3 的 loadingStage 可见部分；新增代码无缺键、无污染、全域门禁保持 0。剩余非阻塞项：P2-1/P2-2（口径）、P3-2（slogan/features 预留）、P3-4（weather/detail error 兜底，范围外）。

**收官前请主理人拍板**：
1. 以 **15** 支未推为基线（AP 后口径），决定推送时机（QA 全程未 push）。
2. 对 P3-4（weather/detail error 兜底）明确"后续小批"或"永久保留"，避免重复争议。

---

## 6. AQ 补针最终复核（Round 3，commit `880c2416`）

team-lead 指派最后一次针对性复核（非全量），确认 P3-4 消解与最终收官。以下均本人实跑。

### 6.1 提交内容与工作区

```bash
git show --stat --format=... 880c2416
git merge-base --is-ancestor 880c2416 HEAD && echo ON_CHAIN
git status --short && git rev-list --count origin/main..HEAD
```
- HEAD = `880c2416 fix(i18n): 极小补针 AQ——weather detail 两处前端 fallback 三语化`，`ON_CHAIN` 成立。
- `git show --stat`：**5 文件**——`.docs/11-26/多语言剩余任务.md`（2 行勘误）、`zh-CN/en-US/ja-JP/weather.json`（各 4 行）、`views/weather/detail/index.tsx`（4 行）。**与派单预期完全一致，无任何杂项**（无 views/history、shareAdmin.json、workflow.json、.workbuddy/memory、其它会话文件）。
- `git status --short`：仅两个未跟踪文档（本报告 + 架构分解文档），无源码遗漏。
- 未推数 **16**（AQ 再加 1 支）。QA 全程未 push。

### 6.2 代码改动与 D3 边界（逐行实测）

```bash
sed -n '28,72p' src/views/weather/detail/index.tsx
```
- **L40**：`error.value = t('weather.error.missingDate')`（原 `'缺少日期参数'`）✓
- **L56**：`error.value = e instanceof Error ? e.message : t('weather.error.fetchFail')`（原兜底 `'获取天气数据失败'`）✓
- **D3 边界正确**：`e.message` 后端原文分支**保持不动、原样透传**，仅前端自定义 fallback 走 `t()`，符合 D3「后端 msg 原样、前端自定义文案三语化」约定。
- L115 渲染点 `<Empty description={error.value}>` 不变，此前显示的裸中文现由译文替代。

### 6.3 三语 JSON 与两键译文

```
解析失败: 0 ；文件名集合一致: True ；各语文件数 18/18/18
叶子键总数: zh-CN 3193 / en-US 3193 / ja-JP 3194
en-US 缺失0 多出0 ；ja-JP 缺失0，仅多出 dict.json:dict.genre.冒険（历史存量）
 weather.error.missingDate:
   zh-CN = '缺少日期参数' | en-US = 'Missing date parameter' | ja-JP = '日付パラメータがありません'
 weather.error.fetchFail:
   zh-CN = '获取天气数据失败' | en-US = 'Failed to fetch weather data' | ja-JP = '天気データの取得に失敗しました'
```
两键三语齐全且均为**实际译文**（非 key 原文回显）；叶子键 zh⊆en=ja 仍成立。

### 6.4 门禁快速复核

| 门禁 | 命令 | 结果 |
|------|------|------|
| JSXText 禁令 | `pnpm --filter @pkg/admin exec eslint "src/views/**/*.tsx" "src/components/**/*.tsx" --ext .tsx` | `ESLINT_EXIT=0`，AQ 未引入新 JSXText 中文 |
| typecheck | `pnpm --filter @pkg/admin adminFront:typecheck` | `TYPECHECK_EXIT=0`，0 error |
| 生产构建 | `npx vite build --outDir /tmp/admin-build-qa-aq` | `BUILD_EXIT=0`，`✓ built in 43.44s`，仅历史告警 |

### 6.5 最终结论

**P3-4（weather/detail error fallback）已消解。** AQ 补针 PASS，路由 **NoOne**。

team-lead 已拍板处置的历史非阻塞项（P2-1 未推数口径、P2-2 commit 批号映射、P3-2 slogan/features 预留键无渲染点、carStore.error 无渲染点保留、MessageBell parity label 保留）均属交付记录口径或设计约定内的保留，**不计为未完成任务**。

**至此 AH~AO + AN-landing + AP + AQ 全部批次验证完毕：JSXText 全域 0、typecheck 0、三语叶子键 3193/3193/3194（ja 仅历史键）、静默缺键 0、生产构建通过、git 卫生干净——全部 PASS，无剩余非阻塞源码问题，正式收官。**

**交付基线**：未推提交数 **16**（QA 全程未 push，推送时机由 team-lead 决定）。

*报告完 · QA 严过关（Yan）· Round 1（AH~AO）+ Round 2（AP）+ Round 3（AQ）· 最终收官*
