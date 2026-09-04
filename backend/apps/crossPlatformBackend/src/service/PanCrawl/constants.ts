/**
 * 网盘爬取模块共享常量
 *
 * pageLimit 上限此前三处不一致（cron 配置表单 max 5 / API zod max 10 / 运行时无上限），
 * 统一收敛到本常量，三处共用，改一处即全链路生效。
 */

/**
 * 每个关键词的最大搜索翻页数上限
 *
 * 取 100：搜索引擎深翻页实际有意义的天花板——Bing first 偏移到深页基本空结果，
 * DuckDuckGo / 百度千帆 page>1 直接返回空（不支持翻页），
 * 再大的数字只是烧配额不会多出结果。需要调整时只改这里。
 */
export const PAN_CRAWL_MAX_PAGE_LIMIT = 100

// ---------- 页面探索/二级解析公共表（2026-09-04 P2 收敛：原 4 份黑名单 + 2 份关键词表各自漂移） ----------

/** 无网盘价值的站点（新闻/门户/视频站等）——搜索结果筛选与页面探索共用（bing ∪ uapi ∪ harvester 并集） */
export const PAN_CRAWL_JUNK_URL =
  /gov\.cn|edu\.cn|\.gov\/|news\.|photo|baike\.baidu|weibo\.com|bilibili\.com|zhihu\.com|baijiahao|163\.com|sohu\.com|qq\.com|iqiyi|v\.qq\.com|youku|mgtv|douban\.com|music\.163/i

/** 网盘直链域名（这些页面 HTML title 无意义：链接不存在/请输入提取码，标题覆盖时跳过） */
export const PAN_CRAWL_PAN_HOST =
  /pan\.baidu\.com|pan\.quark\.cn|alipan\.com|aliyundrive\.com|pan\.xunlei\.com|115\.com|123pan\.com|lanzou/i

/** 标题/摘要带网盘资源关键词的页面优先探索/解析（bing ∪ uapi 并集） */
export const PAN_CRAWL_PAN_HINT =
  /网盘|云盘|夸克|百度盘|阿里|蓝奏|迅雷|115|天翼|移动云|资源|下载|高清|1080|4k|quark|baidu|aliyun|alipan|lanzou|xunlei|123pan/i
