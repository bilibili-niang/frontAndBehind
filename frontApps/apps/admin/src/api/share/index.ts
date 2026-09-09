/**
 * Share API 客户端
 *
 * Story: 2.1-2.5 + 3.1-3.4 + 4.1 + 5.x
 *
 * 首次在 share 模块落地 reqResolve + reqToast（CLAUDE.md §8.3 缺口）
 */

import { reqResolve } from "@pkg/utils";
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
  mediaType: "movie" | "tv";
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
  /** 是否手动匹配（冗余标记，便于前端判断绑定来源） */
  manualMatched?: boolean;
  retrievedAt: string;
}

export interface ShareItem {
  id: string;
  userId: string;
  title: string;
  url: string;
  platform: string;
  categoryId: string;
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
  tmdbMeta: TmdbMeta | null;
  /** 是否手动匹配 TMDB（手动绑定后为 true，自动匹配逻辑跳过） */
  manualMatch: boolean;
}

export interface ShareCategory {
  id: string;
  name: string;
  slug: string;
  icon: string;
  order: number;
  description: string | null;
}

export interface ListParams extends Partial<RequestPagination> {
  keyword?: string;
  categoryId?: string;
  platform?: string;
  status?: number;
  linkStatus?: number;
  sourceType?: "all" | "manual" | "crawl";
}

// ============ C 端公开 API ============

export const listShares = (
  params: ListParams,
): ResponseBody<PaginationData<ShareItem>> =>
  reqResolve(request.get("/api/share/list", { params })).reqToast({
    showSuccess: false,
  });

export const getShareDetail = (id: string): ResponseBody<ShareItem> =>
  reqResolve(request.get(`/api/share/detail/${id}`)).reqToast({
    showSuccess: false,
  });

// ============ 分类 ============

export const listCategories = (): ResponseBody<ShareCategory[]> =>
  reqResolve(request.get("/api/share/category/list")).reqToast({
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

export const adminCreateCategory = (
  data: Partial<ShareCategory>,
): ResponseBody<ShareCategory> =>
  reqResolve(request.post("/api/admin/share/category/create", data)).reqToast({
    successMsg: "创建成功",
  });

export const adminUpdateCategory = (
  id: string,
  data: Partial<ShareCategory>,
): ResponseBody<any> =>
  reqResolve(
    request.put(`/api/admin/share/category/update/${id}`, data),
  ).reqToast({ successMsg: "更新成功" });

export const adminDeleteCategory = (id: string): ResponseBody<any> =>
  reqResolve(request.delete(`/api/admin/share/category/delete/${id}`)).reqToast(
    { successMsg: "已删除" },
  );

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

// ============ 提取码找回（异步任务 + WS 进度，2026-09-09） ============

/** 单条找回结论 */
export interface PasscodeRecoveryResult {
  id: string;
  title: string;
  platform: string;
  url: string;
  /** recovered=找回并回填 / has-code=本就有码 / no-code-needed=诊断免码 / link-invalid=分享失效 / unsupported=平台不支持 / no-candidate=反搜无候选码 / verify-failed=候选码全验证失败 / error=异常 */
  outcome:
    | "recovered"
    | "has-code"
    | "no-code-needed"
    | "link-invalid"
    | "unsupported"
    | "no-candidate"
    | "verify-failed"
    | "error";
  /** outcome=recovered 时为找回并已回填的提取码 */
  code: string | null;
  message: string;
  candidates?: Array<{ code: string; ok: boolean; message: string }>;
  elapsedMs: number;
}

/** 单条进度（WS share:passcode-recovery:{jobId}:progress 事件负载） */
export interface PasscodeRecoveryProgress {
  jobId: string;
  current: number;
  total: number;
  item: PasscodeRecoveryResult;
  summary: { recovered: number; skipped: number; failed: number };
}

/** 任务结束汇总（WS share:passcode-recovery:{jobId}:finished 事件负载） */
export interface PasscodeRecoverySummary {
  total: number;
  recovered: number;
  skipped: number;
  failed: number;
  items: PasscodeRecoveryResult[];
}

/** 触发提取码找回（ids 必传，单次最多 20 条；进度走 WS，不在 HTTP 里等结果） */
export const adminPasscodeRecover = (
  ids: string[],
): ResponseBody<LinkCheckJobStart> =>
  reqResolve(request.post("/api/share/passcode-recover", { ids }));

// ============ TMDB 手动匹配（2026-09-07） ============

/** TMDB 搜索结果项 */
export interface TmdbSearchItem {
  tmdbId: number;
  mediaType: "movie" | "tv";
  title: string;
  originalTitle: string | null;
  releaseDate: string | null;
  year: number | null;
  posterPath: string | null;
  overview: string;
  voteAverage: number | null;
  genres: string[];
}

/** TMDB 搜索结果 */
export interface TmdbSearchResult {
  results: TmdbSearchItem[];
  totalResults: number;
  totalPages: number;
}

/** 搜索 TMDB 影片/剧集 */
export const adminTmdbSearch = (params: {
  query: string;
  type?: "movie" | "tv";
  page?: number;
}): ResponseBody<TmdbSearchResult> =>
  reqResolve(request.get("/api/admin/share/tmdb-search", { params })).reqToast({
    showSuccess: false,
  });

/** 手动绑定 TMDB */
export const adminTmdbManualBind = (data: {
  shareId: string;
  tmdbId: number;
  mediaType: "movie" | "tv";
}): ResponseBody<TmdbMeta> =>
  reqResolve(request.post("/api/admin/share/tmdb-manual-bind", data)).reqToast({
    successMsg: "手动绑定成功",
  });

/** 解除 TMDB 绑定 */
export const adminTmdbUnbind = (data: {
  shareId: string;
}): ResponseBody<any> =>
  reqResolve(request.post("/api/admin/share/tmdb-unbind", data)).reqToast({
    successMsg: "已解除绑定",
  });
