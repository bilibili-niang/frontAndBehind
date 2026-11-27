# 管理端多语言 Literal 盲区收尾——增量架构分解

> 2026-11-27　架构师：高见远（Gao）　承接 `.docs/11-26/多语言剩余任务.md`（§1.1~§1.3 / §4 铁律 8 条 / §4.1 typecheck 门禁）与 `.docs/11-25/admin多语言需求.md`（D1-D6）。
> 本文只做**增量设计 + 批次任务分解**，不含业务代码实现。批次名延续 AA→AG 之后，从 **AH** 起。

---

## 0. 亲自核实结论（与上游口径的差异，以此文为准）

### 0.1 消息域准确数量 = **15 域 × 3 语 = 45 JSON**（不是 13，也不是 14）

上游两个口径均陈旧：任务清单写「13 域 / 39 JSON」，主理人转述写「14 域」。实测 `apps/admin/src/locales/index.ts` 与磁盘 `zh-CN/*.json` 一致，共 **15 个域**：

`common` `menu` `core` `perm` `shareAdmin` `dict` `sharePublic` `weather` `market` `setting` `workflow` `auth` `tools` `api` `blog`

证据（index.ts 四处触点）：
- L11–L25：15 条 `import zhCN<Domain> from './zh-CN/<domain>.json'`
- L37：`const zhCNMessages = { ...15 个 spread }`
- L44 / L46：`Promise.all([15 个 import(...)])` 各一份（en-US / ja-JP）

每个域 JSON 顶层以自身域名为命名空间（如 `api.json` → `{ "api": {...} }`），因此新增域用 `Object.assign` 合并不会键冲突。域内二级结构抽查：`api` = `blog, aiQuiz, message, github, cron, share, market, workflow, aiProvider, panCrawl, shareHealth, playHistory`；`dict` = `platform, shareStatus, sourceType, ...`；`common` = `langName, search, reset, ...`；`sharePublic` = `history, detail, home, card, public, blog`。

> **结论：新增 3 个域后为 18 域 / 54 JSON**。`index.ts` 是唯一注册瓶颈，全仓仅此一处。

### 0.2 `api/playHistory.ts` 当前状态：**可安全接手**（占用已解除，但仍有 14 个未推送提交）

- `git status --short` 仅 `.workbuddy/memory/2026-11-27.md` 被修改；`playHistory.ts` **无未提交改动**（工作树干净）。
- 7 处中文 toast 仍在 L49 / L60 / L66 / L76（×2）/ L86（×2），实际文件已是播放历史增强 P2 版本（多了 `listUnfinishedPlayHistory`，L63–L66）。
- **关键发现**：`api.json` 的 `api.playHistory` 子树**七键已齐全且三语齐备**：
  `progressFail / listFail / unfinishedFail / removed / removeFail / cleared / clearFail`。
  → 该批是**纯代码接线**（把字面量替换为 `bridgeT('api.playHistory.*', 中文兜底)`），**零 JSON 改动、零 index.ts 改动**，是全清单风险最低的一项。
- 占用来源确认为 `.docs/11-27/播放历史交互增强方案.md` 对应的会话（P0/P1/P2 全部落地，提交 `bd9c3f8f` 等）。其自测口径明确「多语言会话的未提交改动与未推提交不碰、不推」。
- 当前 `main` 相对 `origin/main` 有 **14 个未推送提交**（AA~AG 批 + 播放历史 P0~P2）。**本轮全部批次一律不 push**。

### 0.3 目录规模抽查（Grep 命中行数，含注释/兜底/数据值，非净盲区）

| 范围 | 文件数 | 命中行数（实测） | 主理人非注释口径 | 判定 |
|------|--------|------------------|------------------|------|
| `constants/**` | 11 | 477 | 302 | 大量合规兜底 + 数据字典（见 §8），净盲区约 50–70 |
| └ `share.ts` 156 / `tools.ts` 161 | 2 | 317 | — | **P4/铁律5 已合规，本次不翻** |
| └ `holidays.ts` 45 / `market.ts` 48 / `navConfig.ts` 25 | 3 | 118 | — | 数据值 + UI 标签混合 |
| `views/**` 全域 | ~200 | — | — | 见下方分目录 |
| └ `views/market/**` | ~25 | ~443 | 211 | 真盲区，需整批处理 |
| └ `views/holiday/**` | 4 | 100 | 85 | index 53 / theme 15 / data 24 / utils 8 |
| └ `views/car3d/index.tsx` | 1 | 22 | 16 | UI 文案 |
| └ `views/ai-quiz/index.tsx` | 1 | 24 | 19 | 后台列表，无 useI18n |
| └ `views/quiz/index.tsx` | 1 | 32 | 13 | JSXText 已清，Literal 另算 |
| `components/car3d/**` | 16 | ~?（家族合 80） | 80 | three/ 5 + ui/ 9 + 2 barrel |
| `composables/**` | 23 | 525 | 95 | 其中 car3d 家族 8 文件命中 160（净 20）；authFlow 81 为批 M 兜底 |
| `utils/**` | 3 | 135 | 62 | weatherApi 78 / messageParser 33 / cronUtils 24 |
| `components/landing/**` | 7 | ~? | 51 | 含 `STAT_LABELS` 模块级数组（HeroSection） |
| `api/playHistory.ts` | 1 | 7 | 7 | 键已齐，纯接线 |
| `api/car3d/carApi.ts` | 1 | ~79 | 79 | Mock 数据字典，逐类判定 |

