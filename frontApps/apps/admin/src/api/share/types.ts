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


// ============ 类型定义（全模块共享，2026-10-22 拆分自 index.ts） ============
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

export interface ShareStats {
  /** 上架资源总数 */
  totalShares: number;
  /** 覆盖网盘平台数 */
  platformCount: number;
  /** 已匹配影视条目数 */
  movieCount: number;
}

export interface SharePlatformOption {
  /** 平台标识（QUARK/BAIDU/...），展示名用 @pkg/config 的 PLATFORM_LABELS 映射 */
  platform: string;
  /** 该平台的上架资源数 */
  count: number;
}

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

export interface ShareSuggestItem {
  id: string;
  title: string;
  platform: string;
  linkStatus: number;
  year: number | null;
  posterPath: string | null;
}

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
  /** 成员资源平台去重列表（作品卡 hover 平台 icon 组数据源） */
  platforms: string[];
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

export interface ItemVersionAdmin extends ItemVersion {
  status: number;
}

export interface ItemVersionsAdmin extends Omit<ItemVersions, "versions"> {
  versions: ItemVersionAdmin[];
}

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

export interface LinkCheckSummary {
  total: number;
  valid: number;
  invalid: number;
  error: number;
  items: LinkCheckResult[];
}

export interface LinkCheckProgress {
  jobId: string;
  current: number;
  total: number;
  item: LinkCheckResult;
  summary: { valid: number; invalid: number; error: number };
}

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

export interface FileTreeRefreshSummary {
  total: number;
  updated: number;
  unchanged: number;
  failed: number;
  items: FileTreeRefreshResult[];
}

export interface FileTreeRefreshProgress {
  jobId: string;
  current: number;
  total: number;
  item: FileTreeRefreshResult;
  summary: { updated: number; unchanged: number; failed: number };
}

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

export interface TmdbEnrichSummary {
  total: number;
  enriched: number;
  notFound: number;
  failed: number;
}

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

export interface TmdbSearchResult {
  results: TmdbSearchItem[];
  totalResults: number;
  totalPages: number;
}

export interface MetaSourceSearchOutcome {
  results: TmdbSearchItem[];
  totalResults: number;
  totalPages: number;
  ok: boolean;
  error: string | null;
}

export interface MetaSearchAllResult {
  sources: Record<SearchableMetaSource, MetaSourceSearchOutcome>;
}

export interface ManualBindItem {
  source?: SearchableMetaSource;
  externalId: number;
  mediaType: "movie" | "tv" | "game" | "book";
}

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

export interface ShareFilePlayUrl {
  /** 后端流代理端点（浏览器直连 CDN 失败时 onError 降级用） */
  proxyUrl: string;
  /** 夸克 CDN 原画直链（浏览器登录夸克时自动携带凭据直连，流量不过服务器） */
  directUrl: string;
  name: string;
  duration: number | null;
  resolution: string | null;
}

export interface QuarkPlayConfigStatus {
  configured: boolean;
  cookiePreview: string;
  updatedAt: string | null;
}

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

export interface ShareItemAdminDetail extends ShareItemAdminRow {
  edges: ShareItemEdge[];
}

export interface ShareItemAdminListParams extends Partial<RequestPagination> {
  keyword?: string;
  kind?: string;
  matchStatus?: string;
  status?: number;
  externalSource?: string;
}

export interface ShareItemAdminListData {
  records: ShareItemAdminRow[];
  total: number;
  current: number;
  size: number;
  pages: number;
}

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
