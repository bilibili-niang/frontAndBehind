# magnet-file-tree · 磁力/电驴资源补 share.fileTree 文件树

0923 影巢备份收录落库 1587 条 MAGNET 资源（`sourceType='import'`）无文件树，本脚本补齐 `share.fileTree` 列（与网盘探测 `buildFileTreeColumn` 同契约：`{version, tree, fileCount, totalSize, probedAt, truncated}`）。

**⚠️ 数据实况修正（2026-09-24 实测）**：库里 1587 条 MAGNET 行**全部是 `ed2k://` 电驴链接**，没有任何 `magnet:?` 链接（上游 rows.json 亦然，`magnet:?` 计 0）——`.temp/xlsx-share-import/readme.md` 里「MAGNET 1587 = ed2k 439 + magnet:? 1148」与落库数据不符。因此本次实际是 **ed2k 离线建树，秒级完成**；DHT/magnet 抓取机器保留（已实网实测打通），供后续真磁力行复用。

**为什么值**：① 详情页文件树展示；② 「内容体积」聚合（ShareService.computeContentSize 的 evidence 路径体积兜底，ed2k 此前只有链接内嵌大小可用）；③ HAS_TREE 公开口径本就对 MAGNET 平台豁免（`ShareRepository.buildPublicScopeWhere`），补树不改变可见性，无副作用。

## 取数策略（零 npm 依赖，纯 node 内置模块）

| 类型 | 策略 |
|------|------|
| ed2k（本次 1587 条全部） | 文件名/大小内嵌在链接第 3/4 段（`ed2k://\|file\|name\|size\|hash\|/`），直接建单文件树，零网络 |
| magnet:?（当前库无，机器备用） | ① itorrents.org 按 btih 缓存的 .torrent 镜像（快，命中即回）→ ② 失败走自实现 DHT：BEP5 迭代 `get_peers` 收 peer（IPv4）→ BEP3 握手 → BEP10 扩展握手 → BEP9 `ut_metadata` 16KB 分片拉 info dict，拼装后 **SHA1(info)==btih 校验**（防恶意 peer 喂假元数据） |

不新增依赖的原因：部署链路是服务器根目录 `pnpm install` + 容器重启（webhook 自动），容器内 backend 工作区依赖不可控；`node:dgram/net/crypto` + 全局 `fetch` 即够。

## 文件

| 文件 | 用途 |
|------|------|
| `magnet-file-tree.mts` | 主脚本：选行（MAGNET+import+fileTree IS NULL+status=0）→ ed2k 直建 / magnet 抓取 → 只写 fileTree 列 |
| `bencode.ts` | bencode 编解码；`decodeTopDictRanges` 取 .torrent info 原始字节区间（SHA1 校验必须按原始字节） |
| `magnet-parse.ts` | magnet（40hex/32base32 btih、dn、tr、xl）与 ed2k 链接解析 |
| `torrent-meta.ts` | HTTP 镜像 + DHT(BEP5 get_peers)/BEP10/BEP9 ut_metadata 元数据抓取（全超时 + 单条总预算） |
| `tree-build.ts` | info dict / ed2k → FileTreeColumn（壳目录提升为根；上限 20000 条目/100 深度对齐 probeLimits；fileCount/totalSize 恒为元数据精确值） |
| `probe-net.mts` | 网络连通性探针：逐个 ping DHT 引导节点 + HTTP 镜像，区分「UDP 被墙/DNS 污染/镜像不可达」 |
| `results-<tag>.jsonl` | 运行产物明细（运行时生成，不随任务提交） |

## 用法（backend/apps/crossPlatformBackend 目录下）

```bash
# 0) 纯函数自测（不联网不连库）
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --selftest

# 1) 单链接实网测试（不连库；--budget-ms 控制总预算）
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --url 'magnet:?xt=urn:btih:08ada5a7a6183aae1e09d831df6748d566095a10'
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --url 'ed2k://|file|...'

# 2) dry：解析级统计，不联网不写库
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --dry

# 3) 冒烟（写 dev 库，幂等可重跑）
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --limit 20

# 4) 全量（dev）；常用开关 --only=magnet --concurrency 4 --no-http --tag dev
../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --tag dev

# 5) 生产（SSH→admin-prod 容器内，dotenv 后必须 --）
dotenv -e .env.production -- ../../node_modules/.bin/tsx ../../../.temp/magnet-file-tree/magnet-file-tree.mts --tag prod
```

