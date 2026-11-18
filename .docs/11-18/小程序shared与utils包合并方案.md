# 小程序 shared 与 utils 包合并方案

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 状态：已批准
> 关联：2026-11-18 前后端代码复用审查（P0 零风险项）

## 1. 背景

2026-11-18 代码复用审查发现，`mini-app/packages/shared` 与 `mini-app/packages/utils` 两个包的 `src/` 下 14 个文件**逐字节完全相同**（`diff -rq` 无输出），属于重复维护负担：任何一方改动工具函数，另一方不会同步，存在行为漂移风险。

进一步核对二者并非完全等价，存在差异点 3 处：

| 差异 | shared | utils | 处理 |
|------|--------|-------|------|
| `index.ts` 的 `getIndexLabel` | 有（第 38-47 行） | 无 | 迁入 utils |
| `constants/index.ts`（`STORE_COUPON_MODE_*`） | 有 | 无 | 迁入 utils |
| `gsap` 依赖 | 无 | 有 | 保留在 utils |

引用面很小：`@pkg/shared` 全仓仅 3 处引用（1 处 constants、2 处 utils 子路径），`@pkg/utils` 有 60+ 处引用且被 apps/core/ui/deck/survey 广泛依赖。合并方向明确：**保留 `@pkg/utils`，删除 `@pkg/shared`**。

## 2. 目标

- 消除 14 个文件的重复副本，工具函数只保留一份真源。
- 合并后 `@pkg/shared` 的 3 处引用全部平滑迁移到 `@pkg/utils`，行为不变。
- 零业务功能改动，小程序端构建/类型检查通过。

## 3. 备选方案

### 方案 A：保留双包，shared 改为 re-export utils

- 做法：`shared/index.ts` 改为 `export * from '@pkg/utils'`，`shared/utils/index.ts` 同；constants 保留。
- 优点：改动最小，不动引用点。
- 缺点：包仍存在，14 个重复文件可删除但包壳保留；长期仍有"两个包该用哪个"的心智负担，未真正解耦。

### 方案 B：合并到 utils，删除 shared（推荐）

- 做法：把 shared 的 2 个独有导出迁入 utils，改 3 处引用，删除整个 `packages/shared` 目录及其 workspace 依赖声明。
- 优点：真源唯一，彻底消除重复；引用方统一到 `@pkg/utils`，符合 `package-development` 规范（工具函数在 `@pkg/utils`）。
- 缺点：需改 3 处 import + 1 处 package.json + 更新锁文件（改动可控）。

### 方案 C：合并到 shared，删除 utils

- 做法：反向合并。
- 缺点：utils 有 60+ 引用、是依赖方向中的底层工具包（见 `package-development` §依赖方向），迁移面大 20 倍，且 gsap 依赖在 utils；风险与工作量都远超方案 B。**不采用**。

### 选型理由

方案 B 符合包职责边界（`@pkg/utils` 是工具函数包）、迁移面最小（3 处引用 vs 60+ 处）、且彻底消除重复。方案 A 只是掩盖重复不是解决。选 B。

## 4. 架构与改动清单

### 4.1 依赖方向（不变）

```
@pkg/utils ← apps/admin、packages/core/ui/deck/survey ...
```

合并后 `@pkg/shared` 从 workspace 移除，不再有第二个工具包。

### 4.2 迁移映射

| 原导出 | 原位置 | 迁入位置 | 引用方改动 |
|--------|--------|----------|-----------|
| `getIndexLabel` | `@pkg/shared`（index.ts） | `@pkg/utils`（index.ts） | survey checkbox/radio：`@pkg/shared/utils` → `@pkg/utils` |
| `STORE_COUPON_MODE_STATIC` / `_DYNAMIC` | `@pkg/shared/constants` | `@pkg/utils/constants`（新增子路径） | useCouponAudit：`@pkg/shared/constants` → `@pkg/utils/constants` |

### 4.3 文件级影响面

**新增/修改**

- `packages/utils/index.ts`：补 `getIndexLabel` 导出（从 shared 复制，保持原样）。
- `packages/utils/constants/index.ts`：新增，含 2 个常量（从 shared/constants 复制）。
- `packages/utils/package.json`：新增 `exports["./constants"]`（保留现有 main/module、gsap 依赖）。
- `apps/admin/src/packageA/order/detail/coupon/useCouponAudit.tsx:21`：改 import。
- `packages/survey/src/views/widgets/checkbox/index.tsx:2`：改 import。
- `packages/survey/src/views/widgets/radio/index.tsx:2`：改 import。
- `apps/admin/package.json:53`：删除 `"@pkg/shared": "workspace:*"`。
- `pnpm-lock.yaml`：重新 install 更新。

**删除**

- `packages/shared/` 整个目录（18 个文件）。

## 5. 数据与 API

不涉及数据库、不涉及后端接口。纯前端 workspace 内部包结构调整。

## 6. 风险与回滚

| 风险 | 等级 | 应对 / 回滚 |
|------|------|------------|
| 遗漏引用导致运行时 `Cannot find module @pkg/shared` | P1 | 合并前全仓 grep 确认仅 3 处引用；合并后再次 grep 应无残留 |
| `getIndexLabel` / 常量实现复制出错 | P1 | 复制后 `diff` 对比原文件；逻辑一字不改 |
| `exports` 新增子路径影响 utils 其他导入 | P2 | 仅新增 `./constants`，不改现有 `.` 与 gsap 依赖；构建验证 |
| 锁文件未更新导致 CI `--frozen-lockfile` 失败 | P1 | 在 mini-app 工作区执行 `pnpm install` 更新锁文件 |

回滚：git 恢复被删的 `packages/shared/` 与改动文件，重新 `pnpm install`。

## 7. 验证

- [ ] 全仓 grep `@pkg/shared` 无源码引用残留（仅文档历史记录允许提及）
- [ ] `getIndexLabel`、2 个常量与迁移前逐字一致
- [ ] `mini-app` 工作区 `pnpm install` 成功，锁文件更新
- [ ] 小程序 H5 构建通过（`pnpm adminMini:build:h5`）
- [ ] 类型检查通过（如 workspace 提供）

## 8. 实施计划

| 阶段 | 任务 |
|------|------|
| Phase 1 | 写本方案（本文档） |
| Phase 2 | 迁移 shared 独有导出到 utils |
| Phase 3 | 改 3 处引用、删 apps/admin 依赖、删 shared 目录 |
| Phase 4 | pnpm install + H5 构建验证 |
| Phase 5 | 写改动记录、code-review 自检 |

## 9. 后续（不在本次范围）

- `packages/utils/package.json` 的 gsap 依赖全包未使用，可另立清理项（避免本次混入无关改动）。
- P1 契约缺口（WS 协议类型、META_SOURCES parity 测试）另行处理。
