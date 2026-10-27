# Open It · 决策记录（ADR）

> 2026-10-23 起记录。格式：背景 → 决策 → 代价/后果。新决策追加在末尾。

## ADR-001 壳用 Tauri 2 + Rust 核心，否决 Flutter / Electron

- **背景**：目标是桌面为主+移动次之的万能查看器，性能是硬指标，团队 web 技术栈。
- **决策**：Tauri 2（Rust 核心 + 系统 WebView）+ Vue 3 壳。
- **理由**：渲染弹药的成熟度全在 Web 生态（Monaco/Shiki/docx-preview/Univer/pdf.js），Flutter 在 Office 渲染上几乎空白；Electron 体积/内存大一个量级；Tauri 2 移动端可做次级覆盖。
- **代价**：需要 Rust 技能（局限在调库 + command 层，非全栈）；Linux WebKitGTK 渲染差异；Tauri 移动端生态年轻（可接受，移动是次级目标）。
- **保险**：Rust 核心是壳无关的——未来若移动升级主线，核心可 FFI 进 Flutter 壳，投入不贬值。

## ADR-002 大文件走自研虚拟文本视图，否决 CodeMirror 6 全包

- **背景**：需求包含 GB 级日志秒开 + VS Code 同源高亮。
- **决策**：mmap 会话 + 分块行协议 + 自研虚拟滚动 + vscode-textmate（ruleStack 检查点）。
- **理由**：CM6 需全文档进 JS 内存（1GB = 1GB JS 字符串）；Lezer 语法覆盖远少于 TextMate，生态吸收名存实亡；字节留 Rust 还白捡 GB 级全文搜索。
- **代价**：自研虚拟滚动 + 增量 token 化约多 2~3 周；选中/复制需模型层自实现。

## ADR-003 不兼容 VS Code 插件宿主，只吸收生态资产

- **背景**：「网页渲染能不能对接 VS Code 插件」的讨论。
- **决策**：放弃插件宿主兼容；吸收主题/TextMate 语法/语言配置/文件图标主题（纯数据资产）；语言智能走 LSP（v3，默认关闭）。市场对接只用 Open VSX。
- **理由**：插件宿主 = 嵌入整个工作台 + API 马拉松 + 市场协议禁止；而 viewer 用户真正要的 80% 是资产层。
- **后果**：产品边界钉死为 viewer，GitLens 类「改工作台」插件永远不支持。

## ADR-004 单实例 + 多标签

- **决策**：tauri-plugin-single-instance，二次启动转发路径到已有实例开新标签。
- **理由**：与 MRU 首页、标签语义一致；避免多实例抢文件会话内存。

## ADR-005 不做隐私模式

- **决策**：历史记录始终记录，提供清空/单条移除，不做「不留痕开关」。
- **日期**：2026-10-23 用户拍板。

## ADR-006 Markdown 预览进 v1，解析器可切换

- **决策**：v1 交付 MD 预览；抽象 `MarkdownRenderer` 接口，内置 markdown-it（默认）/ marked / unified+rehype 三选一；公共层强制 DOMPurify + Shiki 代码块；mermaid/KaTeX 可选开关。
- **理由**：用户要求支持自选第三方解析包；三者都是成熟 npm 库，切换成本低。

## ADR-007 自动更新 v1 接入

- **决策**：tauri-plugin-updater 进 MVP；建仓首日生成签名密钥。
- **理由**：工具类产品发布节奏快，更新通道晚接容易断。

## ADR-008 VS Code 主题只作用于代码区

- **决策**：应用外壳用自有设计 token；主题切换不改外壳。
- **理由**：防任意第三方主题冲掉「现代简约」产品人格；后期可做主色映射的融合玩法。

## ADR-009 产品人格：只读 viewer

- **决策**：任何功能不得修改原文件；不做编辑/文件管理/转换工厂/云协作。
- **理由**：反需求即护城河——每次新需求用「是否让查看更快/更舒服」裁决。

## ADR-010 深浅色三态自适应，首帧由 Rust 侧定主题

