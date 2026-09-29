# 硬删除功能数据层核验脚本

## 用途

2026-09-30 分享管理页「硬删除（物理删除）」功能浏览器自测的数据层核验配套脚本。

功能改动（同日提交）：

- 后端：`ShareController` 新增 `DELETE /api/admin/share/hard-delete/:id`（单条）与 `POST /api/admin/share/batch-hard-delete`（批量，单次上限 100）；`ShareService.adminHardDelete / adminBatchHardDelete / purgeShareRelations`
- 前端：`views/admin/share/list/index.tsx` 操作列软删行「硬删除」按钮 + 工具条多选「硬删除」按钮；`api/share` 对应两个请求函数
- 口径：仅「已软删（deletedAt 非空）」行可硬删，活行跳过（批量）/ 400（单条）；硬删连带清理 `share_item_map` / `share_tag_map` / `share_film_map` 边 + 孤儿 `share_item` 条目；`share_report` 保留审计

## 本脚本做什么

对自测中硬删的三条资源（四方馆 / 执笔 / 邪不压正）三查：

1. `share` 表原生 SQL（绕过 paranoid）查不到 → 物理删除生效
2. `app_log` 反查「硬删除」日志拿 shareId 前缀
3. 三张边表按 shareId 前缀查残留 → 关联清理生效；另附孤儿条目总数参考值

## 运行方式

```bash
# 仓库根目录执行（mysql2 从 backend/apps/crossPlatformBackend 依赖解析，连接参数读其后端 .env.development）
node .temp/hard-delete-verify/verify.mjs
```

## 2026-09-30 实测结果

- UI 四项全过：单条硬删（144→143）、活行防误删兜底（删除 0 跳过 1）、批量硬删（143→141，删除 2 跳过 0）、确认弹窗警示文案
- 数据层三查全过：app_log 有 3 条硬删除日志（1 单条 + 1 批量 2 条，孤儿条目均 0）；share 表按 shareId 前缀 0 残留（物理删除证实）；share_item_map / sharetagmap / share_film_map 三张边表残留全 0（关联清理证实）
- 孤儿条目总数 4983 为存量参考值（历史遗留，与本次无关——本次 3 条硬删日志孤儿条目均 0）

## 踩坑记录（脚本调通过程）

- 库表/列名**几乎全驼峰**：`share.deletedAt`、`share_item_map.shareId`、`app_log.createdAt`；但 tag 系表名无下划线小写：`sharetag` / `sharetagmap` / `sharetagtype`（Sequelize 默认模型名小写），而 item/film map 是显式 snake_case——原生 SQL 前先 `SHOW TABLES` 对表名
- title 非唯一键：同标题存在多条不同 share 记录，验证硬删必须按 shareId 精确查，不能按 title（会误判「残留」）
- 管理端表格类名是 `ice-table-*` 前缀（@pkg/ui 封装），浏览器自动化选择器写 `.ant-table-tbody` 会静默匹配不到
