# C 端多语言扫尾——剩余任务

> 日期：2026-12-01
> 承接：`.docs/11-26/多语言剩余任务.md`（主线 P0~P5 已全完成，本文是其后 C 端零星漏翻的扫尾清单）
> 关联：`.docs/12-01/资源卡片多语言改动记录.md`（今日 ResourceCard/PosterCard/WorkCardItem/MediaPosterCard 批次）
> 状态：**已实施——批 1/批 2/批 3 全部完成并推送；三语扫尾收官，全量门禁全绿**

---

## 1. 盘点口径（已完成）

扫描命令（排除注释行与已接 `t()/bridgeT()/coreT()` 的行）：

```bash
cd frontApps/apps/admin
grep -rP "[\x{4e00}-\x{9fa5}]" src/views/share src/views/landing src/views/history src/views/blog src/components --include="*.tsx" \
  | grep -vP ":\s*(//|\*|/\*)" | grep -vP "\bt\(|bridgeT\(|coreT\("
# 结果 202 行 / 46 文件 → 逐条判定：约 130 处保留，约 65 处真待翻 / 25 文件
# 原始 raw-scan.txt 在工作区未找到；收官后重新扫描留存 .temp/c-end-i18n-sweep/final-scan.txt（135 行，随任务提交）
```

**判定规则**（沿用多语言文档铁律）：
- 保留：JSX/行注释、`routeMeta` 的 title/description/keywords（P1 约定 zh 兜底）、后端 parity 比较键（如 `tag.name === '网盘资源'`）、解析正则（如 `/第\s*(\d+)\s*集/`）、语言原生名（简体中文/日本語）、品牌名
- 翻译：UI 文案（toast/placeholder/aria/Empty 描述/按钮/徽章/弹窗 title）

---

## 2. 批 1 已完成（2026-12-01，详情页家族）

### 2.1 三语键（32 键 ×3 语已注入）

注入脚本 `.temp/c-end-i18n-sweep/add-batch1-keys.mjs`（幂等，键已存在即抛；CRLF + 2 空格缩进保持）。键位：

| 域 | 新增键 |
|---|---|
| `sharePublic.card.media` | yearUnknown / typeGame / typeTv / typeMovie / metaAria（matching/notMatched 复用既有） |
| `sharePublic.card.kind`（新域） | game / film / tv / anime / book / course / software 七类徽章 |
| `sharePublic.card.access` | copied / copyLink / clickCopy |
| `sharePublic.card.play`（新域） | restored / loadFail / missingFid / fetchingUrl |
| `sharePublic.card.list` | versionN / playAria / rawTree / rawTreeHide（posterAlt 复用 card.res） |
| `sharePublic.card.report` | reasonPlaceholder / contactPlaceholder |
| `sharePublic.detail` | copyFail / emptyNotFound / adminOnlyDeleted / adminOnlyOffline / sourceCrawl / sourceManual（**resumePlay 复用既有键**，首版误放 card.detail 已迁移去重） |

### 2.2 改造文件（9，eslint 0）

| 文件 | 要点 |
|---|---|
| `detail/components/MediaMetaCard` | 6 处接 t（年份未知/三类型/aria/空态两态） |
| `detail/components/KindBadge` | 模块级 KIND_LABEL 保留作兜底 → 渲染点 `computed + bridgeT(key, 兜底)` |
| `detail/components/ResourceAccessCard` | 复制按钮 2 处三元 → t |
| `detail/index.tsx` | 6 处：copyFail toast / 投诉侵权 title（复用 access.report）/ 继续播放（复用 detail.resumePlay）/ Empty 描述 / 软删下架横幅 / 自动人工收录 |
| `detail/components/ShareReportModal` | 2 placeholder → t |
| `components/RelatedResources` | aria-label 复用 card.related.title |
| `components/VideoPlayModal` | 新增 useI18n；restored toast + loadFail 插值 |
| `share/useQuarkPlay.tsx` | composable → bridgeT（铁律 4）：missingFid / fetchingUrl / 弹窗 title 复用 card.onlinePlay |
| `components/ContentList` | 5 处 bridgeT：versionN 插值 / playAria / title 复用 onlinePlay / posterAlt 复用 / 树视图切换 |

**门禁现状**：批 1 九文件 eslint exit 0；三语 JSON parse OK + CRLF 保持。译文质量门禁脚本在**仓库根 `.test/`**（不在 apps/admin/.test），从仓库根执行 `node .test/i18n-translation-quality.test.mjs` 即可；从 apps/admin 直接跑会 MODULE_NOT_FOUND。

---

## 3. 批 2 已完成（首页/榜单/搜索/作品页，commit `d762dc4f`）

行尾全 CRLF；改前先探 `grep "\r"`（铁律 2）与 i18n 现状（`grep "useI18n\|bridgeT"`）。

