/**
 * Share API — itemManage.ts（2026-10-22 拆分自 index.ts，调用方经 index.ts re-export 零改动）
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
import type {
  ShareItemAdminRow,
  ShareItemAdminDetail,
  ShareItemAdminListParams,
  ShareItemAdminListData,
  ShareItemAdminUpdateInput,
} from "./types";
// ============ 条目管理（share_item 内容条目，后台管理） ============
// 注意：本节函数走 request 实例的「直接调用签名」request(url, config)——
// declare module 已把该签名增强为返回 ResponseData<T>（可赋给 reqResolve 入参 ApiResponse<T>）；
// 而 request.get(...) 的泛型默认返回 AxiosResponse，与 reqResolve 入参类型不符（全文件存量噪音）。
// 新函数返回类型用 ReqResolveResult / ResponseChain 精确标注，调用方 res.isSuccess()/getData()/reqToast 均有类型。
// 挂了 .reqToast 的函数在失败时 toast 后端 msg 并 resolve 为 null；未挂的（更新/合并）由调用方 catch 展示后端 msg。

/** 条目管理列表行（后台） */

/** 条目-资源关联边（成员资源） */

/** 条目详情（列表行 + 成员资源边） */

/** 条目管理列表查询入参 */

/** 条目管理列表返回（后端裸分页结构） */

/** 条目编辑入参（全字段选填，仅传需要修改的；genres 传数组） */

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