> **重要口径修正**：主理人给的「constants 302 / composables 95 / utils 62」等数字来自「排除注释行」的 grep，但**仍未排除 `bridgeT(key, '中文兜底')` 的第二参数**。按铁律 4，中文兜底是合规写法，不是盲区。因此各批**预估处数只作工作量参考**，实际漏翻以「非兜底、非数据值、非注释」三条件筛选为准；建议每批开工前用 §9.3 的分类脚本生成精确清单。

### 0.4 car3d 家族精确文件清单（26 个源文件）

- `views/car3d/index.tsx`（1）
- `components/car3d/`：根 `index.ts`；`three/index.ts` + `CarModel.tsx` `EnvironmentMap.tsx` `HotspotMarker.tsx` `ParticleSystem.tsx` `ThreeCanvas.tsx`；`ui/index.ts` + `ColorPicker.tsx` `LoadingScreen.tsx` `NavBar.tsx` `SpecCard.tsx` `ControlPanel.tsx` `EnvironmentSwitcher.tsx` `ViewSelector.tsx` `HotspotPopup.tsx`（16）
- `composables/car3d/`：`index.ts` `useAirflowSimulation.ts` `useEnvironment.ts` `useCarModel.ts` `useDoorAnimation.ts` `useThreeScene.ts` `useLightControl.ts` `useCameraControl.ts`（8）
- `api/car3d/carApi.ts`（1）

### 0.5 壳层文件定位（glob 已实测）

`layouts/MainLayout/index.tsx`、`components/MessageBell/index.tsx`（其文案解析在 `utils/messageParser.ts`、`store/message.ts`）、`components/appUserDropdown/index.tsx`（配合 `composables/useUserDropdown.ts`）、`router/index.ts`、`router/share-public.ts`、`constants/navConfig.ts`。

---

## Part A：系统设计

### 1. Implementation Approach

#### 1.1 核心技术难点

1. **共享文件瓶颈**：`locales/index.ts` 是全仓唯一域注册点，四处触点（import / zh spread / en 数组 / ja 数组）。任何两批同时改必冲突。
2. **重复计数噪声**：grep 中文命中 ≠ 待翻。需区分 ①合规兜底（`bridgeT` 第二参）②数据值（parity/品牌/日期/枚举）③真 UI 文案。
3. **数据字典的语义分层**：同一对象里 `id/hex/date` 是数据、`name/description` 是 UI 文案（如 carApi 的 hotspots、weatherApi 的 description、holidays 的 name）。不能整对象翻，也不能整对象留。
4. **模块级/纯函数通道**：landing 的 `STAT_LABELS`、car3d 的 composables、utils 的纯函数都不在 setup 闭包内 → 必须用 `bridgeT`（`@pkg/utils`），不能误用 `useI18n`。
5. **三语键静默缺失**：typecheck 不覆盖 i18n 缺键（11-27 批 U 踩坑）；en/ja 必须程序化校验键集合与 zh 一致。

#### 1.2 选型与模式

- **不新增任何依赖**。沿用 vue-i18n@9 `legacy:false`、`useI18n().t`（组件 setup）/ `bridgeT`（模块级与纯函数）/ `coreT`（@pkg/core 非组件层）三通道。
- **字典并行字段模式**（铁律 5 扩展）：对需要翻译的数据字典对象，保留原中文字段作数据/兜底，新增 `<field>Key` 字段，渲染统一走小助手：
  - `weatherCodeText(code, t)`、`holidayName(h, t)`、`carSpecText/carHotspotText/carColorText/carDoorText/carLightText`
  - 已有范式：`tagText(conf, t)` / `translateOptions(options, t)` / `platformText(platform, t)` / `linkStatusText`
- **域拆分策略**：新增 3 域 `car3d` / `quiz` / `holiday`（各 3 JSON，共 9）；其余复用现有域，避免扩大注册面。
- **架构模式**：分层（locales 注册层 → 域 JSON 数据层 → bridge/i18n 通道层 → 消费层），单向依赖，消费层不反向改注册层。

#### 1.3 共享文件冲突治理（推荐结论）

**策略：单批基建 + 单一所有者 + 域文件独占。**