## 行为约定

- **只写 `fileTree` 列**，不碰 linkStatus/linkCheckedAt 等健康字段（与 ShareFileTreeService 同纪律）
- **幂等**：选行口径 `platform='MAGNET' AND sourceType='import' AND status=0 AND fileTree IS NULL(或 tree=null)`；失败行保持 NULL，下次重跑自动续
- 死种（无 peer/无缓存）会失败——这是磁力资源的客观属性，失败行留在 `results-<tag>.jsonl` 里可分析，后续可加新镜像源重跑
- 明细 JSONL 逐条：`{t, id, status(ok|no_meta|no_hash|err), via(http|dht), ms, fileCount, totalSize}`
- SIGINT/容器重启安全：已写行保留，未处理行仍 NULL，重跑即续

## 本地测试记录（2026-09-24，dev 库 admin_project@127.0.0.1:3306）

1. `--selftest`：22/22 PASS（bencode 编解码/base32/链接解析/树构建；含两处实锤 bug 的回归断言：bencode 裸字符串曾无限递归、DHT 响应 `y` 是 Buffer 曾被全部丢弃）
2. 实网 DHT 链路（Sintel 真种子 `08ada5a7…`）：HTTP 镜像 itorrents.org 本地网络不可达（10s 超时）；DHT 走 `dht.transmissionbt.com` 引导（其余引导节点被墙/DNS 污染，见 `probe-net.mts`），6 轮迭代收 168 peers，ut_metadata 分片拉取 + SHA1 校验通过，树含 Sintel.mp4/多语字幕/poster
3. dev 全量：处理 1567（另 20 条冒烟先行）→ **ok=1504+20=1524 / no_hash=63 / err=0（96.0%）**；63 条失败均为**源数据截断的 ed2k 链接**（`ed2k://|file|文件名…` 后面没有 `|size|hash` 段，无法恢复，保持无树）
4. 抽查：`share.fileTree` JSON 契约与网盘树一致；C 端 `/api/share/detail/:id` 已能返回磁力资源的 fileTree

## 服务器运行（2026-09-24）

部署后容器内执行（容器只挂 app 目录，仓库 `.temp` 不可见，走 /tmp/mft 复制流程）：

```bash
# 宿主：从拉好的仓库复制进容器（db 导入已改 cwd 相对解析，无需 sed）
sudo cp -r /opt/projects/frontAndBehind/.temp/magnet-file-tree /tmp/mft
sudo docker cp /tmp/mft admin-prod:/tmp/mft
# 容器内执行（dotenv 后必须 --）
sudo docker exec -w /app/apps/crossPlatformBackend admin-prod sh -c \
  '../../node_modules/.bin/cross-env NODE_ENV=production ../../node_modules/.bin/dotenv -e .env.production -- ../../node_modules/.bin/tsx /tmp/mft/magnet-file-tree.mts --tag prod'
```

## 运行结果（2026-09-24 收工）

| 环境 | 处理 | ok | no_hash | err | 成功率 |
|------|------|----|---------|-----|--------|
| dev（127.0.0.1:3306） | 1567+20 冒烟 | 1524 | 63 | 0 | 96.0% |
| 生产（admin-prod 容器） | 1587 | 1524 | 63 | 0 | 96.0% |

- 生产耗时约 12s（ed2k 离线建树 3~7ms/条 + 逐条 UPDATE）；明细在容器 `/tmp/mft/results-prod.jsonl`
- 63 条 no_hash 与 dev 完全同集：源 excel 就截断的 ed2k 链接（`ed2k://|file|文件名…` 无 size/hash 段），保持无树
- 端到端验证：生产 `GET /api/share/list?platform=MAGNET` 取样 → `GET /api/share/detail/:id` 返回 `"fileTree":{"tree":{"name":"CROSSROAD.S01E09.2026.1080p.…mkv",…}}`
- 注意：容器重启不清 /tmp（restart 保留），但容器**重建**会丢 /tmp/mft；重跑直接重复上面三步即可（幂等）
