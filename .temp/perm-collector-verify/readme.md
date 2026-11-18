# 权限收集器扫描验证脚本

权限体系重建 P0（2026-11-18，.docs/11-18/权限体系重建改动记录.md §3 坑 1）的机制验证脚本。

- `verify.ts`：调 `permissionCollectorService.collect()` 纯内存扫描（不写库），打印扫到的权限码与 remark。预期扫到 `permission:manage`（6 个配置端接口同码去重）。
- `probe.ts`：探 `apiRouter.stack` 的 Layer 结构，定位收集器扫空问题（首跑 total=0 的根因：koa-router 12 中间件在 `layer.stack` 而非 `layer.middleware`）。

运行（在 backend/apps/crossPlatformBackend 下）：

```bash
pnpm exec tsx ../../../.temp/perm-collector-verify/verify.ts
pnpm exec tsx ../../../.temp/perm-collector-verify/probe.ts
```

import 链会加载 db.ts（fire-and-forget 连接，测试环境凭证缺失报 Access denied 属预期噪音，不影响 collect()）。