1. **只有 AH 批改 `locales/index.ts`**，一次性注册 3 个新域（空骨架 `{"car3d": {}, "quiz": {}, "holiday": {}}` 三语各一份）。AH 完成后 **index.ts 冻结**，后续 7 批一律不再碰。
2. **后续批次只往「自己拥有的域 JSON」追加键**：AI/AJ → `car3d.json`；AK → `holiday.json`；AL → `quiz.json`；AM → `market.json`；AN → `common/menu/core/dict/sharePublic.json`；AO → `weather.json`。
3. **一个域 JSON 在任一批次只能由一个工程师写**；同域跨批必须串行（AI→AJ 同写 car3d.json，故串行）。
4. **推荐并发度：2 名工程师、固定写权限、流水线并行**：
   - 工程师 A（数据/大件线）：AH → AI → AJ → AK
   - 工程师 B（页面/壳层线）：AL → AM → AN → AO（AL 需等 AH 的 `quiz` 域注册，故 B 从 AL 起要等 AH 落地；可让 B 先做不依赖新域的 AM，再回头 AL）
   - **修正后的最优流水**：A 做 AH 期间，B 并行做 AM（market 域已存在，零 index.ts 依赖）→ AH 完成后 A 走 AI→AJ→AK，B 走 AL→AN→AO。
   - **绝不允许 3 人同时动 locales 目录**；QA（task #3）在两线都 commit 后统一跑全量门禁。

### 2. File List（相对 `frontApps/apps/admin/src/`，按批次归属）

**AH 基建与新域注册**
- `locales/index.ts`
- `locales/{zh-CN,en-US,ja-JP}/car3d.json`（新建）
- `locales/{zh-CN,en-US,ja-JP}/quiz.json`（新建）
- `locales/{zh-CN,en-US,ja-JP}/holiday.json`（新建）
- `api/playHistory.ts`

**AI car3d UI 与交互层**（见 §0.4 前 25 个源文件）
- `views/car3d/index.tsx`
- `components/car3d/**`（16 文件）
- `composables/car3d/**`（8 文件）
- `locales/{zh-CN,en-US,ja-JP}/car3d.json`（追加 `ui.*` 子树）

**AJ carApi 数据字典**
- `api/car3d/carApi.ts`
- `locales/{zh-CN,en-US,ja-JP}/car3d.json`（追加 `data.*` 子树，与 AI 串行）
- `types/car3d.ts`（若需为 CarModel 增 `xxxKey` 字段类型）

**AK 节假日家族**
- `views/holiday/index.tsx`、`views/holiday/holidayTheme.ts`、`views/holiday/holidayUtils.ts`、`views/holiday/holidayData.ts`
- `constants/holidays.ts`
- `locales/{zh-CN,en-US,ja-JP}/holiday.json`

**AL quiz 家族**
- `views/ai-quiz/index.tsx`、`views/quiz/index.tsx`
- `api/aiQuiz.ts`（仅判定 `AI_QUIZ_STATUS_LABEL` / `AI_QUIZ_THEME_LABEL` 是否 parity 数据；toast 已在 AC 完成，不重复）
- `locales/{zh-CN,en-US,ja-JP}/quiz.json`

**AM market Literal 收尾**
- `views/market/**`（`index.tsx`、`gold/*`、`events/*`、`watch/*`、`quotes/*`、`symbols/*`、`news/*`、`outlook/*`、`settings/*`、`components/*`、`chartTheme.ts`）
- `constants/market.ts`
- `api/market/index.ts`
- `locales/{zh-CN,en-US,ja-JP}/market.json`（追加键）

**AN 壳层与 landing**
- `components/landing/*`（`LandingHeader.tsx` `HeroSection.tsx` `FooterSection.tsx` `HotResourcesSection.tsx` `BottomRevealSection.tsx` `bottom-reveal-icons.tsx` `ToolMegaMenu/index.tsx`）
- `composables/useGithubCallback.ts`、`useUserDropdown.ts`、`useConfirmAction.tsx`
- `components/MessageBell/index.tsx`、`components/appUserDropdown/index.tsx`、`layouts/MainLayout/index.tsx`
- `router/index.ts`、`router/share-public.ts`
- `constants/navConfig.ts`
- `locales/{zh-CN,en-US,ja-JP}/{common,menu,core,sharePublic}.json`（追加键）

**AO 数据字典终判（P2 / 待拍板）**
- `utils/weatherApi.ts`、`utils/cronUtils.ts`、`utils/messageParser.ts`
- `constants/cron.ts`、`constants/crawl.ts`、`constants/index.ts`、`constants/tools.ts`、`constants/share.ts`
- `api/request.ts`
- `locales/{zh-CN,en-US,ja-JP}/{weather,common}.json`（追加键）
- `views/decoration/**`、`views/welcome/index.tsx`、`views/error/**`（杂页 Literal 残，可拆为 AP）

