# 小程序 shared 与 utils 包合并改动记录

> 日期：2026-11-18
> 作者：WorkBuddy（AI）
> 关联方案：[小程序shared与utils包合并方案.md](./小程序shared与utils包合并方案.md)

## 1. 背景

`mini-app/packages/shared` 与 `packages/utils` 的 14 个 src 文件逐字节重复，按 2026-11-18 复用审查 P0 项合并为单一 `@pkg/utils`，消除重复真源。

## 2. 改动文件

| 文件 | 改动类型 | 说明 |
|------|---------|------|
| `mini-app/packages/utils/index.ts` | 修改 | 补入 `getIndexLabel`（从 shared/index.ts 逐字迁移） |
| `mini-app/packages/utils/constants/index.ts` | 新增 | 迁入 `STORE_COUPON_MODE_STATIC/DYNAMIC` |
| `mini-app/packages/utils/package.json` | 修改 | 新增 `exports["./constants"]` 子路径 |
| `mini-app/apps/admin/src/packageA/order/detail/coupon/useCouponAudit.tsx` | 修改 | import `@pkg/shared/constants` → `@pkg/utils/constants` |
| `mini-app/packages/survey/src/views/widgets/checkbox/index.tsx` | 修改 | import `@pkg/shared/utils` → `@pkg/utils` |
| `mini-app/packages/survey/src/views/widgets/radio/index.tsx` | 修改 | import `@pkg/shared/utils` → `@pkg/utils` |
| `mini-app/apps/admin/package.json` | 修改 | 删除 `@pkg/shared` workspace 依赖 |
| `mini-app/pnpm-lock.yaml` | 修改 | pnpm install 更新，移除 shared importer |
| `mini-app/packages/shared/`（18 文件） | 删除 | 整个包移除 |

## 3. 关键代码位置

### 3.1 getIndexLabel 迁移

- 文件：[mini-app/packages/utils/index.ts](file:///Z:/frontAndBehind/mini-app/packages/utils/index.ts#L36-L49)
- 改动前：仅存在于 `shared/index.ts:38-47`
- 改动后：逐字迁移到 `utils/index.ts`，`diff` 验证一致

### 3.2 常量迁移与子路径导出

- 文件：[mini-app/packages/utils/constants/index.ts](file:///Z:/frontAndBehind/mini-app/packages/utils/constants/index.ts)
- 文件：[mini-app/packages/utils/package.json](file:///Z:/frontAndBehind/mini-app/packages/utils/package.json#L8-L11)
- 通过 `exports["./constants"]` 暴露，保持调用方 `@pkg/shared/constants` → `@pkg/utils/constants` 的最小替换

## 4. 改动作用

1. **消除 14 个重复文件**，工具函数与常量只有一份真源，避免单方修改导致行为漂移。
2. **引用统一**到 `@pkg/utils`（依赖方向中的底层工具包，符合包开发规范）。
3. **workspace 精简**：移除 `@pkg/shared` 包与依赖声明，锁文件同步。

## 5. 影响面与风险

| 风险项 | 等级 | 影响 | 应对 |
|--------|------|------|------|
| 遗漏引用导致 `Cannot find module` | P1 | 运行时模块缺失 | 全仓 grep 确认源码零残留；H5 构建通过 |
| 迁移函数/常量实现偏差 | P1 | 问卷字母序号、券审核模式判断 | diff 验证逐字一致；构建通过 |
| 锁文件未更新致 CI frozen-lockfile 失败 | P1 | CI 构建 | pnpm install 已更新，二次 install 显示 up to date |
| husky prepare 失败 | P3 | 仅本地 install 尾段报错 | 项目既有配置问题（.git 在上级），与改动无关，不影响锁文件 |

## 6. 验证方式

- [x] 全仓 grep `@pkg/shared`：源码零残留（仅锁文件更新前存在，现已清除）
- [x] `diff` 验证 `getIndexLabel` 逐字一致、常量内容一致（仅补末尾换行）
- [x] `pnpm install`（mini-app）：锁文件更新完成
- [x] `pnpm install --ignore-scripts --offline`：`Already up to date`，锁文件稳定
- [x] `pnpm adminMini:build:h5`：**EXIT=0**，webpack 编译通过（仅 2 条 bundle 体积警告，属既有问题）
- [ ] 微信端构建（`pnpm adminMini:build:weapp`）：可选，H5 已覆盖模块解析验证

## 7. 备注

- `packages/utils/package.json` 的 `gsap` 依赖全包未使用，属既有冗余，未在本次混入清理（见方案 §9）。
- 本次为纯结构调整，无 UI/逻辑变更，H5 构建通过即为功能等价的强证据。
