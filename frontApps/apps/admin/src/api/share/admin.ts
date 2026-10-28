/**
 * Share API — admin.ts（2026-10-22 拆分自 index.ts，调用方经 index.ts re-export 零改动）
 */
import { reqResolve } from "@pkg/utils";
import type { ReqResolveResult, ResponseChain } from "@pkg/utils";
import type { SearchableMetaSource, TmdbMetaSource } from "@pkg/config";
import request from "@/api/request";
import type {
  RequestPagination,
  PaginationData,
} from "@/api/request";
import type {
  ShareItem,
  ListParams,
  ShareTagItem,
  ShareTagTypeItem,
  ShareReviewDimension,
  ShareReviewSummary,
  ShareReviewRow,
  QuarkFolderItem,
  QuarkSaveItemResult,
  ExcelImportPreviewData,
  ExcelImportJobStart,
} from "./types";
// ============ 后台管理 API ============

export const adminListShares = (
  params: ListParams,
): Promise<ResponseChain<PaginationData<ShareItem>> | null> =>
  reqResolve(request.get("/api/admin/share/list", { params })).reqToast({
    showSuccess: false,
  });

export const adminGetShareDetail = (id: string): Promise<ResponseChain<ShareItem> | null> =>
  reqResolve(request.get(`/api/admin/share/detail/${id}`)).reqToast({
    showSuccess: false,
  });

export const adminRemoveShare = (id: string): Promise<ResponseChain<any> | null> =>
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
): ReqResolveResult<{ runId: string; total: number }> =>
  reqResolve(request.post(`/api/admin/share/ai-review/${id}`));

export const adminRestoreShare = (id: string): Promise<ResponseChain<any> | null> =>
  reqResolve(request.post(`/api/admin/share/restore/${id}`)).reqToast({
    successMsg: "已恢复",
  });

/** 批量上架/下架（管理端多选；status: 0=上架 1=下架，删除不开放批量） */
export const adminBatchShareStatus = (params: {
  ids: string[];
  status: number;
}): ReqResolveResult<{ affected: number }> =>
  reqResolve(request.post(`/api/admin/share/batch-status`, params));

/** 后台批量软删（0925 P1-4：批量清理空壳/引流资源；软删可 restore 恢复） */
export const adminBatchDeleteShare = (ids: string[]): Promise<ResponseChain<{ deleted: number; skipped: number }> | null> =>
  reqResolve(
    request.post("/api/admin/share/batch-delete", { ids })
  ).reqToast({
    showSuccess: false,
  });

/** 后台硬删除（物理删除不可恢复；仅限已软删行，连带清理条目/标签/影片关联） */
export const adminHardDeleteShare = (
  id: string
): Promise<ResponseChain<{ id: string; orphanItems: number }> | null> =>
  reqResolve(
    request.delete(`/api/admin/share/hard-delete/${id}`)
  ).reqToast({
    successMsg: "已彻底删除",
  });

/** 后台批量硬删除（仅已软删行生效，未删/不存在自动跳过） */
export const adminBatchHardDeleteShare = (
  ids: string[]
): Promise<ResponseChain<{ deleted: number; skipped: number }> | null> =>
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

// ============ 标签系统（字典式两级：类型 → 标签；2026-09-09） ============



/** 标签全量列表（按类型分组，含引用数；公开） */
export const getShareTagTypes = (): ReqResolveResult<ShareTagTypeItem[]> =>
  reqResolve(request.get("/api/share/tag/list"));

/** 新增标签类型 */
export const createShareTagType = (name: string): ReqResolveResult<ShareTagTypeItem> =>
  reqResolve(request.post("/api/share/tag/type/create", { name }));

/** 新增标签 */
export const createShareTag = (
  typeId: string,
  name: string
): ReqResolveResult<ShareTagItem> =>
  reqResolve(request.post("/api/share/tag/create", { typeId, name }));

/** 重命名标签 */
export const updateShareTag = (id: string, name: string): ReqResolveResult<ShareTagItem> =>
  reqResolve(request.put(`/api/share/tag/update/${id}`, { name }));

/** 删除标签（内置标签后端拒绝） */
export const deleteShareTag = (id: string): ReqResolveResult<null> =>
  reqResolve(request.delete(`/api/share/tag/delete/${id}`));

/** 覆盖式设置资源标签 */
export const setShareTags = (id: string, tagIds: string[]): ReqResolveResult<null> =>
  reqResolve(request.put(`/api/admin/share/${id}/tags`, { tagIds }));

// ============ 资源审查队列 API（2026-10-13：无效/无树候选，复检与删除复用既有接口） ============




export const adminReviewSummary = (): Promise<ResponseChain<ShareReviewSummary> | null> =>
  reqResolve(request.get("/api/admin/share/review/summary")).reqToast({
    showSuccess: false,
  });

export const adminReviewList = (params: {
  dimension: ShareReviewDimension;
  current: number;
  size: number;
}): Promise<ResponseChain<PaginationData<ShareReviewRow>> | null> =>
  reqResolve(
    request.get("/api/admin/share/review/list", { params })
  ).reqToast({
    showSuccess: false,
  });

// ============ 夸克管理端转存 API（2026-10-14 保存资源到指定夸克文件夹） ============



/** 列自己夸克网盘指定目录下的文件夹（fid 缺省为根目录） */
export const adminQuarkFolders = (fid = "0"): Promise<ResponseChain<{ folders: QuarkFolderItem[] }> | null> =>
  reqResolve(request.get("/api/admin/share/quark-folders", { params: { fid } })).reqToast({
    showSuccess: false,
  });

/** 转存夸克分享资源到自己网盘指定目录（多选逐条转存，结果逐条回传） */
export const adminQuarkSave = (
  shareId: string,
  fids: string[],
  toDirFid: string
): ReqResolveResult<{ results: QuarkSaveItemResult[] }> =>
  reqResolve(
    request.post("/api/admin/share/quark-save", { shareId, fids, toDirFid })
  );
// ============ Excel 导入（.docs/09-28/Excel导入资源功能需求.md） ============



/** Excel 导入预览（解析+洗净+查重统计，不写库） */
export const adminImportExcelPreview = (file: File): Promise<ResponseChain<ExcelImportPreviewData> | null> => {
  const fd = new FormData();
  fd.append("file", file);
  return reqResolve(
    request.post("/api/admin/share/import/excel/preview", fd, { timeout: 120000 }),
  ).reqToast({ showSuccess: false });
};

/** Excel 导入执行（异步任务，进度经 WS share:excel-import:{jobId}:* 推送） */
export const adminImportExcel = (file: File): ReqResolveResult<ExcelImportJobStart> => {
  const fd = new FormData();
  fd.append("file", file);
  return reqResolve(request.post("/api/admin/share/import/excel", fd, { timeout: 120000 }));
};

/** Excel 导入 WS 进度/完成负载 */


