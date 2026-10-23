# Open It · 技术选型与架构

> 2026-10-23 选型收敛 · 相关：[产品需求](OpenIt产品需求文档.md) · [决策记录](OpenIt决策记录.md)

## 1. 总体架构

```
┌──────────────────────────────────────────────┐
│  壳：Tauri 2（Rust 核心）                      │
│  ┌──────────────────┐  ┌───────────────────┐ │
│  │ WebView 前端      │  │ Rust 后端          │ │
│  │ Vue 3 + TS + Vite│←─│ 会话/mmap/行协议    │ │
│  │ Pinia / reka-ui  │IPC│ 编码/搜索/历史/资产 │ │
│  │ motion-v / Shiki │──→│ (tauri-specta 同步)│ │
│  └──────────────────┘  └───────────────────┘ │
└──────────────────────────────────────────────┘
```

选型总原则：**壳交给 Tauri，性能重活全在 Rust，渲染弹药用 Web 生态，Rust 永远做引擎不做 UI**。

## 2. 前端（WebView 内）

| 层 | 选型 | 理由 |
|----|------|------|
| 框架 | Vue 3 + TS + Vite | 单人迭代速度优先 |
| 状态 | Pinia（3 个 store：`tabs` / `settings` / `history`） | 足够 |
| 路由 | **不用 vue-router** | 标签式 viewer 无页面概念，视图切换即状态 |
| 组件底座 | **reka-ui**（headless，原 radix-vue） | Dialog/Select/Tooltip/ContextMenu/Tabs 的行为+无障碍，样式全自定义 |
| 动效 | **motion-v** + CSS transition | FLIP（标签重排/MRU 增删）；90% 微动效纯 CSS token |
| 图标 | unplugin-icons + lucide | 按需摇树，线条风契合简约 |
| 字体 | UI：system-ui 栈（中文走系统）；代码：内置 JetBrains Mono（OFL）+ 可选系统字体 | CJK 字体不打包（体积杀手） |
| 样式 | CSS 变量设计 token（color/type/space/motion 四层）+ scoped SCSS | 不引 Tailwind；主题切换=切一组变量 |

**布局**：自绘标题栏（`decorations:false` + `data-tauri-drag-region`），标签页嵌入标题栏——浏览器式一体感。

## 3. 渲染器与第三方库地图（全部懒加载）

| viewer | 库 |
|--------|-----|
| 文本/代码 | **自研虚拟视图**（见虚拟文本视图设计）+ `vscode-textmate` + `vscode-oniguruma-wasm`（**Web Worker 内运行**）+ Shiki（主题/语法资产源） |
| Markdown | 可切换：markdown-it（默认）/ marked / unified+rehype；公共层 DOMPurify + Shiki 代码块 + 可选 mermaid/KaTeX |
| PDF | pdfjs-dist |
| 图片 | 原生渲染 + 自写 pointer 手势缩放平移（~100 行，不引库） |
| 音视频 | v1 原生 `<video>/<audio>`；v1.5 评估 vidstack |
| hex | 复用自研虚拟滚动骨架 |
| Office（v2） | docx-preview / Univer / pptx-preview |

懒加载约定：`viewers/*` 动态 import，首屏只加载首页+壳；textmate worker 首次打开文本时才起——冷启动 < 500ms 的结构保障。

## 4. Rust 后端

### 官方插件

| 插件 | 用途 |
|------|------|
| tauri-plugin-single-instance | 单实例，二次启动转发参数 |
| tauri-plugin-updater + process | 自动更新（v1，需签名密钥） |
| tauri-plugin-dialog | 打开文件对话框 |
| tauri-plugin-opener | 系统程序打开 / 在文件夹中显示 |
| tauri-plugin-window-state | 记住窗口位置尺寸 |
| tauri-plugin-log / clipboard-manager | 日志 / 剪贴板路径 |
| bundler `fileAssociations` | 文件关联（Tauri 2 原生） |
| Windows Jump List | 无官方插件，`windows` crate 自写 ICustomDestinationList（读 MRU 库） |

### 核心 crates

`tokio` · `memmap2` · `encoding_rs` + `chardetng` · `serde` · `rusqlite`（MRU/历史 + 资产登记，FTS5 全文索引）· `md-5` / `sha2` · `zip`（VSIX/压缩包预览）

### 类型同步

**tauri-specta**：Rust command 自动生成 TS 绑定——行协议、配置结构改动前后端编译期报错，杜绝协议漂移。

## 5. 工程骨架

```
open-it/
├─ src-tauri/src/
│  ├─ commands/        # invoke 薄层（参数校验 + 转发）
│  ├─ session/         # 文件会话：mmap/稀疏行索引/LRU 保活
│  ├─ encoding/        # 探测 + 增量解码
│  ├─ search/          # memchr 全文搜索（流式回传）
│  ├─ assets/          # VSIX 解包/主题语法登记（v2）
│  ├─ history/         # MRU SQLite + FTS
│  └─ platform/        # JumpList/关联等平台层
├─ src/
│  ├─ app/             # 自绘标题栏/标签条/设置
│  ├─ home/            # MRU 首页
│  ├─ design/          # tokens + 基础组件（reka-ui 封装）
│  └─ viewers/         # 每类型一个懒加载 renderer
│     └─ text/         # 虚拟视图 + tokenize worker
└─ packages/types/     # tauri-specta 生成物
```

## 6. 构建/发布

- GitHub Actions + tauri-action 多平台构建（Windows 优先出包）
- updater 签名密钥在建仓首日生成并入库凭据管理
- 测试：前端 vitest；Rust cargo test；1GB 大文件基准夹具脚本（性能回归）
