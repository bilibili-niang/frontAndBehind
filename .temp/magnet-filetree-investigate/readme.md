# magnet-filetree-investigate（磁力链接文件树与首页展示调查）

背景：2026-09-28 用户问「远程数据库中的磁力链接如何继续获取文件树 + 资源分享首页只展示了一个磁力链接」。

## 脚本

| 脚本 | 作用 |
|------|------|
| `stats-magnet.py` | 只读统计：share.platform 大盘、MAGNET 的 linkStatus/status/fileTree 分布、ed2k vs magnet 协议占比、dn=/xl=/tr= 参数覆盖率、条目边覆盖 |
| `stats-detail.py` | 只读核查：fileTree JSON 样例与 probedAt 分布、63 条无树链接的畸形形态、一影片多版本聚合现状（top 条目）、item kind 分布、SxxExx 覆盖率 |
| `stats-items-api.py` | 只读 GET：生产 /api/share/items 全量扫描（三排序），统计卡面 platform 分布与 MAGNET 卡数量/排位（需 UA 头过 CF） |
| `stats-item-status.py` | 只读核查：磁力条目/边 status 分布、groupKey 形态、Crossroad 条目形态（listItems 过滤链逐环排查） |
| `stats-mixed-items.py` | 只读核查：磁力条目混合度（81 混合/306 纯磁力）、纯磁力条目明细、去季分组影片数（368） |
| `stats-row-check.py` | 只读体检：星际穿越/百花杀成员资源行全字段 + 模拟 buildPublicScopeWhere 三条件命中数（全命中） |

依赖：`pip install pymysql`（本机全局）。直连生产 MySQL `122.51.117.18:23303`（admin_project，同 `.temp/share-item-backfill/local-tree-identify.mts` 先例的端口映射）。**全程只读 SELECT，未写任何数据。**

## 结论（2026-09-28 实测，二轮修正）

1. 1587 条 platform=MAGNET 资源 **全部是 ed2k:// 电驴链接，0 条真 magnet:?**；文件名+大小就在链接管道段里（`ed2k://|file|名|字节|hash|/`）。
2. **1524 条（linkStatus=1 者）已于 2026-09-23 17:33 由本地脚本一次性回填单文件树**（与 FileTreeColumn 同构）；树与上架状态无关。剩 63 条无树 = linkStatus=2 失效且 URL 残缺（无 hash 无大小），无法也无需建树。
3. **「首页只展示一个磁力链接」根因（二轮实锤）**：`SHARE_STATUS.ONLINE=0（上架）/1=下架`——1586/1587 条磁力 status=1 **下架态**，公开接口（buildPublicScopeWhere 的 status=ONLINE）全数过滤，全站唯一上架磁力 = Crossroad（status=0），故首页 2726 卡仅 1 张 MAGNET 卡（sort=hot 第 101 位；rating/createdAt 排序下 0 张）。**第一轮报告误把 status=1 当"上架"，方向带偏，二轮已修正。**
4. 更大图景：**整个影巢备份 excel 导入（0923，2.5 万条，网盘+磁力）入库即下架态**（import 网盘 TIANYI 6945/PAN_115 5517/QUARK 5076/ALIYUN 4304 全 status=1）；C 端首页现有卡片几乎全来自 crawl 爬虫网盘资源（上架 3460 条中 crawl 占大头）。磁力行 updatedAt=09-25 是 magnetProber 上线跑检测 touch 的，非当日下架。
5. 聚合结构本身正常：387 磁力条目（81 混合+306 纯磁力）→ 368 影片键；条目/边 status 全 0；一旦资源上架，纯磁力影片即以 MAGNET 卡进首页（混合影片卡面仍显示网盘代表——卡面 platform 取代表成员，磁力版本需进 work 页可见）。
6. 真磁力（magnet:?）若未来导入才需要 BT 设施（DHT/Tracker 取 metadata），现状无此需求。

## 待用户决策

- 影巢备份 2.5 万条（含 1586 磁力）是否批量上架？条目/边/TMDB/文件树均已就绪，上架即见。**生产写操作，未执行。**

## 顺带发现的技术债（未修）

- listItems 的 total 含"进分组不成卡"影片（虚高，代码注释自认可接受）
- 搜索/分类页 `ShareService.list()` publicScope 的 HAS_TREE 过滤无 MAGNET 豁免（与 buildPublicScopeWhere 口径不一致）
- versions 接口对"条目存在但成员全下架"返回 404「作品不存在」（语义应为「暂无上架资源」）
