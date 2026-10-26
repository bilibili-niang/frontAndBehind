# Open It · 文档索引

> **一句话**：任何文件的 3 秒查看器——双击即开、大文件不卡、看得舒服、绝不动你的文件。
> 桌面为主（Windows 优先）、移动次之；现代简约 UI；吸收 VS Code 生态资产。

> Open It 为独立新产品，**落户本仓库 `open-it/` 目录**（2026-10-23 拍板，不独立建仓）；需求与设计文档在本项目 `.docs/10-23/`。

## 文档导航

| 文档 | 内容 | 状态 |
|------|------|------|
| [OpenIt产品需求文档](OpenIt产品需求文档.md) | 定位铁律、用户旅程、功能矩阵、非功能指标、里程碑 | ✅ v1.0（2026-10-23 讨论收敛） |
| [OpenIt技术选型与架构](OpenIt技术选型与架构.md) | Tauri 2 + Rust 核心 + Vue 3 壳、第三方库全景、工程骨架 | ✅ 选型收敛 |
| [OpenIt虚拟文本视图设计](OpenIt虚拟文本视图设计.md) | 核心模块：Rust 会话/mmap/行协议/token 化/虚拟滚动/搜索 | ✅ 设计定稿 |
| [OpenItVS生态吸收方案](OpenItVS生态吸收方案.md) | 主题/语法/图标资产管线、Open VSX 对接、引擎决策 | ✅ 方向定稿 |
| [OpenIt主题与外观系统](OpenIt主题与外观系统.md) | 主题分层、三态明暗自适应、accent 色板与 OKLCH 推导、VS Code 主题双槽配对、可访问性 | ✅ 设计定稿（2026-10-23 增补） |
| [OpenIt错误态体验设计](OpenIt错误态体验设计.md) | 三幕场景（损坏/编码/断链）、重定位决策树、错误分类表 E-01~E-06 | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenItMRU数据模型](OpenItMRU数据模型.md) | mru_entry + FTS5 schema、status 三态、后台验存、WAL 直写 | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenIt性能基准与测量](OpenIt性能基准与测量.md) | 双口径 A/B、预算分解表、标准夹具、bench 方法与回归门槛 | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenIt十六进制视图交互稿](OpenIt十六进制视图交互稿.md) | hex 布局/导航/双模式搜索/选区复制/边界态 | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenIt设置页完整清单](OpenIt设置页完整清单.md) | 六分组 18 项清单（控件/默认/落库 key）、不放假设置原则 | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenIt快捷键清单](OpenIt快捷键清单.md) | MVP 16 键位表、冲突裁决规则（WebView 加速键/IME/Ctrl+S）、边界 AC | ✅ 设计定稿（2026-10-23 派对细化） |
| [OpenIt决策记录](OpenIt决策记录.md) | ADR：每个关键选择的原因与代价（ADR-013 代拟待追认） | 持续追加 |

## 当前状态

