# Open It · VS Code 生态吸收方案

> 2026-10-23 方向定稿 · 前提决策（ADR-003）：**不兼容 VS Code 插件宿主，只吸收生态资产**

## 1. 背景：为什么不是「支持 VS Code 插件」

VS Code 插件跑在独立 Node.js 进程（extension host），调用数百个深度绑定工作台的 `vscode.*` API。Tauri WebView 没有这个宿主；Monaco ≠ VS Code（只是编辑器控件，无插件体系）。

完整兼容 = 嵌入 Code-OSS/Theia 工作台 → 产品变成 VS Code 本尊 + 每月跟 API 变更马拉松 + 插件市场协议禁止第三方接入（只能 Open VSX）。**对 viewer 产品是错误交易。**

## 2. 要吸收的资产清单

| 资产 | 格式 | 价值 | 难度 |
|------|------|------|------|
| **主题** | theme JSON（TokenColor + semantic token） | 代码区换肤，用户带着 VS Code 审美进来 | 低 |
| **TextMate 语法** | `.tmLanguage`（JSON/PLIST） | 全语言高亮核心 | 中 |
| **语言配置** | `language-configuration.json` | 注释符/括号/折叠（折叠日志很有用） | 低 |
| **文件图标主题** | 字体 + 映射 JSON | 首页 MRU/文件树图标（Material Icon Theme 级资产） | 低-中 |
| 代码片段 | `.code-snippets` | viewer 只读用不上，做编辑器才有意义——**不吸收** | — |

## 3. 关键洞察：Shiki 内置包就是 VS Code 语法包

**Shiki 打包了 200+ 语言 TextMate 语法 + 40+ 主题（来源即 VS Code 生态）**——

> **v1 零成本开箱即得「VS Code 级高亮 + 一堆 VS Code 主题」。**

Open VSX 市场对接是 v2，只服务：长尾语言（Shiki 未收录）+ 内置包之外的主题。顺序保证产品先跑起来，不被市场对接拖住。

## 4. 资产管线（v2）

```
Open VSX API（搜索/下载）
      │  VSIX = zip
      ▼
Rust：解包 → 解析 package.json 的 contributes 字段
      → 抽取 grammars[] / themes[] / language-configuration
      → 存 app-data 资产目录 + SQLite 登记（类型/覆盖语言/启用态/版本）
      ▼
前端：Shiki 运行时注册自定义语法/主题 → 即时装即生效
```

### 三个必须提前想清楚的坑

1. **语法间依赖**：`vue.tmLanguage` 会 include javascript/css 的 scopeName → 需要简化版「已安装语法注册表」做依赖解析
2. **contributes 无严格 schema**：宽容解析，未知字段忽略，单个非标插件不能崩掉导入
3. **语言 ID 映射**：VS Code 的 language id 体系（`shellscript` 非 `sh`）→ 维护别名表对齐到本应用的文件类型注册表

## 5. 引擎决策（与虚拟文本视图设计的交汇）

| 路线 | 做法 | 结论 |
|------|------|------|
| A. CodeMirror 6 全包 | CM6 + Lezer 语法 + 主题移植 | ❌ Lezer 覆盖远少于 TextMate，「吸收 VS 生态」名存实亡 |
| **B. 自研虚拟视图 + vscode-textmate** | 逐行喂引擎，携带 ruleStack 跨行状态 | ✅ 与 VS Code 高亮 100% 同源；行级状态机天然适配分块流式 + 大文件 |

详见[虚拟文本视图设计](OpenIt虚拟文本视图设计.md)。

## 6. 主题作用范围（产品决策）

- v1：VS Code 主题**只作用于代码区**；应用外壳（首页/侧栏）用自己的设计 token——防任意第三方主题冲掉「简约现代」
- 外壳的明暗模式与主题色（accent）是**应用自有体系**，与代码区主题通过**双槽配对**联动（深浅模式各记忆一套 VS Code 主题）——详设见[主题与外观系统](OpenIt主题与外观系统.md)
- 后期锦上添花：从主题取主色映射到外壳

## 7. 文件图标主题（建议 v1）

Material Icon Theme 对首页 MRU 观感提升巨大，技术上是「字体 + JSON 映射」——成本低，建议列入 v1 作为首页颜值的一部分。

## 8. 法律/协议边界

- VS Code 插件市场协议禁止第三方产品接入 → **只用 Open VSX**（Eclipse 基金会，开放 API）
- 各主题/语法包自带开源协议（多为 MIT）；Shiki 内置包的许可已由其仓库处理
- 运行时用户主动从 Open VSX 安装属用户行为，无分发风险

## 9. 版本节奏

| 阶段 | 内容 |
|------|------|
| v1 | Shiki 内置语法/主题开箱即用 + 文件图标主题（内置 1~2 套）+ 语言自动识别（扩展名 → 内容嗅探兜底 → 手动覆盖记忆） |
| v2 | Open VSX 市场（搜索/一键安装/启停管理）+ 语法依赖解析 |
| v3+ | 语言配置（折叠）、注入语法（TODO 高亮类）、LSP（默认关闭按需启） |