- **背景**：PRD v1.0 只有一句「明暗主题：跟随系统 + 手动」，实时性、启动白闪、与代码区主题的关系均未定义。
- **决策**：三态开关（跟随系统〔默认〕/ 浅色 / 深色）；跟随系统实时切换 < 50ms 无重启；首帧主题由 Rust 启动读 SQLite settings 后注入（窗口 backgroundColor + initialization script），深色用户零白闪。
- **代价**：settings 必须落 SQLite 而非前端 localStorage（首帧前 WebView 读不到），Rust 侧多一个同步读路径。
- **理由**：跟随系统是桌面工具的现代底线；白闪一帧就毁掉「秒开舒服」的第一印象。

## ADR-011 外壳主题色走自有 accent 体系：预设色板 + OKLCH 推导，默认不映射代码区

- **决策**：v1 提供 8 色预设色板；只存一个基色，hover/active/淡底全在 OKLCH 空间自动推导（淡底用 color-mix 透明度）；对比度 WCAG AA 护栏（不达标自动微调 lightness 并提示）。v1.5 开放自定义取色，同一推导管线。accent 默认**不**映射进代码区。
- **理由**：单基色推导 = 色板扩展零设计成本；不映射代码区是 ADR-008 的延伸——第三方 VS Code 主题的配色完整性优先，融合实验留后期。
- **代价**：OKLCH/color-mix 依赖 WebView2（Chromium）无虞，Linux WebKitGTK 需实测，降级方案为构建期预计算 sRGB 阶。

## ADR-012 VS Code 主题双槽配对：深浅模式各记忆一套

- **背景**：VS Code 主题是单模式的（type: dark/light），产品级明暗自适应要求切换时代码区不能留在错误模式。
- **决策**：设置结构 `{ light: ThemeId, dark: ThemeId }`；主题按 type 字段分组（缺失按 light 处理，明确规则非静默兜底）；明暗切换时代码区自动加载对应槽主题，两槽各自记忆最近使用。v2 Open VSX 装来的主题自动进同一双槽体系。
- **理由**：「浅色 One Light + 深色 One Dark Pro」是主流诉求，双槽零配置达成；复用生态方案的主题注册表，无新增基础设施。

## ADR-013 MVP 范围收敛（⏸ 代拟待追认）

- **背景**：PRD MVP 行积了十二项交付，派对上 John/Amelia 判定超载，张嘉凯未签字亦未否决（四次「继续」按代拟授权处理）。
- **决策（代拟）**：Jump List 从 MVP 挪 v1.5（`windows` crate 自写 ICustomDestinationList 是独立平台层约 2 周）；MD 预览改「`MarkdownRenderer` 接口 + markdown-it 单实现 + unified+rehype 类型桩」（类型层验证保接口形状不跑偏，UI 选择器 v1.5 随第二实现上线）；updater 维持 MVP（ADR-007 不动）。
- **代价**：v1 用户体验少一个任务栏入口、MD 解析器暂不可选——两者都不触及三条铁律。
- **追认后**：去掉本条 ⏸ 标记；PRD §6 里程碑与 §3.4 同步改写。

## ADR-014 组件语法统一 TSX，样式一律外置 scss（根类收口）

- **背景**：v1 组件用 .vue SFC（模板 DSL），且样式存放两模式并存（10 个组件内联 style 块 / 10 个外置 scss），语法选型从未立 ADR——隐式跟随脚手架默认。2026-10-27 用户裁定统一为 TSX（对齐 admin 仓库规范）。
- **决策**：全部组件迁移 `.tsx`（`defineComponent` + setup 渲染函数），移除 .vue 文件；样式一律同目录独立 `.scss` 文件，组件内 side-effect import；因 TSX 无 scoped，全局类名用**组件前缀**（`xmind-`/`pdf-`/`img-`…）或**根类嵌套收口**（`.csv-view { .toolbar {} }`），DOM 类名尽量保持不变（CDP 探针与测试选择器兼容）；`v-show` 指令不用（jsx 插件支持不可靠），改显式 style display 绑定。
- **理由**：仓库级语法单一（admin TSX / open-it TSX）；模板表达式能力（复杂列表渲染用 JS）；样式外置消灭双模式漂移。迁移窗口期成本最低（前端约 6600 行、20 组件）。
- **代价**：失去 SFC 模板编译优化（patch flags）与 scoped 隔离——前者对本应用无感（性能关键路径在 Rust core + 纯函数），后者以前缀/嵌套约定替代；`@vitejs/plugin-vue-jsx` 新增依赖。
- **验证**：147 单测 + hover/session CDP 探针真机回归全绿后切换。