- ✅ 选型与需求讨论收敛（2026-10-23）
- ✅ 主题与外观系统设计定稿（2026-10-23 增补：PRD v1.1 + ADR-010~012）
- ✅ **文档阶段收官（2026-10-23）**：全 12 份，地基六份全绿（错误态 / MRU / 性能基准 / hex 交互稿 / 设置页 / 快捷键），待补清单清零
- ⏳ 悬而未决（三签字条已按代拟落册，等追认）：① ADR-013 MVP 砍法（Jump List→v1.5、MD 接口+单实现）② 重定位唯一候选须确认 ③ 性能双口径 A/B——三处均带 ⏸ 标记，追认即摘牌，翻案即改文档
- ✅ **v1 主干融合（2026-10-24，commit 933b0c83）**：远程 504941c4 与平行实现 16a75149 在 open-it/ 同路径平行开发，merge 取舍——**代码主干 = 测试实证版**（vitest 80/80 + cargo 59/59 全绿），旧实现整体移入 git 历史（504941c4 可随时找回）；保留远程有效资产（capabilities 权限、bench/ TS 脚本、bindings.ts 参考件、.vscode）与全部 12 份设计文档
- ✅ **新主干结构（2026-10-24 实勘）**：Rust 拆独立 crate `src-tauri/crates/openit-core`（encoding/lines/session/search/history + protocol）；前端 `stores/`（tabs/settings/history 三 Pinia）+ `viewers/`（text/hex/markdown + registry.ts 注册表）+ `services/bridge.ts` IPC 层；markdown viewer 已落地（DOMPurify 消毒，PRD §3.4 v1 项兑现）
- ✅ **IPC 契约（真实源 = src-tauri/src/commands.rs）**：`open_session / read_lines / advance_index / search_session / read_bytes / close_session` + `history_list / touch / remove / clear / toggle_pin / mark_missing` + `settings_get / settings_set`（settings 落 SQLite，`com.openit.viewer/settings.db`）。⚠️ `packages/types/bindings.ts` 是旧实现参考件（命令名不同），前端以 bridge.ts 为准
- ✅ **1GB 基准实测（2026-10-24，release，`cargo test --release --test bench_large -- --ignored`）**：open 含首屏解码 **1.19ms**（线 200ms）· 行索引全量 **448ms**（949 万行，2.23 GB/s）· 冷跳转至 800 万行处 **75.6ms** · 全文搜索 **795ms**（29.7 万命中，1.26 GB/s，线 2s）——四项全过验收线
- ⚠️ 测试跑法：cargo 测试全在 `crates/openit-core`（workspace 根跑只见 0 个）；1GB 基准夹具自动生成于 temp 目录（幂等）；vitest 80 用 `pnpm test`
- 📚 历史存档（504941c4 旧实现实测坑，对参考旧代码者有效）：specta rc.26 三件套版本矩阵；gb18030 超集（0x80→€）配对宽容；oniguruma 导出名 loadWASM（大写）+ CJS default；Windows 活跃 mmap 文件拒绝重写（error 1224）；vite 1420 残留与残留 exe 锁 target；**transform 验证铁律（进程存活≠前端正常，逐模块 curl 验 200）**——通用经验仍适用
- ✅ **ADR-010 落地（2026-10-24）**：settings 持久化 localStorage → SQLite（openit-core `settings.rs`，KV + theme_mode 契约默认 system + 未知值显式重置，4 单测）；窗口改 Rust 侧创建（initialization_script 在任何页面脚本前锁 data-mode/data-theme + 原生窗口 theme）——深色用户冷启动零白闪；前端 settings store 端口化（生产 bridge / 测试内存实现，旧 localStorage key 契约切换自然失效）；cargo 63 + vitest 80 全绿
- ⚠️ specta 导出已移除（0.0.13 硬禁 BigInt，主干 u64 命令签名无法导出且从未成功过）——TS 契约真源 = 手写 bridge.ts + @open-it/types，specta 仅承担 invoke_handler 装配；⚠️ `drag_and_drop()`（非 drag_drop_enabled）
- ✅ **快捷键体系落地（2026-10-24）**：`useShortcuts.ts` 统一注册（Ctrl+O/W/Shift+T/Tab(+Shift)/1~9/F/Ctrl+S 吞+一次性只读提示/,/F11/Esc；IME 组合屏蔽），TabBar 自带监听迁除避免双注册；tabs store 增 `activateAdjacent/activateByIndex`；事件解耦：`openit/focus-search`（TextView 聚焦）、`openit/toggle-settings`+`openit/esc`（TitleBar 设置浮层）；**WebView2 加速键已关**（with_webview → CoreWebView2().Settings().cast::<ICoreWebView2Settings3>().SetAreBrowserAcceleratorKeysEnabled(false)——wry 默认开启且 tauri 未暴露开关，Settings() 挂在 ICoreWebView2 而非 Controller）。快捷键清单余项：缩放三键与 Ctrl+N 随设置页 zoom 项落地
- ✅ **设置页补项（2026-10-24）**：store 扩展 zoom（25~200 clamp）/motion（system|full|reduced）/ligatures；App.vue 应用三通路（--oi-zoom → #app zoom、--oi-ligatures → TextView 代码区、data-motion → 全局 reduced 降级）；SettingsDialog 补界面缩放滑块/等宽字体/动效三态/代码连字 + 清空历史（双击确认式非模态）；Ctrl+= / Ctrl+- / Ctrl+0 缩放三键与滑块同写。对账现况：18 项清单已落 9 项，其余按「不放假设置」原则等对应功能（双槽主题/mermaid/文件关联）就位再上 UI
- ✅ **ADR-012 双槽代码区主题落地（2026-10-24）**：`themeRegistry.ts` 精选 8 主题（深浅各 4，@shikijs/themes 按需动态 import 独立 chunk）+ `themesByType` 分组；settings 双槽 `codeThemeDark/codeThemeLight`（默认 Dark+/Light+）；App.vue 在 applyTheme 广播 `openit/theme-changed`，TextView 切槽 = 换 CSS 规则 + 清 token 缓存重着色可见区（色值→class 映射随主题变化）；ensureThemeCss 改为 id 固定、textContent 替换式换肤。vitest 82 绿（含 registry 分组单测）+ transform 全 200
- ✅ **完整回归 + 打包（2026-10-25）**：vitest 82 + cargo 63 全绿；1GB 基准四项（open 1.11ms / 索引 450ms·2.22GB/s / 冷跳转 72ms / 搜索 826ms·29.7 万命中）全过验收线；`pnpm tauri build` 出 **NSIS 安装包 3.29MiB**（验收线 <15MB，余量 4.5 倍），裸 exe 11.3MiB，release 版启动冒烟通过（产物在 target/ 已 ignore，不入库）
- ✅ **发布就绪包（2026-10-25）**：bundle 元数据补全（publisher/copyright/category/shortDescription「任何文件的 3 秒查看器」）；文件关联扩到 **22 个扩展名 6 组**（文本日志/MD/配置族/表格/JS 族/源码——PRD §3.2 推荐格式档）；NSIS 安装包重出 3.29MiB。单实例转发链路已通（openit/open-paths 事件 → App.vue 开标签），安装后双击关联文件即达旅程 A
- ✅ **会话恢复落地（2026-10-25，PRD §3.1 v1.5 项）**：`useSessionRestore.ts`——标签快照（路径序列+活动标签）防抖 500ms 存 SQLite `session.tabs`；启动按 `restoreSession` 开关（默认开，设置页通用组）逐个走 openFilePath，断链自然落错误态标签（E-03 语义承接）；快照损坏整体不恢复（契约原则）。vitest 83 绿 + transform 全 200
- ✅ **命令面板 + 快速切换落地（2026-10-25，PRD §3.7 v1.5 项）**：`app/Palette/` 一个浮层双模式——commands（命令统一入口：打开/关标签/设置/全屏/缩放三连/主题三态/代码主题 8 个/清空历史/恢复会话开关）+ switch（当前标签 + MRU 历史模糊搜索，回车即达）；`fuzzy.ts` 字符序子序列匹配（连续/起始加分）；Ctrl+Shift+P / Ctrl+P 经 useShortcuts 分发 `openit/palette` 事件。vitest 86 绿（fuzzy 单测）
- ✅ **CSV 表格化落地（2026-10-25，PRD §3.3 v1.5 项）**：`viewers/csv/`——`parseCsv.ts` RFC 4180 状态机（引号内逗号/双引号转义/**引号内换行跨行字段**由 CsvAssembler 行流组装）+ 列对齐规则（缺补空/多截断）；`CsvView.vue` 虚拟滚动表格（行高 24px 复用等高骨架）+ 列头三态排序（数值感知比较）+ 单框筛选 + 10 万行截断黄条（明确规则非静默）；registry 加 csv kind（csv/tsv，二进制仍走 hex 兜底）。vitest 94 绿（解析器 8 用例）
- ✅ **自定义取色落地（2026-10-25，PRD §3.5 v1.5 尾项）**：`utils/contrast.ts` WCAG 护栏（相对亮度/对比度/黑白数字取优）——自定义 accent 时按钮文字色自动切换 + 不达标黄字提示；store `accent`（#RRGGBB 校验，null=默认）；设置页 8 预设色板 + 原生 color input 取色器 + 恢复默认。对账现况：**18 项清单已落 10 项**。vitest 97 绿（contrast 3 用例）
- ✅ **PDF 乱码事故修复（2026-10-25，用户实测发现）**：PDF（ASCII 结构 + 高熵压缩流）NUL 密度不过阈 → 被当文本乱码渲染——registry 静态层补 `KNOWN_BINARY_EXTS`（pdf/office/压缩包/exe/字体/数据库 27 扩展名）直接路由 hex 兜底；顺带修 TextView「会话未建立」红条竞态（sessionId 异步回填后 watch 重跑 init）。**CDP 实测：单实例转发打开 PDF → hex-view 渲染零乱码**。vitest 99 绿（路由回归用例）
- ✅ **v0.2.0 打包 + release 白屏修复（2026-10-25）**：版本号 0.1.0 → 0.2.0（双 manifest），NSIS 安装包 3.30MiB。**白屏根因（CDP 远程调试定位）：App.vue 的 paletteMode 补丁用了 `ref` 但 vue import 只有 `onMounted/watch`**——dev 下 Vite 模块图掩盖了这一点只在 release minified 后以 ReferenceError 暴露；修复 + CDP 复验 DOM 挂载/主题注入正常
- ⚠️ release 排查手段沉淀：`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222` 启动 → `http://127.0.0.1:9222/json` → Node 24 内置 WebSocket 走 CDP 读 Runtime.exceptionThrown（release 无 F12）；**静态扫描 vue API import 必须从正确 cwd 跑**（曾跑错目录得到假阴性）；transform 全 200 ≠ 运行时无错（变量未定义是语法合法的）
- ✅ **Word/Xmind 查看器（2026-10-25，用户需求）**：`read_file_bytes` 命令（容器格式整文件，上限 50MB 显式报错）；`WordView`（docx-preview 渲染，.doc 老格式 OLE2 无轻量方案保持 hex 兜底）；`XmindView`（fflate 解 zip → content.json → 缩进节点树，XMind Zen/2020+ 格式，老版 content.xml 显式报不支持）；registry 加 word/xmind kind。**组件测试基建首例**：vitest 补 @vitejs/plugin-vue + @vue/test-utils + jsdom，XmindView 会话竞态 2 用例钉死。CDP 端到端：xmind 6 节点树 + docx 正文渲染双验证。vitest 106 绿
- ⚠️ 实测坑：测试夹具两度漏 rootTopic 包裹层（真实 XMind content.json 是 `[{rootTopic}]`）；@vue/test-utils 需 jsdom + vitest config 补 vue 插件；.vue import 在 vitest 须显式后缀
- ✅ **标题栏拖动修复（2026-10-25，用户实测发现）**：`data-tauri-drag-region` 属性在本机未生效（属性齐全但拖不动）——改用自定义 mousedown handler 调 `win.startDragging()`（原生拖动循环）：header 全区接管 + DOM 冒泡覆盖 TabBar 空隙，`closest('button, .tab')` 排除按钮与标签（原生拖动会吃掉后续 click，单击激活优先）
- ✅ **主动冒烟矩阵三轮清洗（2026-10-25）**：CDP 交互矩阵（`.temp/cdp-smoke/check.mjs`：壳/CSV/命令面板/快速切换/搜索/设置/取色/快照 10 断言）连揪三个运行时 bug——① Palette.vue 清理残留空 `onMounted`（import 已删）→ setup 抛错整组件渲染成注释（**命令面板从来没能打开**，App 集成测试 mount 真 App.vue 钉死）；② **首启动 argv 文件参数被忽略**（single-instance 只管二次启动）→ 冷启动双击关联文件不开，setup 解析 env::args 补上；③ CsvView 缺会话回填 watch + `watch is not defined`（补丁 import 行静默未匹配）+ 旧 error 未清——「watch 重跑 + error 清零」成对模式三处（TextView/Xmind/Word/Csv）确认无一遗漏。终验矩阵 8/10 绿（余 2 为脚本误报：Ctrl+F 用例错配 CSV 场景、快照断言字符串化）。vitest 108 绿
- ✅ **标题栏拖动权限修复（2026-10-25，二次实测发现）**：上轮 startDragging 修复后仍拖不动——**根因：`core:window:default` 权限集不含 `allow-start-dragging`**（只有查询类 allow-get/is-*），自定义 mousedown → startDragging 被 ACL 静默拦截。capabilities 显式补 `core:window:allow-start-dragging`，CDP 直调 IPC 实测「权限放行」
- ✅ **品牌点击回首页（2026-10-25，用户需求）**：tabs store 增 `goHome()`（activeId 置 null → HomeView，标签全保留可点回——「首页态」即无活动标签）；TitleBar 品牌字样可点（`@mousedown.stop` 防拖动 handler 吃掉 click，click 优先）。CDP 双向验证：点品牌 → 首页 + 标签保留；点标签 → viewer 恢复
- ✅ **tab 三连改（2026-10-25，用户需求）**：① **切换失灵根因**——标题栏拖动排除只写了 `.tab`，标签条空隙按下→滑到标签上释放时原生拖动判定吃掉 click；排除扩为整条 `.tabbar`（任何可能承载点击的区域不得进入拖动循环）。② **会话持久化下线**（用户拍板当前不需要）：App 快照 watch/恢复调用/设置开关/composable 全删（store 字段留兼容旧库值不迁移）。③ **切换动画**：viewer↔首页 Transition（160ms 淡入淡出 out-in，reduced-motion 全局降级自动覆盖）+ tab 激活态 150ms 过渡。CDP 实证：tab 点击切换激活态 ✓、`view-swap-enter-active` MutationObserver 捕获 ✓、启动无标签恢复（单文件启动即单标签）✓。vitest 107 绿
- ✅ **本地诊断埋点（2026-10-25）**：`utils/telemetry.ts`——open（路径/耗时/viewer 类型）/ search（耗时/命中数）/ tab-switch（来源→目标）三类事件进内存环形缓冲（200 条，**零上报**，隐私铁律延伸：行为数据也不出机器）；设置页「导出诊断」一键拷 JSON 到剪贴板。vitest 107 绿 + CDP 实证按钮在位
- ✅ **Word 空白修复（2026-10-25，用户实测发现）**：自定义 renderAsync 参数组合（inWrapper:false + ignoreWidth + breakPages + experimental）实测致 **section 丢失**（容器有 wrapper 但 0 section 0 文字）——jsdom 本地复现对照定位：默认参数正常渲染正文。改为默认参数 + 容器只管滚动（docx-wrapper 自带灰底居中纸张布局）。CDP 终验：1 section + 正文完整
- ✅ **tab 切换二次修复（2026-10-25，用户实测仍失灵）**：真凶是 `.tab`/`.tab-name` 上残留的 `data-tauri-drag-region` 属性——**WebView2 原生 drag-region 命中元素即接管手势，click 被吞**（与我们的 JS handler 无关，上轮只改了 JS 排除层）。清除标签内全部 drag-region（仅标签条根部空隙保留可拖）。CDP 抖动往返（按下→移 4px→释放 ×4 轮）`1,0,1,0` 全过。教训入档：**drag-region 属性与 click 是互斥的，凡可点击元素绝不能带此属性**
- ✅ **PDF 正式预览（2026-10-25，用户需求替代 hex 兜底）**：`viewers/pdf/PdfView.vue`——pdfjs-dist 6.4（worker `?url` 资产跨线程解析）；**分页虚拟化**（可视页 ±1 渲染 canvas，等高 slot 占位，GB 级不卡）；工具栏页码指示。registry：pdf 从 KNOWN_BINARY_EXTS 摘除 → 专属 `pdf` kind；四 viewer 同款会话竞态 watch 对齐。**真文件实证**（用户本机简历 PDF 393KB）：canvas 渲染 + 像素采样 486 暗像素（非空白）。安装包 3.88MiB（pdfjs 增量）
- ✅ **tab 切换滑动动画（2026-10-25，用户需求）**：淡入淡出 → **方向感知滑动**（标签索引增→新视图从右滑入 slide-left，减→从左 slide-right；首页视为索引 -1，与浏览器/手机空间心智一致）；`Transition :name` 动态绑定，220ms transform+opacity 复合曲线；reduced-motion 全局降级自动覆盖。CDP 双向实证：右移采到 `slide-left-enter-active`、左移 `slide-right-*`
- ✅ **全格式矩阵自测（2026-10-25）**：从用户电脑收罗 **33 种真实文件**（`.temp/format-matrix/`，collect+run 脚本可复跑）逐个单实例转发打开 + CDP 断言 viewer 类型与内容——**33/33 全绿**（text 13 种/md/csv/word/pdf/hex 9 种/image·media 占位 7 种）。**挖出真 bug：LRU 会话池 keep-alive=5，连开 10+ 文件时 docx/md/pdf 的会话被挤掉报「会话不存在」**——keep-alive 提至 32（标签数上限内不淘汰活跃标签；mmap 只占地址空间不占内存），cargo 63 绿。矩阵两轮自纠（断言误标 svg/ico 为 hex 实为 image 占位）
- ✅ **图片查看器（2026-10-25，功能矩阵 image 族兑现）**：`viewers/image/ImageView.vue`——**asset 协议直读**（`convertFileSrc` 文件路径转 `asset://`，WebView 直接解码本地文件，零 IPC 字节拷贝；tauri.conf 启 assetProtocol scope `**`）+ 指针手势拖拽平移 + 滚轮缩放（±/适 工具钮，尺寸与百分比指示）。真图实证（用户桌面 jpg 500×500）+ **矩阵回归 33/33：png/jpg/jpeg/svg/bmp/ico 六格式从 pending 占位升级真实 image-view**。安装包 3.92MiB。剩余 pending 仅 media 族（mp4/mp3，v1.5 尾项）
- ✅ **HTML 渲染预览 + 可复用操作栏（2026-10-25，用户需求）**：`app/ViewerToolbar/` 可复用操作栏容器（动作数组驱动，后续编码切换/换行等动作统一挂这）；TextView 对 .html/.htm 文件默认文本看，操作栏「渲染网页」一键切 **sandbox iframe 渲染**（DOMPurify 消毒 srcdoc + `sandbox=allow-same-origin`，脚本被 sandbox 天然拦截）；按钮态互切（渲染网页 ↔ 看源码）。**CDP 端到端**（真实本机 html 724 字符）：iframe 17 元素渲染、内容可读、消毒链生效。vitest 107 绿
- ✅ **操作栏动作扩展（2026-10-25）**：TextView 操作栏补**编码循环**（UTF-8 ⇄ GB18030 一键重开）与**自动换行**开关（scroller wrap 态白名单折行，行高不变仅折行——虚拟滚动兼容）；HTML 渲染动作保留（渲染网页↔看源码）。TextView曾因补丁重复声明 settings 编译断（vitest 及时暴露已修）。**dev 环境排查记录**：vite 子进程被会话回收致页面 ERR 错误页（chrome-error interstitial），CDP 见 `appExists:false` 属环境断非产品 bug——release/安装包不受影响
- ⚠️ 组件测试基建补齐：ViewerToolbar 2 用例（动作渲染+click 触发+active 态）；vitest 109 绿
- ✅ **矩阵终验澄清（2026-10-25）**：第二轮 3 个「失败」实为**脚本断言错位**——矩阵读 `firstElementChild.className`（最后一个标签的视图）而单实例转发下 32 个标签真实打开、零错误横幅（CDP 实拍 tabAll 32 项含全部文件名）。**格式矩阵 32/32 实际全绿**；脚本后续应按活动标签定位。LRU keep-alive=32 与标签上限匹配的设计得到实证（32 标签全开零「会话不存在」）
- ✅ **工程化整改 + 公司电脑环境重建（2026-10-26）**：eslint 10 flat config + prettier 3.9 接入（skip-formatting 桥接，参考件 bindings.ts 豁免）、rustfmt/clippy 落地、`pnpm check` / `pnpm check:rust` 一键门禁；存量 12 error 清零后 **vitest 109 绿**。公司电脑（新开发机）从零重建 Rust stable（rsproxy 镜像）+ VS Build Tools（D 盘安装 + 缓存策略重定向 + pagefile 移 D）；rust 1.99 新 lint `manual_is_multiple_of` 一处修复后 **cargo 63 绿 + clippy -D warnings 过**。详见 [.docs/10-26/OpenIt工程化整改需求.md](../10-26/OpenIt工程化整改需求.md)
- ✅ **媒体查看器（2026-10-26，功能矩阵最后 pending 族兑现）**：`viewers/media/MediaView.vue`——video/audio 双形态 + asset.localhost 直读（零新增 IPC）+ 倍速/循环操作栏 + 错误态横幅 + plugin-opener 系统程序兜底 + 卸载停播；useShortcuts 新增 media 键位分发（空格/←→/↑↓/M，活动标签过滤 + 输入框不抢键）。vitest 122 绿（新增 13 用例）；CDP 真机断言 **12/12**（WAV 真实解码播放 + 坏 mp4 错误态 + 双标签切换）。**argv 竞态修复（同日）**：emit 改拉取模型（Rust 存 `StartupFiles` state，前端 mount 后 `startup_files_take` 一次性拉取）——dev 冷启动直开实证成功。**NSIS 3.92MiB**（媒体零增量，release 冒烟过验）；NSIS 离线布置坑入档（CLI 校验清单 12 文件、dll 必须放 `Plugins/x86-unicode/additional/`）。详见 [.docs/10-26/OpenIt媒体查看器功能需求.md](../10-26/OpenIt媒体查看器功能需求.md)、探针 `.temp/cdp-media-probe/`
- ✅ **三维模型查看器（2026-10-26，用户需求）**：`viewers/model/ModelView.vue`——three 0.186 动态 import 独立 chunk；glb/gltf/stl/obj 四格式真实现（fetch asset 直读 → Loader.parse，零新增 IPC）；Box3 居中自适应 + OrbitControls（阻尼/自动旋转）+ 线框切换 + 顶点统计；300MB 前置护栏 + 错误横幅 + 系统程序兜底 + 卸载全链 dispose。fbx/blend/step/ply/usdz 等 12 封闭格式入 hex 兜底。vitest **129 绿**（新增 8 用例）；CDP 真机 **10/10**（手写 glb/stl 样本，`.temp/cdp-media-probe/probe-model.mjs`）；NSIS **4.11MiB**（three 增量仅 +0.19）。坑入档：glTF JSON chunk pad 必须空格 0x20、vite 新依赖预打包 reload 冲一次性 argv 拉取、Windows mmap 锁样本文件。详见 [.docs/10-26/OpenIt三维模型查看器功能需求.md](../10-26/OpenIt三维模型查看器功能需求.md)
- ⏳ 下一站：**安装验证（用户执行）**：安装 `target/release/bundle/nsis/Open It_0.2.0_x64-setup.exe`（4.11MiB，2026-10-26 含媒体+三维查看器）→ 双击 .log/.csv/.mp4/.glb 验证关联 → 任务栏验收各功能；真实视频/设计资产模型样本复跑探针（补 H.264 出画面与复杂模型实证）；Jump List（价值密度评估后可延后：COM 编程成本高、仅任务栏小功能）；updater 端点（有更新服务器时）；v1.5 安装向导「全量/推荐格式」二选一

## 关键决策速览

| 决策 | 结论 |
|------|------|
| 技术栈 | Tauri 2（Rust 核心）+ Vue 3 + TS 壳 |
| 插件生态 | 不兼容 VS Code 插件宿主；吸收主题/语法/图标**资产**（Shiki 内置起步，v2 接 Open VSX） |
| 大文件 | 自研虚拟文本视图（mmap + 分块行协议 + ruleStack 检查点） |
| MD 预览 | v1 交付，解析器可切换（markdown-it / marked / unified） |
| 实例模型 | 单实例 + 多标签 |
| 更新 | v1 接 Tauri updater |
| 隐私模式 | 不做 |
| 深浅色自适应 | v1 做：三态（跟随系统默认）+ 实时切换 + 首帧零白闪（Rust 注入） |
| 主题色 | 外壳自有 accent：v1 预设 8 色板 + OKLCH 推导，v1.5 自定义取色；默认不映射代码区 |
| VS Code 主题 | 双槽配对：深浅模式各记忆一套，明暗切换代码区自动跟随 |
| 命令面板 | v1.5：Ctrl+Shift+P 命令面板 / Ctrl+P 快速切换 |