### 3. Data Structures and Interfaces（Mermaid classDiagram）

```mermaid
classDiagram
    class LocaleRegistry {
        +AppLocale locale
        +zhCNMessages: Record
        +lazyMessages: Record
        +createAppI18n(initial) I18n
        +ensureLocaleMessages(i18n, locale) Promise
        +detectLocale() AppLocale
        note "index.ts 唯一注册点；AH 后冻结"
    }
    class DomainJson {
        +namespace: string
        +ui: Record~string,string~
        +data: Record~string,string~
        +trilingual: zh-CN~en-US~ja-JP
    }
    class I18nChannel {
        +useI18n() t
        +bridgeT(key, fallback, params?) string
        +coreT(key, params?) string
        note "组件 setup=t；模块级/纯函数=bridgeT；core=coreT"
    }
    class WeatherCodeMap {
        +code: number
        +description: string
        +descriptionKey: string
        +icon: string
        +getWeatherScene(code) WeatherScene
    }
    class Holiday {
        +name: string
        +nameKey: string
        +date: string
        +days?: number
        +workDays?: string[]
        +restDays?: string[]
        +accent?: string
    }
    class CarModel {
        +id: string
        +name: string
        +brand: string
        +series: string
        +sloganKey: string
        +specsKey: string
        +hotspotsKey: string
        +colorsKey: string
        +doorsKey: string
        +lightsKey: string
        +getColors() CarColor[]
    }
    class CarColor {
        +id: string
        +name: string
        +nameKey: string
        +hex: string
        +priceModifier: number
    }
    class DictHelpers {
        +tagText(conf, t) string
        +translateOptions(options, t) Option[]
        +platformText(platform, t) string
        +weatherCodeText(code, t) string
        +holidayName(h, t) string
        +carText(field, key, t) string
    }
    class ApiToastPattern {
        +reqResolve(req) ReqHandle
        +reqToast(opts) ReqHandle
        +errorMsg: bridgeT("api.*", zhFallback)
    }

    LocaleRegistry "1" o-- "18" DomainJson : registers (zh eager / en-ja lazy)
    DomainJson <.. I18nChannel : key lookup
    I18nChannel <.. DictHelpers : uses t
    WeatherCodeMap "1" <.. DictHelpers : weatherCodeText
    Holiday "1" <.. DictHelpers : holidayName
    CarModel "1" *-- "6" CarColor : colors
    CarModel "1" <.. DictHelpers : carText
    ApiToastPattern ..> I18nChannel : bridgeT
```

### 4. Program Call Flow（Mermaid sequenceDiagram）

```mermaid
sequenceDiagram
    participant Dev as 工程师(AH)
    participant Idx as locales/index.ts
    participant Json as 域 JSON ×3语
    participant I18n as i18n 单例
    participant Cmp as 组件 setup
    participant Mod as 模块级/纯函数
    participant Api as api/playHistory

    Note over Dev,Json: —— AH 基建（唯一碰 index.ts 的批次）——
    Dev->>Idx: 加 3 域 import + zh spread + en/ja lazy 数组各 1 项
    Dev->>Json: 新建 car3d/quiz/holiday 各 3 份空骨架 {"域":{}}
    Dev->>Api: 7 处 errorMsg/successMsg → bridgeT('api.playHistory.*', 中文兜底)
    Api->>I18n: bridgeT 查 key（三语键已存在，无需改 JSON）
    I18n-->>Api: 当前 locale 文案 / zh 兜底

    Note over Dev,Json: —— 后续批次（AI~AO，index.ts 冻结）——
    Dev->>Json: 仅往自己域 JSON 追加键（zh/en/ja 同步）
    Dev->>I18n: ensureLocaleMessages 懒载入 en/ja（缓存）

    Note over Cmp,Mod: —— 三通道消费 ——
    Cmp->>I18n: const { t } = useI18n(); t('car3d.ui.hotspot.title')
    Mod->>I18n: bridgeT('weather.phenomenon.61', '小雨')
    Mod->>I18n: bridgeT('holiday.name.spring', '春节')
    Mod->>I18n: coreT('core.*') （@pkg/core 非组件层）

    Note over Mod,Json: —— 数据字典渲染（保留数据 + 并列 Key）——
    Mod->>Mod: weatherCodeText(code, t) → t(descriptionKey) ?? description
    Mod->>Mod: holidayName(h, t) → t(nameKey) ?? name
    Mod->>Mod: carText(color, 'car3d.data.color', t) → t(color.nameKey) ?? color.name

    Note over Dev,Json: —— 门禁（每批）——
    Dev->>Json: node -e JSON.parse × 全部 54 文件
    Dev->>Json: 三语叶子键集合 diff（zh ⊇ en = ja）
    Dev->>I18n: pnpm adminFront:typecheck（全仓 0）
    Dev->>I18n: eslint 改动文件（JSXText 禁令 0）
    Dev->>I18n: pnpm adminFront:build:prod（通过）
```

