/**
 * Share API 客户端
 *
 * Story: 2.1-2.5 + 3.1-3.4 + 4.1 + 5.x
 *
 * 首次在 share 模块落地 reqResolve + reqToast（CLAUDE.md §8.3 缺口）
 */

import { reqResolve } from "@pkg/utils";
import type { ReqResolveResult, ResponseChain } from "@pkg/utils";
import type { SearchableMetaSource, TmdbMetaSource } from "@pkg/config";
import request from "@/api/request";
import type {
  RequestPagination,
  ResponseBody,
  PaginationData,
} from "@/api/request";

// ============ 类型定义 ============

export interface FileTreeNode {
  name: string;
  type: "dir" | "file";
  size?: number;
  children?: FileTreeNode[];
  /** 平台文件 ID（夸克等；树刷新时写入，在线播放定位用） */
  fid?: string;
}

export interface FileTreeData {
  version: number;
  tree: FileTreeNode | null;
  fileCount: number | null;
  totalSize: number | null;
  probedAt: string;
  truncated: boolean;
}

export interface TmdbMeta {
  tmdbId: number;
  /** 元数据来源，缺省视为 tmdb（tmdbId 字段语义为外部平台 ID） */
  source?: TmdbMetaSource;
  mediaType: "movie" | "tv" | "game" | "book";
  title: string;
  originalTitle: string | null;
  releaseDate: string | null;
  year: number | null;
  posterPath: string | null;
  backdropPath: string | null;
  overview: string;
  voteAverage: number | null;
  genres: string[];
  notFound?: boolean;
  retrievedAt: string;
}

export interface ShareItem {
  id: string;
  userId: string;
  title: string;
  url: string;
  platform: string;
  extractCode: string | null;
  status: number;
  viewCount: number;
  createdAt: string;
  updatedAt: string;
  /** 链接健康状态：0=未检测 / 1=有效 / 2=失效 / 3=检测异常 */
  linkStatus: number;
  /** 最后一次复检时间 */
  linkCheckedAt: string | null;
  /** 判定依据原文（仅管理端可见） */
  linkCheckReason: string | null;
  sourceType: "manual" | "crawl";
  taskId: string | null;
  searchQuery: string | null;
  source: string | null;
  fileTree: FileTreeData | null;
  /**
   * 0929 列表瘦列优化：管理/C 端列表不再返回 fileTree 全文（长尾 468KB 拖慢分页），
   * 以 hasTree 布尔投影替代（fileTree.tree 非空）；详情接口仍返回完整 fileTree
   */
  hasTree?: boolean;
  /** 软删时间（0929 管理列表可见软删行；null=未删） */
  deletedAt?: string | null;
  tmdbMeta: TmdbMeta | null;
  /** 资源标签（列表/详情接口返回；详情带 typeName 供类型识别） */
  tags?: Array<{ id: string; name: string; typeId?: string; typeName?: string }>;
  /** 是否手动匹配 TMDB（手动绑定后为 true，自动匹配逻辑跳过） */
  manualMatch: boolean;
  /** 0922 T6.3：AI 审查状态（passed/unbound/suspicious/offline_illegal/failed/content_blocked/deleted_invalid/no_tree；null=未审查） */
  aiReviewStatus?: string | null;
  /** 0922 T6.3：AI 审查结论 JSON（分类/类型/置信度/rejectedWorks 审计条目） */
  aiReviewResult?: Record<string, unknown> | null;
  /** 详情接口附带：该资源的内容清单影片行（share_film_map × share_film，0922 起带 itemPaths） */
  worksFilms?: Array<{
    tmdbId: number;
    mediaType: string;
    seasonNumber: number;
    title: string;
    posterPath: string | null;
    overview: string | null;
    year: number | null;
    voteAverage: number | null;
    isPrimary: boolean;
    extraMeta: Record<string, unknown> | null;
    /** share_film_map.evidence.paths 原样（相对分享根的路径）；主绑定边为 [] */
    itemPaths: string[];
  }>;
  /** 详情接口附带：资源当前挂载的作品条目边（listShareItems 形态；手动匹配弹窗「当前匹配」数据源） */
  shareItems?: ShareItemEdge[];
}

/** 资源↔作品条目边（share_item + share_item_map 投影；evidence=null=主绑定镜像边） */
export interface ShareItemEdge {
  id: string;
  groupKey: string;
  title: string;
  originalTitle: string | null;
  kind: string;
  seasonNumber: number;
  externalSource: string;
  externalId: string | null;
  matchStatus: "pending" | "matched" | "verified" | "notFound";
  matchConfidence: number | null;
  year: number | null;
  releaseDate: string | null;
  posterPath: string | null;
  overview: string | null;
  voteAverage: number | null;
  genres: string[] | null;
  status: number;
  shareId: string;
  /** null=主绑定镜像边；manual=true=手动匹配附加边；paths 非空=AI 识别证据边 */
  evidence: { paths: string[]; sizeHint?: string; manual?: boolean } | null;
  contentConfidence: number | null;
  /** 主绑定条目（资源 tmdbMeta 指向；后端 adminDetail 标注，重绑到已有证据边时无镜像行、按条目键判定） */
  isPrimary?: boolean;
}

export interface ListParams extends Partial<RequestPagination> {
  keyword?: string;
  platform?: string;
  status?: number;
  linkStatus?: number;
  sourceType?: "all" | "manual" | "crawl";
  /** 标签 AND 筛选：资源需同时拥有全部给定标签 ID */
  tagIds?: string[];
  /** R5 TMDB 类型筛选（后端白名单校验） */
  genre?: string;
  /** 出品国家/地区筛选（ISO 3166-1 码，后端正则白名单） */
  country?: string;
  /** R5 年份区间 */
  yearFrom?: number;
  yearTo?: number;
  /** R5 排序：createdAt（默认）/ viewCount / rating */
  sort?: string;
}

