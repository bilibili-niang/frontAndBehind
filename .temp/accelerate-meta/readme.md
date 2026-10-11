# accelerate-meta — metaEnrich 本地代理加速

## 背景（2026-10-10 深夜）

metaEnrich 刮削队列 13,515 条（树加速器建的树全量入队）。本地直连元数据主源不通
（TMDB/Bangumi/GoogleBooks 均墙外），但用户本地开着 Clash Verge（mixed-port
**127.0.0.1:7897**，注意不是老版 7890）——经代理三源全通（TMDB 1.7s）。

## 代理注入方式（零改动 src）

- providers 全用原生 `fetch` → `NODE_USE_ENV_PROXY=1` + `HTTPS_PROXY`（Node 24 undici 原生支持）
- TmdbMetaService 用 `https.get` → 脚本进程内替换 `https.globalAgent` 为
  `HttpsProxyAgent('http://127.0.0.1:7897')`（node_modules 现成 https-proxy-agent@5.0.1）
- `NO_PROXY` 排除国内域名（优酷/豆瓣等走直连）；clash 规则模式自身也会国内外分流，双保险

## 脚本

| 脚本 | 作用 | 状态 |
|------|------|------|
| `stepA-proxy-verify.mts` | 3 条小批验证代理链路 | ✓ TMDB 真实命中（id:tv:286506 等），failed=0 |
| `stepB-meta-enrich.mts` | 刮削全量循环（1000/批） | ✓ 后台挂机，与生产 30min 批并行 |
| `stepC-item-match.mts` | 条目匹配循环 | **已停——真实队列为空（见下）** |
| `monitor.mts` | 三线加速只读监控：每 3 分钟一行快照（无树队列/刮削队列/matched 累计/本地与生产最新批次） | ✓ |

用法：CWD=backend/apps/crossPlatformBackend，env 前缀见 stepA 头注释。

## 批次看门狗（stepB，2026-10-11 增）

providers 的 fetch 无超时，偶发外网挂起会卡死整批——stepB 批内循环加看门狗：
45 分钟（名义批时长 20-33 分钟）仍 isRunning 则 `process.exit(3)`，交由外层 wrapper 重启续批。

## 关键发现：itemAutoMatch 没有加速需求

`share_item` 表 13,622 条 status=0 **不是** itemAutoMatch 的处理队列全集——其真实
口径极窄（生产 20:00 批 scanned=1，每 30 分钟只扫到个位数）。本次「17 天才能清完」
的估算是按 status=0 全集误算的。stepC 按 status=0 循环会空转（scanned=0），已停。
生产侧 batchSize=500/并发6 的配置改动对空队列无害，保留。

## 与生产并行说明

本地脚本与生产 30min 批从同一队列取条目（unmatched+hasTree），写回幂等
（metaMatchStatus/metaCache），取条目天然错开，无锁冲突。

## 效果预期

刮削 13,515 条：本地 1000/批（~7-10 分钟/批，TMDB 经代理 1-2s/条）+ 生产 1000/30min
→ **明早 8 点前清完**（原 30min/批500 单靠生产约 14 小时）。
