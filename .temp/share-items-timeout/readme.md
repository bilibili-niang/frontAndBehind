# share-items-timeout

## 背景
2026-10-11 排查 `GET /api/share/items?sort=rating` 请求超时（本地 dev 3279）。

## 脚本
- `inspect_applog.py`：只读审计远程生产库（122.51.117.18:23303）`app_log` 表，查「影片聚合冷构建 / 启动预热」日志的频率与耗时，以及 metaEnrich 运行态。无写入。
- `check_prod_warmup.py`：只读查 02:40 之后生产的重启/预热日志，确认 push 触发的部署生效。无写入。
- `check_prod_latency.py`：只读查 app_log 中 /share/items 服务端响应时间（结论：koa 请求日志不落 app_log，仅控制台，查不到——改用 SSH 方案）。无写入。
- `check_prod_local_latency.py`：SSH（paramiko）到生产宿主机 `curl localhost:30033`，绕开 CF Tunnel 测服务端真实耗时。无写入。

## 部署验证（2026-10-11 02:43 / 02:50 两次部署）
- push 后生产自动重启（webhook 链路正常），02:43:59 预热日志正常：冷构建 6646ms（10545 部影片）——生产库在本机，冷构建仅秒级；58~99s 的长冷构建是 dev 跨 WAN 特有现象。
- 二次部署后端到端测量：宿主机本机 `localhost:30033` 52~59ms（服务端热缓存正常）；公网 `api.fight4beauty.com` 1.4~2.9s 为 CF Tunnel 跨网开销，与本次修复无关的既有链路成本。

## 排查结论
- 表象：dev 环境 sort=rating ~5.5s、hot/default ~20s，前端超时。
- 根因一（环境态）：dev 后端进程 09-29 启动后 12 天未重启（ts-node 无热重载），跑的是 10-04 SWR 缓存优化（`14eed717`/`def1d232`）之前的旧版 listItems——每请求全量扫 share_item，hot 排序额外走 `getHotByItem` 全量热度批查；叠加 10-09 导入 35085 条与 metaEnrich 24h 压库。
- 根因二（代码 bug，已修）：`main.ts` 启动预热用 `new ShareService()` 临时实例跑 `listItems`，works 缓存喂给了一次性对象即被 GC，真正接请求的单例缓存恒为空——每次重启后首请求必再付一次全量冷构建（实测 98.8s，4 个并发请求全部压在上面）。修复：改用导出的单例 `shareService`。
- 生产侧背景：聚合冷构建耗时随数据量暴涨（10-04 实测 5.4s → 10-11 实测 57.9s / 58.6s / 98.8s，9962~10262 部影片），重启后预热构建期间（约 1~2 分钟）到达的请求会共享构建 Promise 阻塞到完成，属现役设计取舍（SWR 只保护 TTL 过期刷新）。

## 修复验证（2026-10-11）
- 重启 dev 后端 → 预热冷构建 58.6s（10262 部影片）→ 预热后首请求服务端响应 32~75ms（koa 日志），无二次冷构建。
- 修复前同条件：首请求触发二次冷构建 98.8s，4 个请求分别阻塞 99s/69s/38s/7.4s。
