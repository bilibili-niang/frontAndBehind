# TG 解析合并与平台注册表收敛方案

> 日期：2026-10-27
> 作者：lead（证据经三路审查 + 逐条回源自验）
> 状态：已批准（同日实施）
> 关联：[全栈优化整改需求文档.md](../10-26/全栈优化整改需求文档.md)（上期整改）、`backend/.test/crossPlatformBackend/unit/constants-enum-parity.test.ts`（奇偶校验先例）

## 1. 背景与证据

### 问题 1：TG 频道解析双实现已行为发散（含真实缺陷）

- 同配方两份：`TelegramChannelService/index.ts:36-55 parseChannelPage`（监听线）vs `PanCrawl/search/tgChannelPage.ts:27-45 parseChannelMessages`（搜索线）
- **搜索线已修「锚文本链接丢失」缺陷（tgChannelPage.ts:35-40 剥标签前抽 href 拼回），监听线未同步**：`<a href="网盘链接">夸克</a>` 形态消息在监听线剥标签后 URL 蒸发，`parseResource` 提不到链接 → 频道监听链路漏收此类资源
- 连带 5 组双份：`TgMessage` 接口、INVALID 日期/泛词集合（INVALID_NAME vs INVALID_TITLE 同值异名）、`名称[：:]` 正则、剥标签规则表
- 外部引用面（实测）：两函数均无外部 import（外部只用 `pullChannels`，被 cron job 与工作流节点消费）→ 合并零破坏面

### 问题 2：平台元数据六源分裂

| # | 位置 | 内容 | 性质 |
|---|------|------|------|
| 1 | 后端 `shareEnums.ts` SHARE_PLATFORM_LABELS | 全名 | 后端真源（独立运行时，不动） |
| 2 | `@pkg/config/src/share.ts:9` PLATFORM_LABELS | 全名（**已漂移**：`GDrive`/`115网盘`，后端为 `Google Drive`/`115 网盘`） | 前端文本真源 → 收敛点 |
| 3 | `@pkg/config/src/share.ts:25` PLATFORM_LABELS_CARD | 短名（有意设计：卡片空间受限） | 保留，改为派生 |
| 4 | admin `constants/share.ts:111` PLATFORM_TAG_LABEL | 全名+antd 色 | 改为派生（删硬编码） |
| 5 | `@pkg/ui resource-card index.tsx:6` PLATFORM_CLASSES + `index.scss:433-453` | CSS 类 → accent 色 | 保留，键对齐哨兵 |
| 6 | `WorkCardItem/platformIcons.ts:17` PLATFORM_ICONS | 资产 import | 保留，键对齐哨兵 |

漂移已实际发生（#2 vs #1 三键文本不一致：`GOOGLE`=`GDrive`、`PAN_115`=`115网盘`、`PAN_123`=`123盘`——前两处子代理指出，第三处由 parity 新断言实施时当场抓获并修正）。

## 2. 目标

1. TG：单一解析真源，监听线修复锚文本丢链接缺陷；双份常量/接口归一
2. 平台：前端文本真源收敛到 `@pkg/config PLATFORM_META`（label/short/tagColor），#2/#3/#4 全部派生，#5/#6 键对齐哨兵机器校验；**修正 GDrive/115网盘 文本漂移**
3. 新平台接入：前端从「6 处手动改」降到「META 一处 + 图标资产（可选）」，漏改由哨兵测试拦截

## 3. 方案

### 3.1 TG 解析合并（以 tgChannelPage.ts 为真源）

- `tgChannelPage.ts`（纯函数、已有单测、超集实现）扩为 TG 文本解析唯一真源：
  - 保留 `parseChannelMessages` / `messageToSearchResult`；`INVALID_TITLE_*` 更名导出 `INVALID_NAME_RE` / `INVALID_NAME_WORDS`
  - 新增导出 `extractResourceName(text)`（`名称[：:]` 正则唯一出处）
  - **迁入** 监听线 `parseResource` + `ParsedResource`（改用统一 INVALID/extractResourceName）——迁入纯模块使监听线解析也可无 DB 单测
- `TelegramChannelService/index.ts` 删除本地副本（TgMessage/parseChannelPage/parseResource/ParsedResource/INVALID 两集合），改 import；只保留 MIRROR/CURSOR 键、FETCH_TIMEOUT_MS、`pullChannels` 编排
- 行为变化（有意）：监听线获得 quot/&#39; 剥离 + href 回拼 → 锚文本链接可提取；`parseResource` 的平台前缀正则 `夸克[：:]?\s*URL` 中 `\s*` 吞换行，回拼出的 `夸克\nURL` 形态可命中（逐字核对过）
- 循环依赖核查：tgChannelProvider/MetaProvider 均不 import TelegramChannelService，无环

### 3.2 PLATFORM_META 收敛

- `@pkg/config/src/share.ts`：新增 `PLATFORM_META`（12 键：`{ label, short, tagColor }`）；`PLATFORM_LABELS`/`PLATFORM_LABELS_CARD` 改为 **从 META 派生**（导出保留，12 个消费方零改动）
- admin `constants/share.ts`：`PLATFORM_TAG_LABEL` 改派生（`{ label: m.label, color: m.tagColor }`），删 12 行硬编码
- parity test（constants-enum-parity.test.ts）改造：
  - 原键集测试改读 `PLATFORM_META`（原 PLATFORM_LABELS 字面量正则因派生失效）
  - **新增**：META.label 文本 ≡ 后端 SHARE_PLATFORM_LABELS 值（锁死 GDrive 类漂移）
  - **新增**：`platformIcons.ts` PLATFORM_ICONS 键 ⊆ 后端平台；`@pkg/ui` PLATFORM_CLASSES 键 ⊆ 后端平台
  - 原 admin PLATFORM_TAG_LABEL 哨兵改查 META 每键 tagColor 齐备
- 文案对齐决策：`label` 采用后端规范名（`Google Drive`/`115 网盘`），`short` 保留 C 端短名（`GDrive`/`115`）——管理端筛选文案将从 GDrive 变为 Google Drive（有意修正）

## 4. 边界与风险

| 场景 | 应对 |
|------|------|
| 监听线行为变化引入误收 | href 回拼只增补 URL 行，`parseResource` 仍需平台前缀正则命中；跑新增单测覆盖锚文本/常规/目录帖三形态 |
| 派生 map 破坏 12 个消费方 | PLATFORM_LABELS/CARD 导出形状不变（Record<string,string>），值仅文本对齐 |
| parity 正则对派生写法失效 | 同步改测试（本就是本次改造的一部分），跑 `tsx --test constants-enum-parity` 实测 |
| 卡片短名变化影响 C 端观感 | short 全部沿用现值零变化 |

## 5. 验收标准

- [ ] `TelegramChannelService/index.ts` 不再含任何解析函数/常量副本（grep parseChannelPage/INVALID_NAME 归零）
- [ ] 新增单测覆盖：锚文本消息两线（监听 parseResource / 搜索 messageToSearchResult）均能提取网盘链接
- [ ] parity test 全绿：META 键集 ≡ 后端平台、META.label 文本 ≡ 后端标签、ICONS/CLASSES 键 ⊆ 后端平台
- [ ] admin 平台筛选/标签显示文本对齐后端规范名；C 端卡片短名不变
- [ ] 按 §14 偏好：单测实跑，typecheck 未跑（B3 事故教训：部署前须补跑，已列入待办）