### 5. Anything UNCLEAR（见 §10 待明确项）

- `views/holiday/holidayData.ts` 与 `constants/holidays.ts` 是否同一数据源的两份拷贝？若是，翻译只需处理真源，另一处改引用（需主理人确认）。
- `views/tools/utils/**` 与 `constants/tools.ts` 的中文多为工具数据字典（如 `emojiDict.ts` 145 行、`chineseText.ts` 140 行），P4 文档标为「可选后续」，本轮**不纳入**；若主理人要一并收口，另立 AP 批。
- `routeMeta.title/description/keywords` 按 P1 约定保留 zh 兜底 → 不计入盲区（D4 SEO 由 titleKey 通道处理）。

---

## Part B：任务分解

### 6. Required Packages

**无新增第三方依赖**（全部复用既有 vue-i18n@9 / @pkg/utils bridgeT / @pkg/core coreT）。门禁脚本用 Node 内置 `fs` + `path`，不引入工具包。

### 7. 批次总表（主理人要求的交付核心）

| 批次 | 名称 | 精确文件清单（相对 admin/src） | 预估中文处数 | 归属消息域 | UI文案 vs 数据值判定要点 | 依赖 |
|------|------|--------------------------------|--------------|------------|--------------------------|------|
| **AH** | 基建注册 + playHistory 接线 | `locales/index.ts`；`locales/{zh,en,ja}/{car3d,quiz,holiday}.json`(新建空骨架)；`api/playHistory.ts` | 7 | 新域 `car3d`/`quiz`/`holiday` + 复用 `api`（键已齐） | toast 是 UI 文案→bridgeT；三语键已存在，**零 JSON 改动** | 无（首个） |
| **AI** | car3d UI 与交互层 | `views/car3d/index.tsx`；`components/car3d/**`(16)；`composables/car3d/**`(8)；`locales/{zh,en,ja}/car3d.json`(追加 `ui.*`) | ~116 | `car3d`（新域 UI 子树） | NavBar/SpecCard/HotspotPopup/ControlPanel 等所有可见文案→翻；`id/hex/category/type/icon` 作比较键→保留 | AH |
| **AJ** | carApi 数据字典 | `api/car3d/carApi.ts`；`types/car3d.ts`(加 Key 字段)；`locales/{zh,en,ja}/car3d.json`(追加 `data.*`) | ~79 | `car3d`（data 子树） | 品牌/车系/车型名+slogan→保留（品牌资产）；spec/description/hotspots/colors/doors/lights 的名称→并列 `xxxKey` 翻；`id/hex/numeric/currency/modelPath` 保留 | AH、AI（同写 car3d.json，串行） |
| **AK** | 节假日家族 | `views/holiday/{index,holidayTheme,holidayUtils,holidayData}.tsx/.ts`；`constants/holidays.ts`；`locales/{zh,en,ja}/holiday.json` | ~85 | `holiday`（新域） | `Holiday.name`(元旦/春节)→并列 `nameKey` 翻；`date/workDays/restDays/days/accent` **绝不翻**；主题色名、空态/降级提示→翻 | AH |
| **AL** | quiz 家族 | `views/ai-quiz/index.tsx`；`views/quiz/index.tsx`；`api/aiQuiz.ts`(仅判定)；`locales/{zh,en,ja}/quiz.json` | ~32 | `quiz`（新域） | 列表列头/按钮/状态标签→翻；`AI_QUIZ_STATUS_LABEL`/`THEME_LABEL` 若后端 parity→保留并列 labelKey；toast 已在 AC 完成不重复 | AH |
| **AM** | market Literal 收尾 | `views/market/**`(~25 文件)；`constants/market.ts`；`api/market/index.ts`；`locales/{zh,en,ja}/market.json` | ~211 | `market`（现有域追加） | 组件可见文案→翻；`spec.ts`/`catalog.tsx`/`chartTheme.ts` 中的 symbol 代码/颜色/图表配置→保留；parity label 走 `tagText` | 无（域已存在，可与 AH 并行） |
| **AN** | 壳层与 landing | `components/landing/**`(7)；`composables/{useGithubCallback,useUserDropdown,useConfirmAction}`；`components/MessageBell/index.tsx`；`components/appUserDropdown/index.tsx`；`layouts/MainLayout/index.tsx`；`router/{index,share-public}.ts`；`constants/navConfig.ts`；`locales/{zh,en,ja}/{common,menu,core,sharePublic}.json` | ~180–210（口径重叠，见 §0.3） | `common`/`menu`/`core`/`sharePublic`（现有域追加） | `STAT_LABELS` 模块级数组→bridgeT；`useGithubCallback` 的 URL/base 拼接注释→保留；`routeMeta.title` 按 P1 保留 zh 兜底；MessageBell 模板 19 处→t | 无（域已存在，可与 AH 并行） |
| **AO** | 数据字典终判（P2，待拍板） | `utils/{weatherApi,cronUtils,messageParser}.ts`；`constants/{cron,crawl,index,tools,share}.ts`；`api/request.ts`；`locales/{zh,en,ja}/{weather,common}.json`；可选 `views/{decoration,welcome,error}/**` | ~62 + 杂页 ~30 | `weather`/`common`（现有域追加） | 见 §8 决策表；`tools.ts` 的 `title/description/keywords` 与 `share.ts` 的 parity label **保留不翻** | AH（若需新键则域已注册；本批不碰 index.ts） |

