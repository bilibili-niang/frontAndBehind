/**
 * 播放记录 API（2026-10-15，全部登录态；未登录调用方不触发）
 */
import request from "./request";

// request 泛型 T 即响应 data 形状（拦截器已解一层 envelope，见 @/api/request）
export interface PlayHistoryRow {
  id: string;
  shareId: string;
  fid: string;
  videoTitle: string;
  fileName: string;
  posterPath: string | null;
  platform: string;
  duration: number | null;
  position: number;
  updatedAt: string;
}

export interface PlayReportPayload {
  shareId: string;
  fid: string;
  videoTitle?: string;
  fileName?: string;
  posterPath?: string | null;
  platform?: string;
  duration?: number | null;
  position: number;
}

/** 心跳/终报 upsert（静默，不打断播放） */
export const reportPlayProgress = (data: PlayReportPayload) =>
  request<{ id: string }>({
    url: "/api/play-history/report",
    method: "post",
    data,
    ignoreLogin: true,
  });

/** 恢复进度查询（播放器打开时 seek 依据） */
export const getPlayProgress = (shareId: string, fid: string) =>
  request<{ position: number; duration: number | null } | null>({
    url: "/api/play-history/progress",
    method: "get",
    params: { shareId, fid },
    ignoreLogin: true,
  });

/** 历史页分页（updatedAt 倒序） */
export const listPlayHistory = (params: { current?: number; size?: number }) =>
  request<{ records: PlayHistoryRow[]; total: number; current: number; size: number }>({
    url: "/api/play-history/list",
    method: "get",
    params,
    ignoreLogin: true,
  });

/** 删除单条 */
export const removePlayHistory = (id: string) =>
  request<boolean>({
    url: `/api/play-history/${id}`,
    method: "delete",
    ignoreLogin: true,
  });

/** 清空全部 */
export const clearPlayHistory = () =>
  request<number>({
    url: "/api/play-history",
    method: "delete",
    ignoreLogin: true,
  });
