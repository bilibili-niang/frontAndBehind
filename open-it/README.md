# Open It

> 任何文件的 3 秒查看器——双击即开、大文件不卡、看得舒服、绝不动你的文件。

Tauri 2（Rust 核心）+ Vue 3 壳。产品铁律：**只读 / 秒开 / 永不弹「无法打开」**。
设计与决策文档见主仓 `.docs/10-23/`，实施记录见 `.docs/10-24/`。

## 自测

```bash
# 前端逻辑（vitest，52 测试）
pnpm exec vitest run

# Rust 核心引擎（cargo test，48 测试）
cd src-tauri/crates/openit-core && cargo test

# 前端构建
pnpm build

# 桌面应用开发模式（需 Rust + WebView2）
cd src-tauri && cargo tauri dev   # 或 pnpm tauri dev
```

## 结构速览

- `src/` — Vue 3 壳：自绘标题栏 + 标签条 + MRU 首页 + 查看器（text / markdown）
- `src-tauri/crates/openit-core/` — 核心引擎（壳无关）：编码探测、mmap 会话、稀疏行索引、流式搜索
- `packages/types/` — 行协议 TS 镜像（tauri-specta debug 启动自动导出 bindings.ts）

## 测试布局

前端测试在 `.test/`（与主仓 `.test/` 规范同构）；Rust 测试为 cargo 惯例内嵌 `#[cfg(test)]`。
