# admin 多语言支持需求(zh-CN / en-US / ja-JP)

> 2026-11-25 立项。范围:admin 应用 B 端(后台管理页)+ C 端(share/tools/weather 等公开页)全量多语言,含 SEO 级 URL 多语言。

## 1. 目标

- 界面文案支持 **简体中文(zh-CN,默认)/ English(en-US)/ 日本語(ja-JP)** 三语
- B 端与 C 端全部页面可切换语言;C 端三种语言均可被搜索引擎收录(P5)

## 2. 已拍板决策

| # | 决策 |
|---|------|
| D1 | locale 代码:zh-CN / en-US / ja-JP;默认 zh-CN(现有 SEO 资产全中文) |
| D2 | 框架 vue-i18n@9 组合式;zh-CN 消息打进主包(SSG/首屏零闪烁),en/ja 动态 import |
| D3 | 后端返回 msg(中文错误提示)**原样展示**,不做错误码映射(后续可另立需求) |
| D4 | P5 SEO 级 URL 多语言**本次一并做**:/en/ /ja/ 路由前缀 + hreflang + sitemap 多语 alternates |
| D5 | @pkg/core 新增 vue-i18n 依赖,与应用共享同一 i18n 实例(core 为 workspace 内部包) |
| D6 | antd 组件文案走 ConfigProvider locale(antd 官方三语包);dayjs.locale 同步切换 |

## 3. 现状要点(探索结论 2026-11-25)

- 全应用无 i18n 基础;中文硬编码:admin/src 8545 行 + @pkg/core 2260 行
- 接线点:BaseApp ConfigProvider(现仅 prefixCls/theme/renderEmpty)
- routeMeta.title 驱动 菜单树/document.title/SEO meta 三处;useSeoMeta 已支持 og:locale 参数
- SSG 预渲染中文 HTML;语言持久化可复用 theme-toggle 范式(localStorage + html attr)

## 4. 架构设计

### 4.1 i18n 实例

- 应用侧 `:src/locales/`:index.ts 创建 i18n(legacy:false),消息按域拆分 `<locale>/{common,menu,shareAdmin,sharePublic,tools,weather,market,blog,workflow,quiz,setting,api,core}.json`
- zh-CN eager 打包;en-US/ja-JA 动态 import(setup 时按需拉取,切换时已缓存)
- @pkg/core 消息放 core 命名空间;core 内组件 useI18n 取值

### 4.2 语言状态

- composable `useLocale`:读 localStorage('locale') → navigator.languages → zh-CN
- 切换动作:setLocale(locale) = 动态载消息 → i18n.global.locale → dayjs.locale → html[lang] → ConfigProvider locale(经响应式)→ localStorage
- 持久化与 theme-toggle 同范式

### 4.3 组件联动

- BaseApp ConfigProvider 增 :locale(antd LocaleImport:zhCN/enUS/jaJP 映射)
- 切换器:MainLayout 顶栏 + LandingHeader,样式复用 themeToggle 下拉范式

### 4.4 路由/菜单/SEO

- routeMeta 增 `titleKey`(保留 title 兼容);auto.ts 菜单树与 document.title 渲染时 t(titleKey)
- P5:vue-router 路由前缀策略 `:langPrefix(/en/|/ja/)?` 或双份 children 注册;默认无前缀=zh-CN(保护现有中文 SEO 资产与外链)
- hreflang:zh-CN(无前缀 canonical)+ en-US(/en/)+ ja-JP(/ja/)三向 alternates;useSeoMeta 输出 link[rel=alternate]
- sitemap:后端按 locale 出三份(或一份含 xhtml:link alternates);robots 不变
- SSG:多 locale 构建产物(每 locale 每页面一份静态 HTML)

### 4.5 后端配合(P5)

- sitemap/seo 协议接口按 query/domain/locale 出 alternates;**接口响应 msg 仍中文原样展示(D3)**

## 5. 实施阶段

| 阶段 | 内容 | 完成标准 |
|------|------|---------|
| P0 基建 | i18n 实例/useLocale/BaseApp+dayjs 联动/切换器/持久化 | 三语可切换,antd 组件与日期随语言;html lang 正确 |
| P1 框架层 | 菜单/routeMeta、MainLayout、useSearchTable/useConfirmAction/commonDelete、core 内 3 页面 | 框架 chrome 三语无遗漏 |
| P2 B端 | admin/* 全部视图 | ESLint CJK 字面量禁令覆盖 views/admin/** |
| P3 C端 | share 公开页(含 SEO meta)、weather/market/blog/quiz/holiday/landing | 同上 |
| P4 工具箱 | 109 工具页 + tools.ts 注册表 | 全部工具页三语 |
| P5 SEO | /en/ /ja/ 路由前缀 + hreflang + sitemap alternates + SSG 多语 | 三语页面均可收录,Google Search Console 验证 alternates |

## 6. 工程约束

- 每完成一个目录即上 ESLint no-restricted-syntax 禁 CJK 字面量(防回潮)
- 行内样式禁令、完整类名、CSS 变量等既有规范照常生效
- 测试新增 .test/frontApps/unit/(i18n 实例/持久化/切换联动)
- 提交按阶段拆 commit(refactor(i18n)/ feat(i18n))

## 7. 风险

- 文案提取量 ~10800 行:按阶段+脚本辅助+人工校对;P4 工具页最大,允许最后做
- 后端 msg 原样展示会在 en/ja 界面夹杂中文提示(D3 已接受)
- SSG 多语构建产物体积 ×3:P5 评估后如过大,改 SSG 只出 zh + en/ja 运行时渲染
- antd fork 内部文档站(site/)不属运行时,不动

## 8. 协作分工(智能体)

- lead:P0 基建 + 架构守门 + 各阶段合并审查
- 阶段任务拆入共享任务板,P2/P3/P4 可并行分包给子智能体(互不重叠的目录写权限)
