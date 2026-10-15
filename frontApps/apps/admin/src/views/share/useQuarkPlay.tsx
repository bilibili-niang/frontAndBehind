import { message } from "@pkg/ui";
import { useModal } from "@pkg/core";
import { adminGetFilePlayUrl } from "@/api/share";
import { getPlayProgress } from "@/api/playHistory";
import { useAuthStore } from "@/store/auth";
import VideoPlayModal from "./components/VideoPlayModal";

/**
 * 夸克在线播放 composable（detail 详情页 / work 作品页共用）：
 * 取 m3u8 播放地址（后端 quark_play_cookie 链路）→ 命令式弹窗播放。
 * 调用方负责权限与平台门控（仅 admin + QUARK 才把回调接进树组件）。
 * 登录用户附带播放记录：打开前查上次进度（seek 恢复），播放中心跳上报（B 站式继续观看）。
 */
export function useQuarkPlay() {
  let playModal: { close?: () => void } | null = null;

  const openPlayModal = async (
    shareId: string,
    item: { fid: string | null; name: string },
    meta?: { videoTitle?: string; posterPath?: string | null; platform?: string },
  ) => {
    if (!item.fid) {
      message.error("该文件缺少平台文件 ID（树缓存过旧），请先刷新文件树");
      return;
    }
    message.loading({ key: "share-play-url", content: "正在获取播放地址…", duration: 0 });
    const [res, progress] = await Promise.all([
      adminGetFilePlayUrl(shareId, item.fid),
      // 登录用户才查进度（未登录接口 401，静默忽略）
      useAuthStore().userInfo?.id ? getPlayProgress(shareId, item.fid) : Promise.resolve(null),
    ]);
    message.destroy("share-play-url");
    if (!res?.isSuccess()) return; // 失败 toast 已由 reqToast 统一提示
    const data = res.getData();
    const initialPosition = progress?.data?.position ?? 0;
    playModal = useModal({
      title: "在线播放",
      width: 960,
      rootClassName: "admin-video-play-modal",
      content: () => (
        <VideoPlayModal
          directUrl={data.directUrl}
          proxyUrl={data.proxyUrl}
          name={data.name}
          resolution={data.resolution}
          initialPosition={initialPosition}
          history={{ shareId, fid: item.fid, videoTitle: meta?.videoTitle, posterPath: meta?.posterPath ?? null, platform: meta?.platform }}
          onClose={() => playModal?.close?.()}
        />
      ),
      actions: () => null,
    });
  };

  return { openPlayModal };
}
