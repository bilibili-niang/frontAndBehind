# tools/utils 剩余 12 文件 i18n 改造清单（已全部完成）

> 审查时间：2026-12-02　范围：`frontApps/apps/admin/src/views/tools/utils/`
> 背景：commit `a002f6d9` 已完成 13 个内核文件的 error 文案 i18n（103 个 key，三语齐全）。
> 本清单对剩余 12 个文件做全量扫描，逐条判断中文是否「用户可见」需要改造。

## ✅ 改造完成状态（2026-12-02）

清单列出的 4 个待改造文件已全部完成，分三批独立提交推送：

| 批次 | 提交 | 内容 | 新增 key |
|---|---|---|---|
| 第一批 | `9a5b5119` | chineseText 3 error + lookupTables 全文案（58 IBAN 国名 + 16 电话国名 + error/issue/note）+ emojiDict 6 分组名 | 102 |
| 第二批 | `e71b3760` | unitConvert 43 单位 + 7 温标 + 8 组名/baseLabel | 58 |
| 第三批 | `a81945a6` | emojiDict 136 词条拆出 192 个唯一关键词 | 192 |

**最终验证**：三语各 455 个 key（`tools.ui.utils.*` 全量），代码引用 455/455 零缺失；每批均通过运行时插值抽查、`vue-tsc`、ESLint、JSON 格式校验。

**关键技术约束**：`bridgeT` 在未注册 translator 时返回 fallback 且不回填（`@pkg/utils/src/i18nBridge.ts:34-35`），模块级常量**不能**在定义处调用。改造方案：常量存 i18n key，消费方组件用 `t()` 渲染/搜索——`emoji-picker`（分组 + 关键词）、`UnitConverterPane`、`temperature-converter` 三个组件已配合改造。

## 一、结论速览（原始审查）

| 分类 | 文件数 | 处理结果 |
|---|---|---|
| 无需改造（仅注释中文 / 纯算法中文产物） | 8 | 保持现状，未改动 |
| 需要改造（用户可见文案，未走 bridgeT） | 4 | ✅ 已全部改造并推送 |

**已改造的 4 个文件**：`chineseText.ts`（3 条 error）、`emojiDict.ts`（6 组名 + 192 关键词）、`lookupTables.ts`（58+16 国名 + error/issue/note）、`unitConvert.ts`（43 单位 + 7 温标 + 8 组名）。

---

## 二、无需改造的 8 个文件（附理由）

| 文件 | 中文出现位置 | 判定 |
|---|---|---|
| `asciiFont.ts` | 仅文件头注释（点阵字模说明） | 纯 ASCII 点阵数据，无文案 |
| `benchmarkStats.ts` | 仅 JSDoc 注释 | 无用户可见字符串 |
| `binary.ts` | 仅 JSDoc 注释 | 无用户可见字符串 |
| `download.ts` | 仅文件头/JSDoc 注释 | 无用户可见字符串 |
| `formatConvert.ts` | 仅注释 | 适配器 key 是 slug，非文案 |
| `markdownTable.ts` | 仅注释 | 纯字符串切分 |
| `markdownRender.ts` | 仅注释（40 行） | 渲染 HTML 片段，输出内容来自用户输入 |
| `svgPlaceholder.ts` | 仅注释 | 占位图文本由调用方传入 |

---

## 三、需要改造的 4 个文件（逐条清单）

### 3.1 `chineseText.ts` — 3 条错误文案

| 行号 | 原文 | 建议 key | 备注 |
|---|---|---|---|
| 18 | `不是合法金额` | `tools.ui.utils.chinese.badAmount` | throw new Error，页面 toast 可见 |
| 19 | `金额需为非负数` | `tools.ui.utils.chinese.negativeAmount` | 同上 |
| 20 | `金额超出范围（万亿级以内）` | `tools.ui.utils.chinese.amountOverflow` | 同上 |

**明确不要改**：
- `DIGITS_UPPER`（零壹贰…）、`INTEGER_UNITS`（拾佰仟）、`GROUP_UNITS`（万亿）、`:60` 的 `元/角/分/整`、`:74` 的 `零元整` —— 这些是**金额中文大写算法的产物**，`amountToChineseWords()` 的业务目的就是输出中文大写金额，翻译成英文/日文会破坏功能。
- `toMartian()`（火星文映射表，:80-94）、`simplifiedToTraditional()` / `traditionalToSimplified()`（简繁映射表，:110-203）—— 同样是**算法本体**，不可 i18n。

### 3.2 `emojiDict.ts` — 5 个分组名 + 约 110 条搜索关键词

**用户可见路径已确认**：`views/tools/emoji-picker/index.tsx:28-36,98-99` 把 `group.group` 直接渲染成 Tab 名和分组标题；`keywords` 用于搜索过滤（`:36`）。

| 位置 | 内容 | 建议 key 方案 | 优先级 |
|---|---|---|---|
| `:17,52,77,108,133,160` | `group: '表情' / '手势与人物' / '动物与自然' / '食物' / '活动与物品' / '符号'`（实为 6 组） | `tools.ui.utils.emoji.group.face` 等 6 个 key | 🔴 高（UI 直接可见） |
| `:19-179` | 每条 emoji 的 `keywords`（如 `开心 大笑`、`狗 汪`） | `tools.ui.utils.emoji.kw.<name>` 约 110 个 key | 🟡 中（仅搜索命中，且 `name` 已是英文兜底） |

**注意**：`name` 字段（如 `'grinning'`、`'dog'`）已是英文，`emoji-picker` 展示的是 emoji 字符本身 + group 名，`name` 只用于搜索。**关键词改造收益低、成本高**（110 条 × 3 语），建议优先只做 6 个 group 名；关键词可作为可选批次。