**批次总量**：8 批、约 60 个源文件、约 700–780 处净 Literal（区别于上游「约 1200 行」含注释/兜底的口径）。

### 8. 数据字典决策表（工程师逐条判定规则，不再纠结）

| 数据 | 字段 | 决策 | 实施方式 |
|------|------|------|----------|
| `utils/weatherApi.ts` `weatherCodeMap`（28 code） | `description`（晴/小雨/雷暴…） | **翻译**（UI 直接展示） | 并列 `descriptionKey: 'weather.phenomenon.<code>'`，保留 `description` 作 parity/兜底；新增 `weatherCodeText(code, t)`；`weather` 域追加 `phenomenon.*` 28 键×3语 |
| 同上 | `icon` / `weatherSceneMap.scene` / `intensity` | **保留** | 引擎/动画比较键，非文案 |
| `constants/holidays.ts` `HOLIDAYS[]` | `name`（元旦/春节/清明节…） | **翻译**（并列键，不覆盖数据） | 加 `nameKey: 'holiday.name.<slug>'`，保留 `name`；新增 `holidayName(h, t)`；`holiday` 域追加 `name.*` |
| 同上 | `date/workDays/restDays/days/accent` | **保留** | 国务院放假安排数据，禁用规则外推 |
| `api/car3d/carApi.ts` | `brand` / `series` / `name`（星驰汽车/星耀系列/星耀 豪华版） | **保留** | 品牌与车型资产名，等同「攒点工具」（铁律 5） |
| 同上 | `slogan` / `specs.*`（engine/seats/audio/screen/assistant）/ `hotspots[].title,description` / `colors[].name` / `doors[].label` / `lights[].label` / `features[]` | **翻译** | 并列 `xxxKey`（按稳定 id 命名，如 `car3d.data.hotspot.hs-1.title`），保留中文字段；渲染走 `carText`/专用助手；`car3d.data.*` 子树 |
| 同上 | `id` / `hex` / `type` / `priceModifier` / `currency` / `modelPath` / 数值 | **保留** | 渲染/计算/资源键 |
| `constants/tools.ts` `TOOL_REGISTRY` | `title/description/keywords` | **保留（已在 P4 合规）** | 已有 `labelKey`/`descKey` 供 UI，`title/description` 是中文搜索语料与兜底；`ToolCategory` 联合类型与 `TOOL_CATEGORIES[].label` 是过滤比较值，保留 |
| `constants/share.ts` `TMDB_SOURCE_LABEL` / `META_SOURCE_DESC` | 全部中文值 | **保留** | 带后端 parity 校验的 label（铁律 5），渲染已走 `tagText(conf, t)` |
| `constants/{cron,crawl,index}.ts`、`utils/{cronUtils,messageParser}.ts` | 用户界面提示 / toast / 选项 label | **翻译** | `common.*` 或既有对应域；纯函数用 `bridgeT` |
| `api/aiQuiz.ts` `AI_QUIZ_STATUS_LABEL` / `AI_QUIZ_THEME_LABEL` | 状态/主题中文 | **判定后保留** | 若后端返回同值做 parity → 保留并列 labelKey；否则翻 `quiz.*`（AL 批内定） |
| `routeMeta.title/description/keywords` | 中文 | **保留** | P1 约定：保留 zh 兜底，SEO 用 titleKey 通道（D4） |

**通用判定顺序（每遇一条中文按序问）**：
1. 是否为 `bridgeT/coreT/t` 的第二参兜底？→ **是：合规，跳过**。
2. 是否为后端 parity / 枚举比较键 / id / 数值 / 日期 / 颜色 / URL / 品牌资产？→ **是：保留**。
3. 是否用户可见文案（toast / label / 说明 / 空态 / 表头 / 按钮）？→ **是：翻译 + 并列 Key**。
4. 都不确定 → 列入 §10 待明确项，**不要自行翻**。

### 9. 门禁清单（每批必跑，缺一不可）

#### 9.1 命令（在仓库根 `/z/frontAndBehind` 执行）

