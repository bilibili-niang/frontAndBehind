# resume-font-backfill — 简历 fontFamily 裸名回填默认字体栈

## 背景

2026-11-17 简历样式与导出补全需求（`.docs/11-17/简历样式与导出补全需求.md` §7）：

`themeConfig.fontFamily` 历史上是**无 UI 的死字段**，存量值全为被动默认 `'Inter'`——
裸字体名在未安装 Inter 的环境会整串失效、退化为浏览器默认衬线。本期接入字体选择后
契约升级为「完整 font-family 栈」，需把存量 `'Inter'` 对齐新契约。

## 脚本做什么

1. 扫描 `resume` 表全部行，解析 `data` JSON
2. `themeConfig.fontFamily === 'Inter'`（或缺失）→ 置为 `DEFAULT_FONT_STACK`
3. 非默认值（未来手工导入的栈）→ 保留不动；无 themeConfig / 非法 JSON → 跳过
4. 仅回写 `data` 一个字段，其余内容原样保留（逐行重读再写，防覆盖并发改动）

`DEFAULT_FONT_STACK` 与 `frontApps/packages/resume/src/constants/fonts.ts` 保持一致
（**改栈需两处同步**，脚本内有注释互指）。

## 运行

```bash
cd backend/apps/crossPlatformBackend
# dry-run（默认，只统计不写库）
../../node_modules/.bin/tsx ../../../.temp/resume-font-backfill/backfill.ts
# 应用
../../node_modules/.bin/tsx ../../../.temp/resume-font-backfill/backfill.ts --apply
```

## 执行记录

- 2026-11-17：dry-run 5 行待回填（全为 'Inter'）→ `--apply` 更新 5 行 → 复核剩余 0 行
