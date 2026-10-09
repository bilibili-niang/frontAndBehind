# douban-poc（国内影片检索 API 可行性 PoC，2026-10-03/04）

需求：手动匹配弹窗搜不到大量国内内容（库内 notFound 条目 5371 条），用户要求接入国内收录较全的影片检索 API。本目录是全部候选源的实测脚本与结论，**最终结论：接入优酷（已实现 youkuMetaProvider），其余全部否决**。

## 实测矩阵（2026-10-03/04，本地网络）

| 源 | 接口 | 结果 | 卡点 |
|----|------|------|------|
| 豆瓣 Frodo | `frodo.douban.com/api/v2/search/movie`（HMAC-SHA1 `_sig`） | ❌ | 3 个社区 apikey：2 个 `invalid_apikey`（封禁）、1 个全签名变体 `invalid_request_997` |
| 豆瓣 m 站 | `m.douban.com/j/search/?q=` | ❌ | 接口通（200+JSON）但未登录一律 `{"count":0}`（登录墙） |
| 豆瓣 web | `www.douban.com/j/search?cat=1002` | ❌ | 403 反爬 |
| B 站影视库 | wbi 签名 `search/type?search_type=media_ft/media_bangumi` | ❌ | 签名链路全通但匿名搜索被风控吞数据（`v_voucher`），补全 buvid4 指纹仍拦——强制登录，**cookie 方案可解（未做）** |
| Apple iTunes CN | `itunes.apple.com/search?country=CN` | ❌ | 接口通但中国区曲库空（复仇者联盟/琅琊榜均 0 命中） |
| 腾讯视频 | `pbaccess.video.qq.com/...SearchHttp/SvSearchVideo` | ❌ | `ret:10401` 要签名/鉴权 |
| 爱奇艺 | `mesh.if.iqiyi.com` / `search.video.iqiyi.com` | ❌ | 404 / 回 HTML 错误页（端点已关停） |
| 芒果TV | `pcw-api.mgtv.com` | ❌ | 本地网络直连失败（000），未再从服务器侧验证 |
| 时光网 | `api.mtime.com` | ❌ | 200 但返回「接口不存在」（API 已下线） |
| 猫眼 | `m.maoyan.com/ajax/search` | ❌ | 回 HTML（反爬） |
| **优酷** | `search.youku.com/api/search?keyword=` | ✅ | **免登录、免签名、结构化 JSON**——已接入 |

## 优酷接口要点（已落生产代码 `youkuMetaProvider.ts`）

- 响应：`pageComponentList[].commonData`——`titleDTO.displayName`（标题，含「(别名:xxx)」需拆解）、`feature`（"2025 · 电视剧 · 中国 · 76集全(完结)"，拆出年份/类型）、`posterDTO.vThumbUrl`（海报）、`showId`（16 hex）
- ID 映射（googlebooksMetaProvider 同款）：showId → FNV-1a 32 位稳定正数哈希落 tmdbId；搜索时完整 meta 写 `tmdb_meta_cache` 的 `id:<hash>` 键，`fetchDetail` 读缓存反查（未命中提示重搜）
- 类型映射：feature 含「电影」→ movie，其余（电视剧/综艺/动漫/纪录片）→ tv
- 覆盖验证：乘风破浪的姐姐全系列（含 2024-2027、第五/六季别名）秒出，TMDB 缺口内容全命中

## 脚本清单

| 脚本 | 作用 |
|------|------|
| `search.mts` | 豆瓣 Frodo 首次签名验证（证实 key#0 被封） |
| `variants.mts` | 豆瓣多 apikey + rexxar 轮换实测 |
| `sign-variants.mts` | 豆瓣 3 种签名口径 + web j/search |
| `bili-search.mts` | B 站 wbi 签名链路（cookie→nav→签名→搜索） |
| `bili-anon.mts` | B 站匿名指纹补全尝试（finger/spi + 热身重试，证实强制登录） |
| `round2.mts` | iTunes CN / 腾讯 / 爱奇艺 / 芒果 批量探测 |
| `alias-re.test.mts` | 优酷别名正则回归（抓出半角括号 bug） |

## 残留与后续

- **豆瓣/B 站若要接**：走 cookie 方案（用户登录后 cookie 存 `cron_config` 键 `douban_cookie`/`bili_cookie`），Provider 挂上即可，接入点现成
- 5371 条 notFound 的大头是**标题脏**（`幽~灵公~主` 反爬符、`[BD 1080p]` 参数尾巴、`.mp4`）——清洗后用现有源重匹配是治本 P0（未做）
- 优酷搜索无评分/简介字段（feature 与演员串可用），绑定详情较 TMDB 略薄，属源侧限制

## 2026-10-09 补记：豆瓣书籍 suggest 是活口（已接入）

本台账 10-03/04 否决的是豆瓣 **影视** 端点（Frodo/m 站/web search）。书籍侧补测发现
`book.douban.com/j/subject_suggest?q=` **匿名可用**（免登录免签名，返回 标题/作者/年份/封面/subject id），
中文书覆盖实测天花板（三体多版本/诡秘之主分卷/活着/海贼王漫画全命中，恰为 Google Books 盲区）。

- **已接入生产链路**：`MetaProvider/doubanMetaProvider.ts`（subject id → fnv1a32 哈希落 tmdbId，
  详情走 tmdb_meta_cache 反查，youku/googlebooks 同款模式）；前端手动匹配弹窗「豆瓣 · 中文书籍」Tab。
- **封面防盗链**：doubanio 图床强制 `*.douban.com` Referer（无 referer 418 / 外站 403，2026-10-09 实测），
  浏览器直挂必裂图——provider 出口改写为后端代理路径 `/api/share/douban-image/...`
  （ShareController 带豆瓣 Referer 转发，s→l 尺寸提质，l 404 自动回退 s）。
- **bgm.tv 书籍类型**（type=1 漫画/轻小说）已随本次在 `bangumiProvider` 放开（SEARCH_SUBJECT_TYPES 1/2/6，
  type=1 判 mediaType=book）。
- 条目自动匹配 cron 书籍源顺序更新为 douban > googlebooks > bangumi；AI 审查 works 富化书籍同样豆瓣优先。