| # | 门禁 | 命令 | 通过标准 |
|---|------|------|----------|
| 1 | 全仓 typecheck | `pnpm adminFront:typecheck` | 0 error（§4.1 现状：admin 侧 0 + fork 1423 已根因清零） |
| 2 | ESLint（改动文件） | `cd frontApps && pnpm --filter @pkg/admin exec eslint <改动文件...> --ext .ts,.tsx` | 0 error / 0 JSXText CJK 违规 |
| 3 | JSXText 全域禁令 | `cd frontApps && pnpm --filter @pkg/admin exec eslint "src/views/**/*.tsx" "src/components/**/*.tsx" --ext .tsx` | 持续 0 |
| 4 | JSON 语法 | `node -e "require('fs').readdirSync('frontApps/apps/admin/src/locales/zh-CN').filter(f=>f.endsWith('.json')).forEach(f=>JSON.parse(require('fs').readFileSync('frontApps/apps/admin/src/locales/zh-CN/'+f,'utf8')))"`（zh/en/ja 各跑一遍） | 54 文件全部可解析 |
| 5 | 三语 key 校验 | 见 §9.3 脚本思路 | zh 叶子键集合 ⊆ en = ja，无缺失 |
| 6 | 生产构建 | `pnpm adminFront:build:prod` | 退出码 0 |
| 7 | git 提交 | `git add <精确文件列表>` → `git commit` | 见 §9.2 |

#### 9.2 git 提交约束（铁律 8 强化）

- **只 `git add` 本批精确文件**，禁止 `git add -A` / `git add .`；`.workbuddy/memory/2026-11-27.md` 的既有修改**不碰**。
- 改后先 `touch <file>` 再 add，防 stat-cache 跳过（铁律 8）。
- **不 push**：当前已有 14 个未推送提交（AA~AG + 播放历史 P0~P2），本轮全部本地提交即可，由主理人统一决定推送。
- **避开占用文件**：`views/history/index.tsx` / `index.scss` / `sharePublic.json` 属播放历史增强会话，本轮 **AN 批不得顺手改 `sharePublic.json` 的 `history.*` 子树**（只允许追加其它子树，且 commit 前 `git diff` 确认无 history 字段变更）。
- AH 批的 `api/playHistory.ts` 虽已 git-clean，commit 前仍需 `git log -1 -- <file>` 确认无新占用提交。

#### 9.3 三语 key 校验脚本思路（Node 内置，勿引入依赖）

```js
// 思路：递归收集叶子路径 a.b.c，比较三语集合
const fs = require('fs'), path = require('path')
const root = 'frontApps/apps/admin/src/locales'
const leaf = (o, p = '') => Object.entries(o).flatMap(([k, v]) =>
  v && typeof v === 'object' ? leaf(v, p + k + '.') : [p + k])
const keys = (loc) => fs.readdirSync(`${root}/${loc}`)
  .filter(f => f.endsWith('.json'))
  .flatMap(f => leaf(JSON.parse(fs.readFileSync(`${root}/${loc}/${f}`, 'utf8')))
    .map(k => `${f.replace('.json','')}.${k}`))
const [zh, en, ja] = ['zh-CN','en-US','ja-JP'].map(keys)
const missingEn = zh.filter(k => !en.includes(k)), missingJa = zh.filter(k => !ja.includes(k))
if (missingEn.length || missingJa.length) { console.error({ missingEn, missingJa }); process.exit(1) }
```

> 补充：新增键必须**程序化验证存在**（铁律 7，wind 键曾静默失败）；英文 JSON 值内双引号必须转义（removeConfirm 曾破语法）。

### 10. 风险与待明确项（需主理人或用户拍板）

| # | 问题 | 影响 | 我的建议 |
|---|------|------|----------|
| Q1 | **新增 3 域是否可接受？**（car3d / quiz / holiday）→ 15→18 域、45→54 JSON | 决定 AH 基建范围 | 建议接受：`car3d` 体量大值得独立；`quiz`/`holiday` 若想省注册，可改挂 `common.quiz`/`dict.holiday`，则 AH 只需注册 1 域 |
| Q2 | **并发人数**：我推荐 2 人流水线（A 数据线、B 页面线）；若只能 1 人则 AH→AO 全串行 | 工期 vs 冲突风险 | 强制 2 人上限；3 人以上必然在 locales 目录打架 |
| Q3 | **`views/holiday/holidayData.ts` 与 `constants/holidays.ts` 是否重复数据源？** | 决定 AK 是翻一份还是两份 | 若同数据两处，改真源 + 消费方引用，避免双维护 |
| Q4 | **`views/tools/utils/**` 与 `constants/tools.ts` 数据字典是否纳入本轮？** | 约 500+ 中文命中，工作量翻倍 | 建议**不纳入**（P4 已标「可选后续」，且多为数据值）；确需则另立 AP 批 |
| Q5 | **`api/aiQuiz.ts` 状态/主题 label 有无后端 parity？** | 决定 AL 是翻还是留 | 有 parity→保留并列 labelKey；无→翻 `quiz.*`；需后端契约确认 |
| Q6 | **14 个未推送提交何时推？** | 影响 QA 全量验证基线 | 本轮不推；QA 在当前 HEAD 上验证，推送由主理人统一决定 |
| Q7 | **`views/history/index.tsx` 的 Literal 残（§1.2 ~30 处）归属哪批？** | 与播放历史会话写权限冲突 | 建议**本轮不做**，待该会话完全收尾后单独批；AN 不得碰 `sharePublic.history.*` |
| Q8 | 13 域 / 14 域口径错误是否需回改文档？ | 文档一致性 | 建议在 `.docs/11-26/多语言剩余任务.md` 顶部加勘误：「实测 15 域 / 45 JSON」 |

