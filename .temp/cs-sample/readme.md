# cs-sample（code-scope 引擎功能验证样本项目）

> 创建：2026-09-13　用途：CodeScope（frontApps/apps/code-scope）扫描功能的本地验证样本

## 目的

一个刻意构造的小型 TS 项目，覆盖 code-scope 引擎各检测器需要的目标形态：

| 文件 | 覆盖点 |
|------|--------|
| `src/main.ts` | 正常入口：引用 helper 与 loopA |
| `src/helper.ts` | 正常被引用的模块 |
| `src/dead.ts` | 死代码（导出但无任何引用，供 B3 未引用检测） |
| `src/loopA.ts` / `src/loopB.ts` | 相互引用的循环依赖（供 B4 循环依赖检测） |
| `package.json` | 依赖 `lodash` 但源码未引用（供 B6 未使用依赖检测） |

## 用法

```bash
pnpm codeScope:cli -- .temp/cs-sample
```

索引产物写在 `.temp/cs-sample/.codescope/`（已被根 .gitignore 的 `**/.codescope/` 忽略）。