### 3.3 `lookupTables.ts` — 错误文案 + 国家名（用户可见）

**用户可见路径已确认**：
- `views/tools/iban-validator-and-parser/index.tsx:47` 渲染 `result.countryName`（如 `安道尔`）
- `:70-74` 把 `result.issues` 逐条渲染成 `<li>`（如 `未收录的国家代码 XX`）
- `phone-parser-and-formatter/index.tsx` / `mac-address-lookup/index.tsx` 同样消费 issues

| 行号 | 原文 | 建议 key |
|---|---|---|
| :63 | `开头需为两位国家代码` | `tools.ui.utils.iban.badCountryCode` |
| :64 | `未收录的国家代码 ${countryCode}` | `tools.ui.utils.iban.unknownCountry` `{code}` |
| :65 | `${spec.hint} IBAN 应为 ${spec.length} 位（当前 ${compact.length} 位）` | `tools.ui.utils.iban.lengthMismatch` `{name}/{len}/{actual}` |
| :66 | `mod-97 校验未通过（校验位或账号有误）` | `tools.ui.utils.iban.mod97Fail` |
| :73 | `countryName: spec?.hint ?? '未知'` | `tools.ui.utils.common.unknown`（可与 ua 复用） |
| :7-26 | IBAN 国家名 hint：`安道尔`、`阿联酋`、`澳大利亚不用 IBAN` 等约 40 条 | `tools.ui.utils.iban.country.<CODE>` 约 40 key（或改存英文国名 + `t()` 映射） |
| :134 | `未识别的国家区号` | `tools.ui.utils.phone.unknownCode` |
| :153 | `${countryName}号码应为 ${spec.length} 位（当前 ${nationalNumber.length} 位）` | `tools.ui.utils.phone.lengthMismatch` |
| :96-111 | 电话国家名：`中国`、`中国香港`、`美国/加拿大` 等约 16 条 | `tools.ui.utils.phone.country.<code>` |
| :117-120 | 号段：`中国移动（参考）`、`中国联通（参考）`、`中国电信（参考）`、`未知号段` | `tools.ui.utils.phone.carrier.mobile` 等 4 key |
| :240 | `MAC 需至少含前 3 段（如 8C:BE:BE 或 8C-BE-BE）` | `tools.ui.utils.mac.tooShort` |
| :243 | `MAC 含非法十六进制段` | `tools.ui.utils.mac.badHexSegment` |
| :251-252 | `本表为常见厂商前缀精选…` / `未命中精选表…` | `tools.ui.utils.mac.tableNote` / `mac.notFound` |
| :198-203 | 厂商名 `Quanta Computer（代工）`、`Foxconn / Hon Hai（代工）`（仅少量带中文后缀） | 建议改为纯英文厂商名，去掉「（代工）」 |

### 3.4 `unitConvert.ts` — 约 70 条单位显示名（用户可见，量最大）

**用户可见路径已确认**：`components/UnitConverterPane/index.tsx:23` 把 `u.name` 作为 Select options 的 label，`:115,120` 渲染到结果行；`temperature-converter/index.tsx:44` 同理渲染 `TEMPERATURE_SCALES`。

| 位置 | 内容 | 建议 key 方案 |
|---|---|---|
| :24-25,47-48,64-65,80-81 | 分组标题 `长度 / 质量 / 面积 / 能量` + `baseLabel: 米 / 千克 / 平方米 / 焦耳` | `tools.ui.utils.unit.group.<key>` / `unit.base.<key>`（8 key） |
| :27-42 等 | 单位 name：`纳米 (nm)`、`米 (m)`、`英寸 (in)`、`市里` 等 | `tools.ui.utils.unit.<groupKey>.<unitKey>`（约 60 key） |
| :115-121 | 温度刻度 name：`摄氏度 (°C)`、`华氏度 (°F)`、`开尔文 (K)` 等 7 条 | `tools.ui.utils.temp.<key>`（7 key） |

**建议**：单位符号（`nm`/`kg`/`°C`）本身就是国际通用符号，**译文只翻中文部分**（如 zh `纳米 (nm)` / en `Nanometer (nm)` / ja `ナノメートル (nm)`），保留 `(nm)` 后缀。注意「市里/市丈/市尺/市寸/市斤/市两/市钱/市亩」是中国传统单位，英文可用拼音 + 说明。

---

## 四、实际执行的改造顺序（全部已完成）

1. **第一批** `9a5b5119`：chineseText 3 error + lookupTables error/issue + emojiDict 6 group 名。实际比原计划多做——lookupTables 的 IBAN/电话国家名常量（58+16 条）也一并改造，因其只在函数内消费、无需改组件。
2. **第二批** `e71b3760`：unitConvert 43 单位 + 7 温标 + 8 组名/baseLabel，用脚本批量产出 key；UnitConverterPane 与 temperature-converter 配合改造。
3. **第三批** `a81945a6`：原标注「可选」的 emoji 关键词也完成——136 词条按空格拆出 192 个唯一词，emoji-picker 用 `t()` 翻译后匹配，使英文/日文用户可用母语搜索。lookupTables 国家名已在第一批完成。

## 五、不要做的改造（重要）

- `chineseText.ts` 的全部**算法用中文数据**（大写数字、火星文映射、简繁映射）——这是功能本身的输出，不是 UI 文案。
- `uaParser.ts:29-32` 的 `小米浏览器 / 华为浏览器 / QQ 浏览器 / UC 浏览器` —— 上一批已确认是品牌名，代码注释 `:13` 明确「保留原文」。
- 所有 8 个「无需改造」文件里的注释中文 —— 注释不面向用户。