// ============ C 端公开 API ============

/** GET 数组参数按逗号拼接（后端 split(',') 解析；避免 axios 默认的 tagIds[] 格式） */
export const listShares = (
  params: ListParams,
): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(
    request.get("/api/share/list", {
      params: {
        ...params,
        tagIds: params.tagIds?.join(","),
      },
    })
  ).reqToast({
    showSuccess: false,
  });

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/api/share/detail/${id}`)).reqToast({
    showSuccess: false,
  });

/** 浏览上报（公开）：详情页/作品页实测浏览时显式 +1；调用方静默消费（计数失败不打扰用户） */
export const reportShareView = (id: string): ResponseBody<null> =>
  reqResolve(request.post(`/api/share/view/${id}`));

/** 资源统计（公开；落地页信任背书数字） */
export interface ShareStats {
  /** 上架资源总数 */
  totalShares: number;
  /** 覆盖网盘平台数 */
  platformCount: number;
  /** 已匹配影视条目数 */
  movieCount: number;
}

export const getShareStats = (): ResponseBody<ShareStats> =>
  reqResolve(request.get("/api/share/stats")).reqToast({
    showSuccess: false,
  });

/** 平台筛选选项（公开；库内实际有资源的平台，动态生成筛选下拉） */
export interface SharePlatformOption {
  /** 平台标识（QUARK/BAIDU/...），展示名用 @pkg/config 的 PLATFORM_LABELS 映射 */
  platform: string;
  /** 该平台的上架资源数 */
  count: number;
}

export const listSharePlatforms = (): ResponseBody<SharePlatformOption[]> =>
  reqResolve(request.get("/api/share/platforms")).reqToast({
    showSuccess: false,
  });

/** 落地页聚合数据（公开，2026-09-29 首页提速）：统计+平台条一次拿齐，服务端 5 分钟缓存。
 * 「覆盖网盘平台」数字由 platforms.length 推导（与平台条同源，stats.platformCount 的
 * distinct 全口径含 OTHER，与平台条条数自相矛盾，不再下放） */
export interface ShareLandingSummary {
  stats: {
    /** 上架资源总数 */
    totalShares: number;
    /** 已匹配影视条目数 */
    movieCount: number;
  };
  /** 库内实际有资源的平台（公开口径，按资源量降序） */
  platforms: SharePlatformOption[];
}

export const getShareLandingSummary = (): ResponseBody<ShareLandingSummary> =>
  reqResolve(request.get("/api/share/landing-summary")).reqToast({
    showSuccess: false,
  });

/** 平台筛选选项（管理端，0925 用户需求：管理列表平台下拉动态化）：
 * 全量口径（不限状态/来源/树），与 C 端 /share/platforms（上架+有树）口径不同 */
export const adminListSharePlatforms = (): ResponseBody<SharePlatformOption[]> =>
  reqResolve(request.get("/api/admin/share/platforms")).reqToast({
    showSuccess: false,
  });

// ============ 后台管理 API ============

export const adminListShares = (
  params: ListParams,
): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get("/api/admin/share/list", { params })).reqToast({
    showSuccess: false,
  });

export const adminGetShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/api/admin/share/detail/${id}`)).reqToast({
    showSuccess: false,
  });

