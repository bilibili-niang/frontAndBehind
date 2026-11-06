# bun-remap-check

2026-11-06 排查 WebStorm 中 `claude` 命令报错（Bun failed to remap this bin / could not create process）的诊断脚本。

## 结论

根因不在项目：`C:\Users\admin\.cherrystudio\bin\claude.exe` + `claude.bunx` 是 Cherry Studio 遗留的孤儿 bunx shim，其 remap 元数据指向已不存在的 `~/.bun/install/global/node_modules/@anthropic-ai/claude-code/`。两文件已删除，`claude` 现统一走 npm 全局版（2.1.317）。

## check_bins.sh 用途

遍历四个 pnpm 工作区（backend / frontApps / mini-app / open-it）的 `node_modules/.bin`，检测 shim 指向的目标脚本是否缺失（= bun 眼中的 corrupted node_modules）。当日实测全部健康。

```bash
bash Z:/frontAndBehind/.temp/bun-remap-check/check_bins.sh
```

⚠️ 遇到 bun remap 报错时**不要**在项目根跑 `bun install --force`（项目是 pnpm 管理，会生成 bun.lock 破坏结构），先查系统里的 bun shim。
