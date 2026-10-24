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
- ⏳ 下一站：v1 工程骨架（Tauri 2 + Vue 3 初始化、tauri-specta 类型管线、首个 viewer）——文档侧无阻塞
- ✅ **M0 骨架已落（2026-10-23）**：`open-it/` 脚手架（Tauri 2 + Vue 3 + TS + pnpm）+ 架构目录（app/home/design/viewers、commands/session/encoding/search/history/platform）+ 基石（tokens.scss 四层双套、theme.ts 三态通路、index.html FOUC 内联、migrations/001_mru.sql、自绘标题栏 decorations:false）+ 选型依赖（pinia/reka-ui/motion-v/sass）
- ✅ **工具链与首跑（2026-10-23）**：rustup（cargo/rustc 1.99.1，rsproxy 镜像——官方 CDN 国内 20KB/s 勿直连）+ MSVC Build Tools 2022（VCTools 14.44，winget 静默装）→ `cargo check` 一次通过（1m15s）→ `pnpm tauri dev` 首跑出窗
- ✅ **M0 收尾完成（2026-10-23）**：① tauri-specta 类型管线通（rc.26 + specta rc.26 + specta-typescript 0.0.13 三件套必须同线对齐；`settings_get/set`、`theme_mode_get` 三命令 → `packages/types/bindings.ts` debug 构建自动生成）；② 五插件接入（single-instance 首位注册 / window-state / dialog / process / updater）；③ settings 表落地（SQLite `settings` KV，migrations/002，Rust 建窗 + initialization_script 注入主题真源——index.html 内联降级为纯浏览器 dev 场景）；④ **ADR-007 首日军规执行**：updater 签名密钥已生成（私钥 `~/.tauri/open-it.key` 空密码**不入库**，公钥入 tauri.conf，端点待发布时配置）
- ⚠️ 实测坑：updater 插件强校验 `plugins.updater` 配置，缺 config 直接 panic（PluginInitialization）；vite 端口 1420 残留会卡死复跑（netstat 杀 PID）；tauri-specta 1.x 是 Tauri 1 专用勿装
- ✅ **M1 会话层 + 虚拟滚动交付（2026-10-23）**：`session/` 模块（mmap + 编码检测阶梯〔UTF-8 校验 → chardetng → 严格 GBK 校验〕+ 512 行 checkpoint 稀疏行索引 + LRU 5 会话 + 超长行 10K 截断）；前端 `VirtualText.vue` 虚拟滚动（视口 ±1 屏 + status 轮询渐进行数）；四命令入 bindings。**7 单测全绿 + release 基准：1GB open 0.5ms（验收线 200ms）、深处取行 0.2~0.6ms、全量索引 272ms 后台**；夹具生成器 `bench/gen-1g-log.ts`（1025MB/256,101 行/确定性种子，产物已 gitignore）
- ⚠️ M1 实测坑：Windows 对活跃 mmap 文件拒绝重写（error 1224，测试文件名须唯一）；specta rc.26 三件套版本互斥矩阵；chardetng 对「汉字夹字母」短样本会误判 1252（阶梯第 3 级严格 GBK 校验兜住）；残留 open-it.exe 锁 target 目录致复跑构建失败（先 taskkill 再跑）
- ✅ **M3 搜索与编码切换（2026-10-23）**：`session_search`（memmem 扫 mmap 单遍行号映射 + UTF-8 前导字节对齐校验 + 分页游标 200/页 + preview 截 200 字符）；`session_reopen`（强制编码重开，关旧会话）。**验收：1GB 全文搜索 245ms（线 2s，余量 8 倍，230,711 命中/462 页）**，基准 `cargo test --release bench_1g_search -- --ignored`。前端：Ctrl+F 搜索面板（回车执行/分页加载/点击跳转/active 高亮）+ 底栏编码切换按钮（UTF-8 ⇄ GBK，E-02 第二幕具象）。**10 单测全绿**
- ⚠️ M3 实测坑：**encoding_rs 的 GBK 实为 gb18030 超集**（0x80→€、配对极宽容——「一一」「一二三」强制 GBK 解码均 0 替换；「二\n」= E4 BA 8C 0A 才确定性触发替换符，产品侧即 GB18030 老文件天然覆盖）；测试断言 max 必须 > 预期命中数（撞分页 break 则 done 恒 false）
- ✅ **Hex 兜底视图（2026-10-23）**：`is_binary`（首 256KB NUL 占比 ≥1% 启发式，UTF-16 天然落入兜底）+ `session_hex_bytes`（64KB/页 clamp）+ `HexView.vue`（每行 16 字节虚拟滚动 + ASCII 侧栏 latin-1，字节协议复用 mmap）；二进制自动落 hex、文本会话底栏手动互切。**13 单测全绿**。hex 交互稿的导航/搜索/选区/复制留 v2（先兜「看得见」）
- ⏳ M3 剩余：UTF-16（M1.5）、横向虚拟化、标签壳 + MRU 首页（首页即工作台）
- ✅ **M2 Tokenize 接入（2026-10-23）**：`viewers/text/tokenize/`——vscode-textmate 9.3.2 + vscode-oniguruma 2.0.1 在 **Web Worker** 内运行（模块级单例 client）；语法/主题资产取自 @shikijs/langs、@shikijs/themes（注意：langs 导出是 `[grammar]` 数组、themes 是直接对象；exports 子路径形态 `@shikijs/langs/typescript`）；**ruleStack 每 500 行检查点 LRU 40**，跳行 = 最近检查点续跑 ≤499 行；主题 scope 匹配器为自写切片版（末段对齐 + 祖先链打分）；VirtualText 已接「文本先出、颜色后到」，扩展名→语言映射 9 种（其余纯文本）。**验收：跳第 10 万行着色 60 行 = 8.7ms（线 100ms，余量 11 倍）**，基准 `node bench/tokenize-bench.ts`
- ⚠️ M2 实测坑：vscode-oniguruma 导出名是 **loadWASM（大写）**且在 CJS default 命名空间；vscode-textmate 是 webpack UMD，node ESM 命名导入探测失败（bench 须 default 解构，Vite 无碍）；loadWASM 异步初始化必须 await 后才能 tokenize；**前端验证铁律（M1~hex 三轮假阳性教训，用户投诉后修复）：进程存活≠前端正常，须逐模块 curl transform 验 200**——App.vue `../../` 多一层、VirtualText `../tokenize` 少一层两个 import 层级错曾让窗口一直盖着 vite 报错遮罩
- ⏳ M2 剩余：嵌入式语法作用域（vue/html 内嵌 js/css）的主题匹配精度、语言配置（折叠）与注入语法（v3）、语法依赖解析与 Open VSX 装包（v2）
- ⏳ 下一步：v1 工程骨架（Tauri 2 + Vue 3 初始化、tauri-specta 类型管线、首个 viewer）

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
