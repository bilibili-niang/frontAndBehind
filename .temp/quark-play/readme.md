# 夸克分享在线播放（2026-10-05 链路探测 + 实现）

## 结论（全部实测）

| 探测项 | 结果 |
|--------|------|
| 匿名调 `sharepage/preview`（fid_list + fid_token_list） | ❌ 41020「转存文件token校验异常」，drive-h/drive-pc 双域名同灭 → **必须登录 cookie** |
| 匿名 `sharepage/detail` 列目录 | ✅ 免登录，条目带 `fid` + `share_fid_token` + `duration` |
| `share_fid_token` 生命周期 | **每次会话轮换**——树缓存不可存，播放时必须现拉 detail 取新 token |
| detail 条目的 `preview_url` 字段 | 是封面缩略图（image/webp）**不是视频流** |
| 夸克 web UI 匿名双击视频 | 弹登录墙（与 API 41020 互证） |
| 夸克 CDN（dl-*.drive.quark.cn）CORS | ✅ **回显任意 Origin** + `Access-Control-Allow-Headers: Range` → m3u8 浏览器直拉，后端零代理流量 |

## 已实现链路（QuarkPlayService）

```
cron_config 键 quark_play_cookie（{ cookie } 整串浏览器 cookie）
  → sharepage/token（带 cookie）→ stoken
  → share.fileTree 树按 fid 找祖先链（⚠️ 树根是合成节点无 fid，不得进链）
  → 沿链逐层 sharepage/detail 定位目标文件 → 取新鲜 share_fid_token
  → sharepage/preview(fid_list, fid_token_list) → data.video_list 取最后一档（最高清）m3u8
前端：详情页（内容清单/原始树）+ 作品页（资源文件树）视频行播放钮 → GET /api/share/file-tree/play-url/:shareId?fid= → hls.js 弹窗直拉 CDN；可见性=QUARK 白名单 + 节点有 fid + admin 角色（useQuarkPlay composable 两页共用）
```

## 激活步骤（用户操作）

1. 浏览器登录 `pan.quark.cn`，F12 → Network 任选一个 drive 请求 → 复制整串 Cookie
2. 配置任选其一：
   - 跑 `node set-cookie.mjs "<粘贴整串cookie>"`（写远程 dev 库 cron_config；生产库用生产 env 跑同款 SQL）
   - 或 SQL：`INSERT INTO cron_config (id, configKey, configValue, description, createdAt, updatedAt) VALUES (REPLACE(UUID(),'-',''), 'quark_play_cookie', '{"cookie":"<整串>"}', '夸克在线播放登录 cookie', NOW(), NOW())`
3. 详情页点视频行播放钮即可（未配置时报「夸克播放未配置登录 cookie」）

## 脚本

- `find-quark.mjs` — 查有树夸克资源 + 树内首个带 fid 视频（验 fid 写入）
- `set-cookie.mjs` — 写/更新 `quark_play_cookie`（**激活工具**）
- `clear-cookie.mjs` — 删除该配置（假 cookie 会报 41020 莫名其妙，删掉后报「未配置」更友好）
- `quark-detail.json` / `quark-preview.json` — 探测原始响应存证

## 坑

- 树根合成节点无 fid：拼祖先链时 `String(undefined)` 会变成 `"undefined"` 串进链（已修，无 fid 目录跳过）
- cron_config 列名是驼峰 `configKey/configValue/createdAt`（原生 SQL 手写时别用下划线）
- dev 后端连**远程库**（.env.development → 122.51.117.18:23303），本地 .env 的 127.0.0.1 库是另一份
- 旧树缓存没有 fid：播放钮判定 `fid && 视频扩展名`，旧树行不显示钮；刷新树后才有

## 存量 fid 补齐（2026-10-06）

- treeRefresh 定时任务新增 noFid 最高优先队列（noFid → noTree → stale）：活链 + 有树无 fid 的夸克资源，
  定量 `fidBackfillBatch`（默认 200/批）重爬补 fid；config 缺省 enableFidBackfill=true 向后兼容老配置行
- 手动触发：POST /api/share/file-tree/refresh {"scope":"noFid","limit":N}（limit 1~1000）
- `fid-backfill-loop.mjs` — 一次性加速脚本：每 60s 触发 execute（服务单任务锁自动节流/复用），
  余量清零退出；口径 linkStatus IN (VALID=1, UNCHECKED=0) 与服务端一致（写错枚举值会提前退出）
- 存量规模：5270 条夸克有树资源中 5268 条旧树无 fid，预计 3 小时左右清完；清理完由定时任务兜底增量
