# Open It · 设置页完整清单

> 2026-10-23 定稿（BMAD 派对模式细化）· 设置页信息架构与逐项清单（控件/默认值/落库 key）
> 关联：[主题与外观](OpenIt主题与外观系统.md) §5 · [产品需求](OpenIt产品需求文档.md) §3.4/§3.2 · [MRU数据模型](OpenItMRU数据模型.md)

## 0. 设计原则（先说结论）

1. **即改即效，无「应用」按钮**（全页铁律）
2. **不放假设置**：v1 只有一个解析器实现，解析器选择器就不出现——设置项出现之日 = 功能存在之日
3. **每一项都要养**（UI + 迁移 + 测试）：MVP 全页 ≤ 20 项，超了就先砍
4. 左侧分组导航（非顶部 Tab）；设置项全量注册进命令面板数据源（v1.5 设置搜索即免费获得）

## 1. 分组与逐项清单

### 通用（MVP：2 项）

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 启动页 | Select：首页 / 上次关闭时的标签（v1.5 生效，先灰显标注） | 首页 | `general.startup` |
| 关于 | 页尾区：版本 / 检查更新 / 开源许可 / updater 签名指纹 | — | （非设置项） |

### 外观（MVP：4 项）——产品人格所在组

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 模式 | Segmented 三态：跟随系统 / 浅色 / 深色 | 跟随系统 | `appearance.mode` |
| 主题色 | 8 色色板（v1.5 + 自定义取色） | 蓝紫 | `appearance.accent` |
| 界面缩放 | 滑块 25%~200%（Ctrl+滚轮同写此值） | 100% | `appearance.zoom` |
| 动效 | Select：跟随系统减弱偏好 / 总是完整 / 总是减弱 | 跟随系统 | `appearance.motion` |

### 代码区（MVP：7 项）

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 深色模式主题 | 双槽选择器·深色组 | Shiki 默认深色 | `code.themeDark` |
| 浅色模式主题 | 双槽选择器·浅色组 | Shiki 默认浅色 | `code.themeLight` |
| 等宽字体 | Select：JetBrains Mono / 系统等宽 | JetBrains Mono | `code.fontFamily` |
| 字号 | 滑块 10~28px | 14 | `code.fontSize` |
| 连字 | Switch | 开 | `code.ligatures` |
| 自动换行 | Switch | 关 | `code.wordWrap` |
| Tab 显示宽度 | Select：2 / 4 / 8 | 4 | `code.tabSize` |

### Markdown（MVP：2 项）

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 代码块主题 | Switch：跟随代码区双槽 / 固定 | 跟随 | `md.codeThemeFollow` |
| mermaid / KaTeX | 两个 Switch | 均关 | `md.mermaid` / `md.katex` |

- 解析器选择器 **v1 不出现**（原则 0.2）；ADR-013 若拍板「接口+单实现」，选择器 v1.5 随第二个实现一同上线

### 文件关联（MVP：2 项）

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 关联范围 | Radio：全量格式 / 推荐格式（安装向导二选一的改口处） | 推荐格式 | `assoc.scope` |
| 资源管理器右键菜单 | Switch | 开 | `assoc.contextMenu` |

- Jump List 无开关——v1.5 上线即常开（工具型功能不做低价值配置）

### 历史（MVP：1 项）

| 项 | 控件 | 默认 | key |
|----|------|------|-----|
| 清空历史 | 危险按钮：点击变「再点一次确认」（双击确认式，**不用模态**） | — | `history.clearAll` 动作 |

- 单条移除在首页卡片，不进设置页；不做自动过期清理（ADR-005：历史是功能，不是待清负担）

## 2. 计数对账（原则 0.3）

MVP 设置项：通用 2（其中 1 项灰显）+ 外观 4 + 代码区 7 + Markdown 2（实为 3 个 key）+ 关联 2 + 历史 1 = **18 项**，≤ 20 达标。

## 3. 落库

- SQLite `settings` 表 KV（`key TEXT PRIMARY KEY, value JSON`）——Rust 启动同步可读（首帧注入依赖，见主题文档 §2.3）
- key 强类型清单：`settings.keys.ts` 由 tauri-specta 从 Rust 常量生成，**前后端零漂移**
- 未知 key 读取 = 契约破坏，fail fast 显错，不静默忽略

## 4. 后续行动

- [ ] settings 表 + key 常量随工程骨架落地
- [ ] v1.5 追加项：自定义取色 / 启动页生效 / 解析器选择器 / Jump List（各自随功能上线，不在 MVP 清单）
- [ ] 每项一条 AC（改值 → 生效 → 重启保持）
