import { message } from "@pkg/ui";
import { useModal } from "@pkg/core";
import { adminGetFilePlayUrl } from "@/api/share";
import { getPlayProgress } from "@/api/playHistory";
import { useAuthStore } from "@/store/auth";
import VideoPlayModal from "./components/VideoPlayModal";

/** 播放流代理基址（2026-10-17 方案 A，视频流量绕开 CF Tunnel）：
 *  生产配 https://play.fight4beauty.com（DNS Only 灰云直连服务器 443 反代 127.0.0.1:30033，
 *  视频大流量不经 CF 边缘/Vercel 中转）；留空 = 相对路径走页面源站（部署前的回滚位） */
const PLAY_PROXY_BASE = ((import.meta as any).env?.VITE_PLAY_PROXY_BASE as string | undefined) ?? "";
const withPlayProxyBase = (path: string) => `${PLAY_PROXY_BASE}${path}`;

// 播放地址预取（2026-10-17 方案 B）：play-url 全链路 10~20s（后端直链缓存命中 1~2s），
// 把请求提前到 hover/按下动作，点播放复用同一 Promise（复用 b65c9601 详情预取模式）。
// 票据 st 5 分钟有效 → 缓存条目 4 分钟过期；失败不缓存负结果，点击时自然重试
const playUrlPrefetch = new Map<string, { at: number; promise: Promise<any> }>();
const PREFETCH_TTL_MS = 4 * 60 * 1000;

const takeFreshPrefetch = (key: string): Promise<any> | null => {
  const hit = playUrlPrefetch.get(key);
  if (!hit) return null;
  if (Date.now() - hit.at > PREFETCH_TTL_MS) {
    playUrlPrefetch.delete(key);
    return null;
  }
  return hit.promise;
};

/**
 * 夸克在线播放 composable（detail 详情页 / work 作品页共用）：
 * 取原画直链播放地址（后端 quark_play_cookie 链路）→ 命令式弹窗播放。
 * 调用方负责权限与平台门控（仅 admin + QUARK 才把回调接进树组件）。
 * 登录用户附带播放记录：打开前查上次进度（seek 恢复），播放中心跳上报（B 站式继续观看）。
 */
export function useQuarkPlay() {
  let playModal: { close?: () => void } | null = null;

  /** hover/pointerdown 预取：提前发起 play-url 请求（同键 TTL 内幂等复用） */
  const prefetchPlayUrl = (shareId: string, fid: string) => {
    const key = `${shareId}:${fid}`;
    const fresh = takeFreshPrefetch(key);
    if (fresh) return fresh;
    const promise = adminGetFilePlayUrl(shareId, fid).catch(() => null);
    playUrlPrefetch.set(key, { at: Date.now(), promise });
    promise.then((res: any) => {
      if (!res?.isSuccess()) playUrlPrefetch.delete(key);
    });
    return promise;
  };

  const openPlayModal = async (
    shareId: string,
    item: { fid: string | null; name: string },
    meta?: { videoTitle?: string; posterPath?: string | null; platform?: string },
  ) => {
    if (!item.fid) {
      message.error("该文件缺少平台文件 ID（树缓存过旧），请先刷新文件树");
      return;
    }
    const prefetched = takeFreshPrefetch(`${shareId}:${item.fid}`);
    if (!prefetched) {
      message.loading({ key: "share-play-url", content: "正在获取播放地址…", duration: 0 });
    }
    try {
      const [res, progress] = await Promise.all([
        prefetched ?? adminGetFilePlayUrl(shareId, item.fid),
        // 登录用户才查进度（未登录接口 401，静默忽略）；进度查询失败不阻塞播放，
        // 静默落 null（无进度=从头播），避免整体 reject 让 loading 永挂 + unhandled rejection
        useAuthStore().userInfo?.id
          ? getPlayProgress(shareId, item.fid).catch(() => null)
          : Promise.resolve(null),
      ]);
      if (!prefetched) message.destroy("share-play-url");
      if (!res?.isSuccess()) return; // 失败 toast 已由 reqToast 统一提示
      const data = res.getData();
      const initialPosition = progress?.data?.position ?? 0;
      playModal = useModal({
        title: "在线播放",
        width: 960,
        // 移动端全屏播放（ui-modal-fullscreen）：窄屏或手机横屏（高度 ≤500 的横屏即手机），
        // 桌面保持 960 常规弹窗
        fullscreen: window.matchMedia("(max-width: 768px), (orientation: landscape) and (max-height: 500px)").matches,
        rootClassName: "admin-video-play-modal",
        content: () => (
          <VideoPlayModal
            directUrl={data.directUrl}
            proxyUrl={withPlayProxyBase(data.proxyUrl)}
            name={data.name}
            resolution={data.resolution}
            initialPosition={initialPosition}
            history={{ shareId, fid: item.fid, videoTitle: meta?.videoTitle, posterPath: meta?.posterPath ?? null, platform: meta?.platform }}
            onClose={() => playModal?.close?.()}
          />
        ),
        actions: () => null,
      });
    } catch (e) {
      // play-url 链路失败（预取缺失时裸请求 reject 等）：销毁 loading 并给用户反馈
      message.destroy("share-play-url");
      message.error((e as Error)?.message || "获取播放地址失败，请稍后再试");
    }
  };

  return { openPlayModal, prefetchPlayUrl };
}
