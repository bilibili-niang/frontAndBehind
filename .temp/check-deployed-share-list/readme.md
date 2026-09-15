# check-deployed-share-list

探测**已部署**的 `GET /share/list` 实际返回字段，与仓库 `src/schema/share/Share.ts` 模型 26 列做差集对比。

## 背景

用户反馈"/share/list 好像没返回所有字段"。公司 shell curl 走 Squid 代理不通外网，Node fetch 默认不读 `http_proxy`、可直连 Cloudflare Tunnel 域名，故用本脚本代发。

## 用法

```bash
node .temp/check-deployed-share-list/probe.mjs
# 自定义目标：BASE_URL=http://127.0.0.1:3279 node .temp/check-deployed-share-list/probe.mjs
```

## 2026-09-15 实测结论

线上（api.fight4beauty.com，server: cloudflare）返回 **28 字段** = 模型全部 26 列 + `deletedAt` + `tags`，与本地 3279 完全一致，**零缺失**：

- 线上容器已跑新代码（`aiReviewStatus` / `aiReviewResult` / `aiReviewedAt` 三键均在响应中）
- "像缺字段"实为**值为 null**：`deletedAt`（未软删）、`extractCode`（无码分享）、`recoveryPages`（未跑提码找回）、AI 审查三列（09-14 上线，线上 2374 条大多未审）
- `tmdbMeta` 内的 `keywords` / 演员（cast）为**未实施需求**，模型中不存在，非接口过滤
