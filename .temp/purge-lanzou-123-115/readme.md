# 硬删蓝奏云/123盘/115盘资源

2026-10-01 用户需求「移除所有蓝奏云,123盘,115盘的这几种资源,删除干净,硬删除即可」的一次性清理脚本。

## 做了什么

登录 dev 后端（3279，连远程生产库）→ 按平台枚举 `LANZOU` / `PAN_123` / `PAN_115` 分页拉取资源 id → 逐条调 `DELETE /api/admin/share/hard-delete/:id`（`shareService.adminHardDelete`）。

级联语义（复用既有硬删链，未新写删除逻辑）：

- 条目边（share_item_map）全删
- 删完后剩余边数=0 的条目连带硬删（防 C 端首页孤儿条目）
- 标签边（share_tag_map）、影片 legacy 边（share_film_map）删除
- `share_report` 按既有语义保留（审计痕迹）

## 执行结果（2026-10-01）

| 平台 | 删除资源 | 连带孤儿条目 |
|------|---------|-------------|
| LANZOU 蓝奏云 | 6 | 0 |
| PAN_123 123盘 | 16 | 8 |
| PAN_115 115盘 | 1 | 0 |

验证：三平台 admin 列表 total=0（含软删行口径）；C 端 `/api/share/platforms` 仅剩 QUARK/ALIYUN/BAIDU/MAGNET；`/api/share/list` 正常。

## 重跑

幂等：`node purge.mjs [BASE_URL]`，删完后重跑输出删除 0 条。默认打 `http://localhost:3279`。
