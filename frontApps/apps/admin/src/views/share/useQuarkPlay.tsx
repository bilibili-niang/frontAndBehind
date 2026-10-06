import { message } from "@pkg/ui";
import { useModal } from "@pkg/core";
import { adminGetFilePlayUrl } from "@/api/share";
import VideoPlayModal from "./components/VideoPlayModal";

/**
 * 夸克在线播放 composable（detail 详情页 / work 作品页共用）：
 * 取 m3u8 播放地址（后端 quark_play_cookie 链路）→ 命令式弹窗播放。
 * 调用方负责权限与平台门控（仅 admin + QUARK 才把回调接进树组件）。
 */
export function useQuarkPlay() {
  let playModal: { close?: () => void } | null = null;

  const openPlayModal = async (shareId: string, item: { fid: string | null; name: string }) => {
    if (!item.fid) {
      message.error("该文件缺少平台文件 ID（树缓存过旧），请先刷新文件树");
      return;
    }
    message.loading({ key: "share-play-url", content: "正在获取播放地址…", duration: 0 });
    const res = await adminGetFilePlayUrl(shareId, item.fid);
    message.destroy("share-play-url");
    if (!res?.isSuccess()) return; // 失败 toast 已由 reqToast 统一提示
    const data = res.getData();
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
          onClose={() => playModal?.close?.()}
        />
      ),
      actions: () => null,
    });
  };

  return { openPlayModal };
}