| 文件 | 待翻处（raw-scan 行号） | 备注 |
|---|---|---|
| `views/share/home/index.tsx` | 8：排序/筛选 label（全部标签/最新收录/浏览最多/最近更新/评分最高 5 项无 labelKey）、搜索 placeholder×2、Empty「暂无作品」 | **已有 labelKey 的行（全部平台/全部国家）保留**；新 label 建议并列 labelKey 挂 dict 或直接 t |
| `views/share/rank/index.tsx` | 8：tab label（热度榜/近一周上新）、`${year} 年`、`${rating} 分`、Empty 两态 | routeMeta title/desc/keywords 保留 |
| `views/share/search/index.tsx` | 5：placeholder、`${year} 年`、Empty 两态（含插值） | routeMeta 保留 |
| `views/share/work/index.tsx` | 3 处 UI：Modal title「保存资源到夸克网盘」、Empty「作品不存在或暂无可用版本」 | routeMeta/注释保留 |
| `work/components/QuarkSaveModal` | 6：根目录（复用 card.quark.rootDir）、已保存 N 项、保存失败、另有 N 项失败、Empty×2 | `fail.message` 后端原文保留 |
| `work/components/ResourceDetailCard` | 3：未知（复用 card.unknown）、已复制/复制提取码 | |
| `work/components/WorkHeaderCard` | 2：海报 alt（复用 card.res.posterAlt）、未知作品 | |
| `work/components/VersionGrid` | 0（全是注释，可从清单划掉） | |
| `share/index.tsx` / `landing/index.tsx` / `history/index.tsx` | 仅 routeMeta title + 注释/正则 → **基本全保留**，history 的 `/第N集/` 正则保留 | |

## 4. 批 3 已完成（blog 残留 + 全局组件，commit `593a61e5`）

| 文件 | 待翻处 | 备注 |
|---|---|---|
| `blog/detail/components/CommentSection` | 1：头像首字 fallback `"游"` | routeMeta/注释保留 |
| `blog/index` / `detail` / `edit` / `manage` | 仅 routeMeta title/desc/keywords + 注释 → **判定全保留** | |
| `components/themeToggle` | 3：切换成功 toast×2 态、title 属性×2 | |
| `components/themeColorPicker` | 2：「主题色」标题、「切换主题色」title | |
| `components/ToolPageShell` | 2：backLabel 默认值 `'工具箱'`（prop 默认值不随语言响应→参照 12-01 actionLabel 先例改空串+组件内回退）、aria「返回{label}」拼接 | |
| `components/landing/ToolMegaMenu` | 1：aria-label「工具箱导航」 | |
| `components/ShareResourceActions/TagEditModal` | 5：编辑标签/保存/取消/「网盘资源」为默认类型提示×2 | ⚠️ `tag.name === '网盘资源'` 比较键**保留**，仅翻展示文案；「网盘资源」在文案中作标签名可保留原文或插值 |
| `components/ShareResourceActions/index` | 1：`label: '豆瓣'`（来源名，判定：品牌名可保留，或并列 key；先看 desc 已走 tr 的上下文） | |
| `components/localeToggle` | 0：语言原生名 + 三语手工分支已完成态 → **保留** | |
| `components/MessageBell` / `car3d/**` / `landing/**` 注释 | 全是注释 → **保留** | |

## 5. 收尾门禁（全部批完，2026-12-01 实测全绿）

```bash
cd frontApps
# 1) 改动文件 eslint（逐批）
pnpm --filter @pkg/admin exec eslint <改动文件列表>
# 2) 三语 JSON 合法（54 文件）
# 3) 译文质量门禁：脚本在仓库根，不在 apps/admin/.test
#    从仓库根执行：
node .test/i18n-translation-quality.test.mjs
# 4) JSXText 禁令应持续为 0
pnpm --filter @pkg/admin exec eslint "src/views/**/*.tsx" "src/components/**/*.tsx" --ext .tsx
# 5) typecheck 零错误基线
pnpm --filter @pkg/admin adminFront:typecheck
```

- 浏览器活体：按 12-01 批次同款约束（公司环境不开前端），以静态门禁替代。
- **实测结果**：逐批 eslint exit 0；全量 JSXText 禁令 eslint exit 0；54 份三语 JSON 全部 parse OK；译文质量门禁 PASS（ja `shareAdmin.tagModal.save` 同形词首次被拦，改「保存する」后通过）；typecheck 0 错误。
- **新键程序化验证**：批 1 63 键、批 2 59 键（`dict.platform.` 为动态拼接误报）、批 3 29 键均三语存在；JSON 值内英文双引号已转义。

## 6. 收尾登记（已完成）

1. ✅ 本文状态行勾掉批 2/3；主线 `.docs/11-26/多语言剩余任务.md` §0 P0~P5 早已完成，扫尾批次不另改主线
2. ✅ 三个主题 commit 分别推送，均只 stage 本任务文件；`.temp/c-end-i18n-sweep/` 被 gitignore，脚本与台账用 `git add -f` 随任务提交；每次 push 前 `git fetch` 确认远端 0 落后
3. ✅ 提交链：`a85836a4`（批 1）→ `d762dc4f`（批 2）→ `593a61e5`（批 3）→ 本文状态更新
4. ✅ 台账：`.temp/c-end-i18n-sweep/final-scan.txt`（收官后 135 行保留项，主要为 routeMeta/注释/比较键/品牌名）

## 7. 执行铁律速引（详见多语言文档 §4）

锚点实测 / 行尾先探 / 三通道选型（setup→t、模块级与 composable→bridgeT、core→coreT）/ 字典 parity 并列 labelKey / 门禁四件套 / git touch 防 stat-cache。