export const adminRemoveShare = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/api/admin/share/remove/${id}`)).reqToast({
    successMsg: "已强制删除",
  });

/**
 * 单资源 AI 识别：定向触发 LLM 审查（异步）——返回 runId 供 WS 进度订阅
 * （share:ai-review:<runId>:progress / :finished）。LLM 通道由后端 env
 * AI_REVIEW_PROVIDER/AI_REVIEW_GLM_KEY 等决定（GLM Token Plan 走 glm 适配器）
 */
export const adminAiReviewShare = (
  id: string,
): ResponseBody<{ runId: string; total: number }> =>
  reqResolve(request.post(`/api/admin/share/ai-review/${id}`));

export const adminRestoreShare = (id: string): ResponseBody<any> =>
  reqResolve(request.post(`/api/admin/share/restore/${id}`)).reqToast({
    successMsg: "已恢复",
  });

/** 批量上架/下架（管理端多选；status: 0=上架 1=下架，删除不开放批量） */
export const adminBatchShareStatus = (params: {
  ids: string[];
  status: number;
}): ResponseBody<{ affected: number }> =>
  reqResolve(request.post(`/api/admin/share/batch-status`, params));

/** 后台批量软删（0925 P1-4：批量清理空壳/引流资源；软删可 restore 恢复） */
export const adminBatchDeleteShare = (ids: string[]): ResponseBody<{ deleted: number; skipped: number }> =>
  reqResolve(
    request.post("/api/admin/share/batch-delete", { ids })
  ).reqToast({
    showSuccess: false,
  });

/** 后台硬删除（物理删除不可恢复；仅限已软删行，连带清理条目/标签/影片关联） */
export const adminHardDeleteShare = (
  id: string
): ResponseBody<{ id: string; orphanItems: number }> =>
  reqResolve(
    request.delete(`/api/admin/share/hard-delete/${id}`)
  ).reqToast({
    successMsg: "已彻底删除",
  });

/** 后台批量硬删除（仅已软删行生效，未删/不存在自动跳过） */
export const adminBatchHardDeleteShare = (
  ids: string[]
): ResponseBody<{ deleted: number; skipped: number }> =>
  reqResolve(
    request.post("/api/admin/share/batch-hard-delete", { ids })
  ).reqToast({
    showSuccess: false,
  });

/** 后台批量恢复软删行（复位上架；仅已软删行生效，活行/不存在自动跳过） */
export const adminBatchRestoreShare = (
  ids: string[]
): Promise<ResponseChain<{ restored: number; skipped: number }> | null> =>
  reqResolve(
    request("/api/admin/share/batch-restore", { method: "post", data: { ids } })
  ).reqToast({
    showSuccess: false,
  });

// ============ 链接健康检测 API ============

export interface LinkCheckResult {
  id: string;
  title: string;
  platform: string;
  url: string;
  linkStatus: number;
  reason: string | null;
  shareTitle: string | null;
  elapsedMs: number;
}

/** 检测任务汇总（WS share:link-check:{jobId}:finished 事件负载） */
export interface LinkCheckSummary {
  total: number;
  valid: number;
  invalid: number;
  error: number;
  items: LinkCheckResult[];
}

/** 单条检测进度（WS share:link-check:{jobId}:progress 事件负载） */
export interface LinkCheckProgress {
  jobId: string;
  current: number;
  total: number;
  item: LinkCheckResult;
  summary: { valid: number; invalid: number; error: number };
}

/** 触发检测的同步响应（进度走 WS，不在 HTTP 里等结果） */
export interface LinkCheckJobStart {
  /** 空 jobId = 没有待检测条目 */
  jobId: string;
  total: number;
  /** true = 已有任务在跑，复用了该 jobId */
  reused: boolean;
}

export type LinkCheckScope = "pending" | "all";

export interface LinkCheckParams {
  /** 精确指定资源 ID 列表（优先于 scope） */
  ids?: string[];
  /** 检测范围：pending=未检测+异常重试（默认），all=全量复检 */
  scope?: LinkCheckScope;
  /** 单次上限 1-50，默认 20 */
  limit?: number;
}

export const adminLinkCheck = (
  data: LinkCheckParams,
): ResponseBody<LinkCheckJobStart> => reqResolve(request.post("/api/share/link-check", data));

// ============ 文件树刷新（异步任务 + WS 进度，2026-09-12） ============

/** 单条文件树刷新结果（WS share:file-tree-refresh:{jobId}:progress.item） */
export interface FileTreeRefreshResult {
  id: string;
  title: string;
  platform: string;
  /** true = 本次探测到树并已写入 */
  updated: boolean;
  /** 树是否被预算/上限截断 */
  truncated: boolean;
  /** 平台直出的文件+目录总数 */
  fileCount: number | null;
  /** 未探测到树的原因（失效/需提取码/探测异常等） */
  reason: string;
}

/** 刷新任务汇总（WS share:file-tree-refresh:{jobId}:finished 事件负载） */
export interface FileTreeRefreshSummary {
  total: number;
  updated: number;
  unchanged: number;
  failed: number;
  items: FileTreeRefreshResult[];
}

/** 单条刷新进度（WS share:file-tree-refresh:{jobId}:progress 事件负载） */
export interface FileTreeRefreshProgress {
  jobId: string;
  current: number;
  total: number;
  item: FileTreeRefreshResult;
  summary: { updated: number; unchanged: number; failed: number };
}

/** 触发文件树刷新：只更新 fileTree 列，不触碰链接健康字段（进度走 WS） */
export const adminRefreshFileTree = (
  ids: string[],
): ResponseBody<LinkCheckJobStart> =>
  reqResolve(request.post("/api/share/file-tree/refresh", { ids }));

/** 按队列补 fid：scope=noFid 定量重爬有树缺 fid 的夸克资源（在线播放配套，进度走 WS） */
export const adminBackfillFid = (
  limit = 200,
  concurrency = 4,
): ResponseBody<LinkCheckJobStart> =>
  reqResolve(
    request.post("/api/share/file-tree/refresh", { scope: "noFid", limit, concurrency }),
  );

// ============ TMDB 批量匹配（异步任务 + WS 进度） ============

/** 单条匹配进度（WS share:tmdb-enrich:{jobId}:progress 事件负载） */
export interface TmdbEnrichProgress {
  jobId: string;
  current: number;
  total: number;
  id: string;
  title: string;
  /** matched=采信新标题 / kept=保留原标题 / notFound=TMDB 未找到 / failed=异常 / skipped=手动匹配跳过 */
  outcome: "matched" | "kept" | "notFound" | "failed" | "skipped";
  /** matched 时的最终标题 */
  finalTitle?: string | null;
  summary: { enriched: number; notFound: number; failed: number };
}

/** 任务结束汇总（WS share:tmdb-enrich:{jobId}:finished 事件负载） */
export interface TmdbEnrichSummary {
  total: number;
  enriched: number;
  notFound: number;
  failed: number;
}

export const adminTmdbEnrichByIds = (ids: string[]): ResponseBody<LinkCheckJobStart> =>
  reqResolve(request.post("/api/admin/share/tmdb-enrich/batch-ids", { ids }));

/** 后台单条立即刮削（source=tmdb 走精细匹配；anilist/bangumi 按标题取首条结果） */
export const adminMetaEnrichOne = (
  id: string,
  source: TmdbMetaSource = "tmdb"
): ResponseBody<TmdbMeta> =>
  reqResolve(
    request.post(`/api/admin/share/meta-enrich/${id}`, null, {
      params: { source },
    })
  ).reqToast({ showSuccess: false });

// ============ 手动匹配影视信息（2026-09-07；2026-09-09 泛化多来源 tmdb/bangumi；2026-09-12 全平台并行搜索 + 自定义匹配） ============

/** 影视元数据来源（2026-10-09 收口：类型派生自 @pkg/config META_SOURCES 前端真源，此处再导出保持既有 import 路径） */
export type { TmdbMetaSource, SearchableMetaSource } from "@pkg/config";

/** 影视搜索结果项（来源平台已归一化） */
export interface TmdbSearchItem {
  /** 外部平台 ID（TMDB id / Bangumi 条目 id） */
  externalId: number;
  source: TmdbMetaSource;
  mediaType: "movie" | "tv" | "game" | "book";
  title: string;
  originalTitle: string | null;
  releaseDate: string | null;
  year: number | null;
  posterPath: string | null;
  overview: string;
  voteAverage: number | null;
  genres: string[];
}

/** 影视搜索结果 */
export interface TmdbSearchResult {
  results: TmdbSearchItem[];
  totalResults: number;
  totalPages: number;
}

/** 搜索影视条目（source 缺省 tmdb；bangumi 忽略 type） */
export const adminTmdbSearch = (params: {
  query: string;
  type?: "movie" | "tv";
  page?: number;
  source?: TmdbMetaSource;
}): ResponseBody<TmdbSearchResult> =>
  reqResolve(
    request.get("/api/admin/share/meta-search", { params })
  ).reqToast({
    showSuccess: false,
  });

/** 全平台并行搜索的单来源结果（ok=false 时 error 有值且 results 为空） */
export interface MetaSourceSearchOutcome {
  results: TmdbSearchItem[];
  totalResults: number;
  totalPages: number;
  ok: boolean;
  error: string | null;
}

/** 全平台并行搜索结果（键=可搜索来源） */
export interface MetaSearchAllResult {
  sources: Record<SearchableMetaSource, MetaSourceSearchOutcome>;
}

/** 全平台并行搜索影视条目（不指定来源/类型，一次搜全部平台；单来源失败不影响整体） */
export const adminTmdbSearchAll = (params: {
  query: string;
  page?: number;
}): ResponseBody<MetaSearchAllResult> =>
  reqResolve(
    request.get("/api/admin/share/meta-search-all", { params })
  ).reqToast({
    showSuccess: false,
  });

/** 手动绑定选中项（搜索结果；items[0]=主匹配=资源身份断言，其余=附加作品边） */
export interface ManualBindItem {
  source?: SearchableMetaSource;
  externalId: number;
  mediaType: "movie" | "tv" | "game" | "book";
}

/** 手动绑定影视条目（2026-10-03 多选：一次绑定多个选中项，首位写资源主身份） */
export const adminTmdbManualBind = (data: {
  shareId: string;
  items: ManualBindItem[];
  /** 绑定后移除选中集合之外的关联边（判定为误配时勾选，合集资源不传） */
  purgeForeignWorks?: boolean;
}): ResponseBody<TmdbMeta> =>
  reqResolve(
    request.post("/api/admin/share/meta-manual-bind", data)
  ).reqToast({
    successMsg: "手动绑定成功",
  });

/** 设主绑定：把资源已挂载条目断言为资源主身份（tmdbMeta/manualMatch 写入，标题跟随该作品，不动归属边） */
export const adminSetPrimaryItem = (data: {
  shareId: string;
  itemId: string;
}): ResponseBody<TmdbMeta> =>
  reqResolve(
    request.post("/api/admin/share/meta-set-primary", data)
  ).reqToast({
    successMsg: "已设为主绑定",
  });

/** 自定义匹配信息入参（title/mediaType 必填，其余选填） */
export interface TmdbCustomBindInput {
  title: string;
  mediaType: "movie" | "tv" | "game" | "book";
  originalTitle?: string | null;
  year?: number | null;
  posterPath?: string | null;
  overview?: string | null;
  voteAverage?: number | null;
  genres?: string[];
}

/** 自定义匹配影视信息（手工填写元数据直接绑定，source=custom，绑定后自动匹配跳过） */
export const adminTmdbCustomBind = (
  data: TmdbCustomBindInput & { shareId: string; purgeForeignWorks?: boolean }
): ResponseBody<TmdbMeta> =>
  reqResolve(
    request.post("/api/admin/share/meta-custom-bind", data)
  ).reqToast({
    successMsg: "自定义匹配成功",
  });

/** 解除影视信息绑定 */
export const adminTmdbUnbind = (data: {
  shareId: string;
}): ResponseBody<any> =>
  reqResolve(request.post("/api/admin/share/meta-unbind", data)).reqToast({
    successMsg: "已解除绑定",
  });

// ============ 标签系统（字典式两级：类型 → 标签；2026-09-09） ============

export interface ShareTagItem {
  id: string;
  typeId: string;
  typeName?: string;
  name: string;
  sort: number;
  /** 初始词表内置标签，不可删除 */
  isBuiltin: boolean;
  /** 引用该标签的未删除资源数 */
  shareCount: number;
}

export interface ShareTagTypeItem {
  id: string;
  name: string;
  sort: number;
  isBuiltin: boolean;
  tags: ShareTagItem[];
}

/** 标签全量列表（按类型分组，含引用数；公开） */
export const getShareTagTypes = (): ResponseBody<ShareTagTypeItem[]> =>
  reqResolve(request.get("/api/share/tag/list"));

/** 新增标签类型 */
export const createShareTagType = (name: string): ResponseBody<ShareTagTypeItem> =>
  reqResolve(request.post("/api/share/tag/type/create", { name }));

/** 新增标签 */
export const createShareTag = (
  typeId: string,
  name: string
): ResponseBody<ShareTagItem> =>
  reqResolve(request.post("/api/share/tag/create", { typeId, name }));

/** 重命名标签 */
export const updateShareTag = (id: string, name: string): ResponseBody<ShareTagItem> =>
  reqResolve(request.put(`/api/share/tag/update/${id}`, { name }));

/** 删除标签（内置标签后端拒绝） */
export const deleteShareTag = (id: string): ResponseBody<null> =>
  reqResolve(request.delete(`/api/share/tag/delete/${id}`));

/** 覆盖式设置资源标签 */
export const setShareTags = (id: string, tagIds: string[]): ResponseBody<null> =>
  reqResolve(request.put(`/api/admin/share/${id}/tags`, { tagIds }));

// ============ R3 作品聚合 / R6 搜索建议 / R7 榜单（2026-09-10） ============

/** R6 搜索建议项 */
export interface ShareSuggestItem {
  id: string;
  title: string;
  platform: string;
  linkStatus: number;
  year: number | null;
  posterPath: string | null;
}

/** R6 搜索建议（输入防抖调用，最多 10 条，同名去重） */
export const suggestShares = (kw: string): ResponseBody<ShareSuggestItem[]> =>
  reqResolve(request.get("/api/share/suggest", { params: { kw } })).reqToast({
    showSuccess: false,
  });

/** R3 作品卡片（同 tmdbId 资源的代表行 + 版本计数） */
export interface WorkCard {
  id: string;
  title: string;
  platform: string;
  hasExtractCode: boolean;
  linkStatus: number;
  viewCount: number;
  createdAt: string;
  tmdbId: number | null;
  year: number | null;
  posterPath: string | null;
  rating: number | null;
  fileCount: number | null;
  /** 0922 T2.2：全组版本体积之和（bytes；无树资源为 null）——卡片常显资源大小 */
  totalSize: number | null;
  versionCount: number;
  /** 全组资源对该作品的季覆盖（多季合集：[1,2,3,4,5]；空=整部/非剧集） */
  coveredSeasons: number[];
}

export interface WorkListParams extends Partial<RequestPagination> {
  keyword?: string;
  /** createdAt（默认最新）/ viewCount（最热） */
  sort?: string;
  platform?: string;
  /** TMDB 类型（后端白名单校验） */
  genre?: string;
  /** 出品国家/地区（ISO 3166-1 码） */
  country?: string;
  yearFrom?: number;
  yearTo?: number;
  /** 标签 AND 筛选（资源需同时拥有全部标签，axios 数组自动逗号化） */
  tagIds?: string[];
}

/** R3 作品聚合列表（公开） */
export const listWorks = (params: WorkListParams): ResponseBody<PaginationData<WorkCard>> =>
  reqResolve(
    request.get("/api/share/works", {
      params: {
        ...params,
        // GET 数组按逗号拼接（同 listShares；避免 axios 默认的 tagIds[] 键格式后端取不到）
        tagIds: params.tagIds?.join(","),
      },
    })
  ).reqToast({
    showSuccess: false,
  });

/** R3 作品版本行 */
export interface WorkVersion {
  id: string;
  title: string;
  platform: string;
  posterPath: string | null;
  hasExtractCode: boolean;
  linkStatus: number;
  linkCheckedAt: string | null;
  viewCount: number;
  fileCount: number | null;
  createdAt: string;
  /** 该资源覆盖此作品的季（多季合集：[1,2,3,4,5]；空=整部/电影/未识别季） */
  coveredSeasons: number[];
}

export interface WorkVersions {
  tmdbId: number;
  tmdbTitle: string | null;
  year: number | null;
  posterPath: string | null;
  /** TMDB 评分（0-10，works 富化项兜底来源；无评分 null） */
  rating: number | null;
  versions: WorkVersion[];
}

/** R3 同一作品的全部资源版本（活链优先） */
export const getWorkVersions = (tmdbId: number): ResponseBody<WorkVersions> =>
  reqResolve(request.get(`/api/share/works/${tmdbId}`)).reqToast({
    showSuccess: false,
  });

// ==================== item 化读路径（.docs/09-22 资源item化模型重构 步骤5）====================

/** 首页卡（0924 聚合粒度=影片）：一张卡 = 一部影片（同影片多季条目合一），
 * platform/versionCount/totalSize/viewCount 为成员资源聚合值，groupKey=影片键（去季） */
export interface ShareItemCard {
  /** 代表条目 id（32 位十六进制） */
  id: string;
  /** 影片键：e:<source>:<externalId> / t:<title>:<kind>（已去季），跳 /share/work/:key 用 */
  groupKey: string;
  title: string;
  kind: string;
  seasonNumber: number;
  externalSource: string | null;
  externalId: string | null;
  platform: string;
  hasExtractCode: boolean;
  linkStatus: number;
  viewCount: number;
  createdAt: string;
  year: number | null;
  posterPath: string | null;
  rating: number | null;
  fileCount: number | null;
  totalSize: number | null;
  versionCount: number;
}

/** R3-item 条目聚合列表（公开，读 share_item） */
export const listItems = (params: WorkListParams): ResponseBody<PaginationData<ShareItemCard>> =>
  reqResolve(
    request.get("/api/share/items", {
      params: {
        ...params,
        tagIds: params.tagIds?.join(","),
      },
    })
  ).reqToast({
    showSuccess: false,
  });

/** item 组版本行（与 WorkVersion 同构；0924 影片详情版：url/extractCode 供版本卡直跳网盘不下钻） */
export interface ItemVersion extends Omit<WorkVersion, "coveredSeasons"> {
  coveredSeasons?: number[];
  url?: string;
  extractCode?: string | null;
}

export interface ItemVersions {
  groupKey: string;
  title: string | null;
  kind: string;
  seasonNumber: number;
  externalSource: string | null;
  externalId: string | null;
  year: number | null;
  posterPath: string | null;
  rating: number | null;
  overview: string | null;
  versions: ItemVersion[];
}

/** R3-item 同一条目的全部资源版本（活链优先） */
export const getItemVersions = (groupKey: string): ResponseBody<ItemVersions> =>
  reqResolve(request.get(`/api/share/items/versions/${encodeURIComponent(groupKey)}`)).reqToast({
    showSuccess: false,
  });

/** 影片版本行·管理端口径（0925）：下架/无树成员可见，status=资源状态（0=上架 1=下架） */
export interface ItemVersionAdmin extends ItemVersion {
  status: number;
}

export interface ItemVersionsAdmin extends Omit<ItemVersions, "versions"> {
  versions: ItemVersionAdmin[];
}

/** 影片版本列表·管理端口径（work 页管理员网格数据源）：同 C 端键解析，放宽资源行口径 */
export const adminGetItemVersions = (key: string): ResponseBody<ItemVersionsAdmin> =>
  reqResolve(request.get(`/api/admin/share/items/versions/${encodeURIComponent(key)}`)).reqToast({
    showSuccess: false,
  });

/** R7 榜单行 */
export interface ShareRankItem {
  rank: number;
  id: string;
  title: string;
  platform: string;
  viewCount: number;
  createdAt: string;
  year: number | null;
  posterPath: string | null;
  rating: number | null;
}

/** R7 榜单（type=hot 热度榜 / weekly 近一周上新） */
export const getShareRank = (type: "hot" | "weekly", limit = 20): ResponseBody<ShareRankItem[]> =>
  reqResolve(request.get("/api/share/rank", { params: { type, limit } })).reqToast({
    showSuccess: false,
  });

// ============ 侵权投诉 API ============

/** 投诉记录（后台列表行） */
export interface ShareReportItem {
  id: string;
  reportShareId: string;
  reportType: string;
  reason: string;
  contact: string | null;
  status: number;
  handleNote: string | null;
  createdAt: string;
  /** 关联资源快照（后台列表展示用，后端富化） */
  share?: { id: string; title: string; url: string; platform: string } | null;
}

/** C 端提交侵权投诉（免登录接口：noToken + ignoreLogin） */
export const submitShareReport = (data: {
  reportShareId: string;
  reportType: "infringement";
  reason: string;
  contact?: string | null;
}): ResponseBody<{ id: string }> =>
  reqResolve(
    request.post("/api/share/report", data, { noToken: true, ignoreLogin: true } as any),
  );

/** 管理端投诉列表 */
export const adminListShareReports = (params: {
  current: number;
  size: number;
  status?: number;
  keyword?: string;
}): ResponseBody<PaginationData<ShareReportItem>> =>
  reqResolve(request.get("/api/share/report/list", { params })).reqToast({
    showSuccess: false,
  });

/** 管理端处理投诉（status: 1=已处理 2=已忽略） */
export const adminHandleShareReport = (data: {
  id: string;
  status: number;
  handleNote?: string;
}): ResponseBody<{ affected: number }> =>
  reqResolve(request.post("/api/share/report/handle", data)).reqToast({
    successMsg: "处理成功",
  });

/** 管理端批量处理投诉（status: 1=已处理 2=已忽略；同态/不存在自动跳过） */
export const adminBatchHandleShareReport = (data: {
  ids: string[];
  status: number;
  handleNote?: string;
}): Promise<ResponseChain<{ handled: number; skipped: number }> | null> =>
  reqResolve(
    request("/api/share/report/batch-handle", { method: "post", data })
  ).reqToast({
    showSuccess: false,
  });

/** 管理端投诉统计（待处理角标） */
export const getShareReportSummary = (): ResponseBody<{
  pending: number;
  handled: number;
  ignored: number;
  total: number;
}> =>
  reqResolve(request.get("/api/share/report/summary")).reqToast({
    showSuccess: false,
  });

// ============ 条目管理（share_item 内容条目，后台管理） ============
// 注意：本节函数走 request 实例的「直接调用签名」request(url, config)——
// declare module 已把该签名增强为返回 ResponseData<T>（可赋给 reqResolve 入参 ApiResponse<T>）；
// 而 request.get(...) 的泛型默认返回 AxiosResponse，与 reqResolve 入参类型不符（全文件存量噪音）。
// 新函数返回类型用 ReqResolveResult / ResponseChain 精确标注，调用方 res.isSuccess()/getData()/reqToast 均有类型。
// 挂了 .reqToast 的函数在失败时 toast 后端 msg 并 resolve 为 null；未挂的（更新/合并）由调用方 catch 展示后端 msg。

/** 条目管理列表行（后台） */
export interface ShareItemAdminRow {
  id: string;
  /** 条目键：e:<source>:<externalId> / t:<title>:<kind>（含季段） */
  groupKey: string;
  title: string;
  /** 内容类型：movie/tv/game/book/comic/software/course/music/other */
  kind: string;
  /** 季号（0 = 非剧集/整部） */
  seasonNumber: number;
  /** 外部来源（tmdb/anilist/...；null = 标题键条目） */
  externalSource: string | null;
  externalId: string | null;
  /** 匹配状态：pending/matched/verified/notFound */
  matchStatus: string;
  matchConfidence: number | null;
  year: number | null;
  posterPath: string | null;
  overview: string | null;
  genres: string[];
  /** 0 = 显示 / 1 = 隐藏（C 端不可见） */
  status: number;
  /** 成员资源数（关联边数） */
  versionCount: number;
  createdAt: string;
  updatedAt: string;
}

/** 条目-资源关联边（成员资源） */
export interface ShareItemEdge {
  shareId: string;
  shareTitle: string;
  platform: string;
  /** 链接状态（0=未检测/1=有效/2=失效/3=异常，同 LINK_STATUS） */
  linkStatus: number;
  /** 资源自身状态（0=上架/1=下架/2=软删，同 SHARE_STATUS） */
  shareStatus: number;
  /** 证据（分享内命中的文件路径等） */
  evidence: { paths: string[]; sizeHint?: number } | null;
  /** 边状态：0 = 正常 / 1 = 停用 */
  edgeStatus: number;
}

/** 条目详情（列表行 + 成员资源边） */
export interface ShareItemAdminDetail extends ShareItemAdminRow {
  edges: ShareItemEdge[];
}

/** 条目管理列表查询入参 */
export interface ShareItemAdminListParams extends Partial<RequestPagination> {
  keyword?: string;
  kind?: string;
  matchStatus?: string;
  status?: number;
  externalSource?: string;
}

/** 条目管理列表返回（后端裸分页结构） */
export interface ShareItemAdminListData {
  records: ShareItemAdminRow[];
  total: number;
  current: number;
  size: number;
  pages: number;
}

/** 条目编辑入参（全字段选填，仅传需要修改的；genres 传数组） */
export interface ShareItemAdminUpdateInput {
  title?: string;
  kind?: string;
  seasonNumber?: number;
  externalSource?: string | null;
  externalId?: string | null;
  year?: number | null;
  posterPath?: string | null;
  overview?: string | null;
  genres?: string[];
}

/** 条目管理列表 */
export const adminListShareItems = (
  params: ShareItemAdminListParams,
): Promise<ResponseChain<ShareItemAdminListData> | null> =>
  reqResolve(request("/api/admin/share/items", { params })).reqToast({
    showSuccess: false,
  });

/** 条目详情（含成员资源边） */
export const adminGetShareItem = (
  id: string,
): Promise<ResponseChain<ShareItemAdminDetail> | null> =>
  reqResolve(request(`/api/admin/share/items/${id}`)).reqToast({
    showSuccess: false,
  });

/**
 * 更新条目。不挂 reqToast：后端约定 409 = 同键冲突（同 groupKey 条目已存在），
 * 后端以 HTTP 200 + success=false + msg 返回，reqResolve 会 reject 携带后端 msg，
 * 调用方 catch 后展示 msg（「同键条目已存在，请改用合并」），并保持编辑弹窗打开
 */
export const adminUpdateShareItem = (
  id: string,
  data: ShareItemAdminUpdateInput,
): ReqResolveResult<ShareItemAdminRow> =>
  reqResolve(request(`/api/admin/share/items/${id}`, { method: "put", data }));

/** 条目显示/隐藏（status: 0=显示 / 1=隐藏） */
export const adminSetShareItemStatus = (
  id: string,
  status: number,
): ReqResolveResult<ShareItemAdminRow> =>
  reqResolve(request(`/api/admin/share/items/${id}/status`, { method: "post", data: { status } }));

/** 合并条目：把当前条目的全部资源关联移交给目标条目并删除当前条目 */
export const adminMergeShareItem = (
  id: string,
  targetId: string,
): ReqResolveResult<{ movedEdges: number; target: ShareItemAdminRow }> =>
  reqResolve(
    request(`/api/admin/share/items/${id}/merge-into/${targetId}`, { method: "post" }),
  );

/** 删除条目（同时删除全部资源关联边） */
export const adminDeleteShareItem = (id: string): ReqResolveResult<null> =>
  reqResolve(request(`/api/admin/share/items/${id}`, { method: "delete" }));

/** 解绑边：移除条目与单条资源的关联；条目再无关联资源时后端一并删除条目 */
export const adminDeleteShareItemEdge = (
  id: string,
  shareId: string,
): ReqResolveResult<{ edgeRemoved: boolean; itemRemoved: boolean }> =>
  reqResolve(
    request(`/api/admin/share/items/${id}/edges/${shareId}`, { method: "delete" }),
  );

// ============ Excel 导入（.docs/09-28/Excel导入资源功能需求.md） ============

export interface ExcelImportPreviewData {
  sheetCount: number;
  totalRows: number;
  parsed: number;
  skipped: {
    placeholder: number;
    empty: number;
    invalidUrl: number;
    fileDup: number;
    dbExists: number;
  };
  byPlatform: Record<string, number>;
  bySheet: Record<string, number>;
  byStatus: Record<string, number>;
  samples: Array<{
    sheet: string;
    row: number;
    title: string;
    url: string;
    platform: string;
    status: number;
    linkStatus: number;
  }>;
}

export interface ExcelImportJobStart {
  jobId: string;
  total: number;
  reused: boolean;
}

/** Excel 导入预览（解析+洗净+查重统计，不写库） */
export const adminImportExcelPreview = (file: File): ResponseBody<ExcelImportPreviewData> => {
  const fd = new FormData();
  fd.append("file", file);
  return reqResolve(
    request.post("/api/admin/share/import/excel/preview", fd, { timeout: 120000 }),
  ).reqToast({ showSuccess: false });
};

/** Excel 导入执行（异步任务，进度经 WS share:excel-import:{jobId}:* 推送） */
export const adminImportExcel = (file: File): ResponseBody<ExcelImportJobStart> => {
  const fd = new FormData();
  fd.append("file", file);
  return reqResolve(request.post("/api/admin/share/import/excel", fd, { timeout: 120000 }));
};

/** Excel 导入 WS 进度/完成负载 */
export interface ExcelImportProgress {
  jobId: string;
  current: number;
  total: number;
  title?: string;
  inserted: number;
  duplicated: number;
  errors: number;
}

export interface ExcelImportFinished {
  total: number;
  inserted: number;
  duplicated: number;
  errors: number;
  byPlatform: Record<string, number>;
}

// ============ 条目批量 TMDB 刮削（.docs/09-29/条目批量TMDB刮削需求.md） ============

/** 条目批量 TMDB 刮削（异步任务，进度经 WS share:item-enrich:{jobId}:* 推送） */
export const adminEnrichShareItems = (ids: string[]): ResponseBody<ExcelImportJobStart> =>
  reqResolve(request.post("/api/admin/share/items/enrich", { ids }));

export interface ItemEnrichProgress {
  jobId: string;
  current: number;
  total: number;
  item?: { title?: string };
  enriched: number;
  notFound: number;
  skipped: number;
  failed: number;
}

export interface ItemEnrichFinished {
  total: number;
  enriched: number;
  notFound: number;
  skipped: number;
  failed: number;
}

/** 夸克分享文件在线播放地址（转存直链方案：直连 CDN 优先，流代理降级） */
export interface ShareFilePlayUrl {
  /** 后端流代理端点（浏览器直连 CDN 失败时 onError 降级用） */
  proxyUrl: string;
  /** 夸克 CDN 原画直链（浏览器登录夸克时自动携带凭据直连，流量不过服务器） */
  directUrl: string;
  name: string;
  duration: number | null;
  resolution: string | null;
}

/** 取夸克分享内指定文件的在线播放地址（m3u8；未配置 quark_play_cookie 时后端明确报错） */
export const adminGetFilePlayUrl = (
  shareId: string,
  fid: string,
): ResponseBody<ShareFilePlayUrl> =>
  reqResolve(
    request.get(`/api/share/file-tree/play-url/${shareId}`, { params: { fid } }),
  ).reqToast({ showSuccess: false });

/** 夸克播放 cookie 配置状态（GET 脱敏回显） */
export interface QuarkPlayConfigStatus {
  configured: boolean;
  cookiePreview: string;
  updatedAt: string | null;
}

/** 读夸克播放 cookie 配置（cookie 脱敏，不回全量） */
export const adminGetQuarkPlayConfig = (): ResponseBody<QuarkPlayConfigStatus> =>
  reqResolve(request.get("/api/admin/share/quark-play-config")).reqToast({
    showSuccess: false,
  });

/** 保存夸克播放登录 cookie（全量替换；浏览器 F12 复制整串） */
export const adminSaveQuarkPlayConfig = (cookie: string): ResponseBody<QuarkPlayConfigStatus> =>
  reqResolve(request.put("/api/admin/share/quark-play-config", { cookie })).reqToast({
    successMsg: "夸克播放 cookie 已保存",
  });

// ============ 资源审查队列 API（2026-10-13：无效/无树候选，复检与删除复用既有接口） ============

export type ShareReviewDimension = "invalid" | "invalidNoTree" | "noTree" | "recycled";

export interface ShareReviewSummary {
  invalid: number;
  invalidNoTree: number;
  noTree: number;
  recycled: number;
}

export interface ShareReviewRow {
  id: string;
  title: string;
  platform: string;
  status: number;
  linkStatus: number;
  linkCheckedAt: string | null;
  linkCheckReason: string | null;
  sourceType: string;
  extractCode: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export const adminReviewSummary = (): ResponseBody<ShareReviewSummary> =>
  reqResolve(request.get("/api/admin/share/review/summary")).reqToast({
    showSuccess: false,
  });

export const adminReviewList = (params: {
  dimension: ShareReviewDimension;
  current: number;
  size: number;
}): ResponseBody<PaginationData<ShareReviewRow>> =>
  reqResolve(
    request.get("/api/admin/share/review/list", { params })
  ).reqToast({
    showSuccess: false,
  });

// ============ 夸克管理端转存 API（2026-10-14 保存资源到指定夸克文件夹） ============

export interface QuarkFolderItem {
  fid: string;
  name: string;
}

export interface QuarkSaveItemResult {
  /** 分享文件树节点 fid */
  fid: string;
  name: string;
  ok: boolean;
  savedFid?: string;
  message?: string;
}

/** 列自己夸克网盘指定目录下的文件夹（fid 缺省为根目录） */
export const adminQuarkFolders = (fid = "0"): ResponseBody<{ folders: QuarkFolderItem[] }> =>
  reqResolve(request.get("/api/admin/share/quark-folders", { params: { fid } })).reqToast({
    showSuccess: false,
  });

/** 转存夸克分享资源到自己网盘指定目录（多选逐条转存，结果逐条回传） */
export const adminQuarkSave = (
  shareId: string,
  fids: string[],
  toDirFid: string
): ResponseBody<{ results: QuarkSaveItemResult[] }> =>
  reqResolve(
    request.post("/api/admin/share/quark-save", { shareId, fids, toDirFid })
  );