### 11. Task List（按系统规范 ≤5 个工程任务，映射上述 8 批）

| Task ID | 任务名 | 覆盖批次 | 源文件（来自 §2） | 依赖 | 优先级 |
|---------|--------|----------|-------------------|------|--------|
| **T01** | 项目基础设施：基建注册 + playHistory 接线 | AH | `locales/index.ts`、9 个新域 JSON、`api/playHistory.ts` | 无 | P0 |
| **T02** | 3D 展示域：car3d UI + 数据字典 | AI、AJ | `views/car3d/**`、`components/car3d/**`、`composables/car3d/**`、`api/car3d/carApi.ts`、`types/car3d.ts`、`car3d.json` | T01 | P0 |
| **T03** | 页面域批次：holiday + quiz | AK、AL | `views/holiday/**`、`constants/holidays.ts`、`views/{ai-quiz,quiz}/**`、`api/aiQuiz.ts`、`holiday.json`、`quiz.json` | T01 | P1 |
| **T04** | 页面域批次：market Literal 收尾 | AM | `views/market/**`、`constants/market.ts`、`api/market/index.ts`、`market.json` | 无（可与 T01 并行） | P1 |
| **T05** | 壳层/landing/数据字典终判 + 全量门禁收官 | AN、AO + QA | `components/landing/**`、壳层 composables/router/layout、`utils/**`、`constants/**`、`common/menu/core/sharePublic/weather.json` | T01、T04 | P1 |

### 12. Shared Knowledge（工程师必读）

- **三通道**：组件 setup → `useI18n` 的 `t`（闭包捕获）；模块级/纯函数 → `bridgeT(key, 中文兜底)`（`@pkg/utils`）；`@pkg/core` 非组件层 → `coreT`。
- **铁律 4 补充**：setup 在 55 行外的文件自适应注入会误判成 bridgeT（可用但不响应切语言），须人工改 `t`。
- **铁律 5**：带后端 parity 的 label 保留 zh + 并列 `labelKey`；渲染统一 `tagText(conf, t)` / `translateOptions(options, t)` / `platformText(platform, t)`；本次新增 `weatherCodeText` / `holidayName` / `carText` 同范式。
- **JSON**：值内英文双引号转义；`undefined` 字段破坏 lossless JSON；新键三语程序化验证存在。
- **locale 代码**：zh-CN / en-US / ja-JP；zh 急加载、en/ja 动态 import。
- **数据值保留清单**：豆瓣标签 value、平台 parity label、品牌名「攒点工具 / 星驰汽车」、routeMeta title/description/keywords、日期/枚举/id/hex/数值/URL。
- **git**：精确 add、不 push、`touch` 后 add、commit 前 `git diff` 核对、避开占用文件。

### 13. Task Dependency Graph

```mermaid
graph TD
    T01[T01 基建 AH<br/>index.ts + 3新域 + playHistory] --> T02[T02 car3d AI+AJ]
    T01 --> T03[T03 holiday+quiz AK+AL]
    T01 --> T05[T05 壳层/数据字典 AN+AO]
    T04[T04 market AM<br/>域已存在,可并行] --> T05
    T02 --> QA[QA 全量门禁 task#3]
    T03 --> QA
    T05 --> QA
    T04 --> QA
    style T01 fill:#ffe6e6,stroke:#c00
    style T04 fill:#e6f7ff,stroke:#09c
```

> 共享文件热点：`T01` 是唯一写 `locales/index.ts` 的任务（红色）；`T04` 因不碰新域可与 T01 并行（蓝色）；`T05` 依赖 T01 的新域注册，但内部 AN/AO 与 T02/T03 的域文件互不重叠。

---

## 14. 给主理人的一句话结论

**实测 15 域（非 13/14）；playHistory 已解占用且三语键齐全，是零风险接线；建议新开 `car3d`/`quiz`/`holiday` 三域，由 AH 一次性注册后 `locales/index.ts` 冻结；2 名工程师按「A 数据线 / B 页面线」流水线并行、每个域 JSON 独占；8 批约 700–780 处净 Literal；7 项待拍板见 §10。**
