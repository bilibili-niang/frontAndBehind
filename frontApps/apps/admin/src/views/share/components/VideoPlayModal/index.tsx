import { defineComponent, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
// artplayer 5.x 起样式内置于 JS（包 exports 无 css 文件），无需单独引入样式
import Artplayer from "artplayer";
import { reportPlayProgress } from "@/api/playHistory";
import "./index.scss";

/**
 * 在线播放器弹窗体（2026-10-17 方案C：artplayer 播放器升级，替代裸 video）
 * 直链优先（夸克 CDN 原画 mp4 直连）→ 失败降级后端流代理（一次）；
 * 倍速 / 画中画 / 剖面设置 / 空格与方向键快捷键 / 内建 loading；
 * 播放记录平移：15s 心跳上报 + 关闭/卸载终报 + 上次进度 seek 恢复（B 站式继续观看）。
 */
export default defineComponent({
  name: "VideoPlayModal",
  props: {
    /** 夸克 CDN 原画直链（优先直连，流量不过服务器） */
    directUrl: { type: String, required: true },
    /** 后端流代理端点（直连失败时 onError 降级用） */
    proxyUrl: { type: String, required: true },
    name: { type: String, required: true },
    resolution: { type: String as PropType<string | null>, default: null },
    onClose: { type: Function as PropType<() => void>, required: true },
    /** 播放记录（登录用户才有）：传入即启用心跳上报与进度恢复 */
    history: { type: Object as PropType<{ shareId: string; fid: string; videoTitle?: string; posterPath?: string | null; platform?: string } | null>, default: null },
    /** 上次观看秒数（>0 时打开即 seek 恢复） */
    initialPosition: { type: Number, default: 0 },
  },
  setup(props) {
    const containerRef = ref<HTMLDivElement | null>(null);
    const error = ref("");
    let art: Artplayer | null = null;
    let usingProxy = false;
    let seekRestored = false;

    // ---- 播放记录（B 站式）：心跳节流上报 + 关闭/卸载终报 + 上次进度 seek 恢复 ----
    const hist = props.history;
    let lastSentAt = 0;
    const reportNow = (video: HTMLVideoElement) => {
      if (!hist || !Number.isFinite(video.currentTime) || video.currentTime < 1) return;
      lastSentAt = Date.now();
      void reportPlayProgress({
        shareId: hist.shareId,
        fid: hist.fid,
        videoTitle: hist.videoTitle,
        fileName: props.name,
        posterPath: hist.posterPath ?? null,
        platform: hist.platform,
        duration: Number.isFinite(video.duration) ? Math.floor(video.duration) : null,
        position: Math.floor(video.currentTime),
      });
    };
    const onTimeUpdate = (video: HTMLVideoElement) => {
      // 15s 心跳节流；快进/结尾附近也收口
      if (Date.now() - lastSentAt < 15_000) return;
      lastSentAt = Date.now();
      reportNow(video);
    };

    onMounted(() => {
      if (!containerRef.value) return;
      art = new Artplayer({
        container: containerRef.value,
        url: props.directUrl,
        autoplay: true,
        setting: true,
        playbackRate: true,
        aspectRatio: true,
        fullscreen: true,
        fullscreenWeb: true,
        pip: true,
        miniProgressBar: true,
        hotkey: true,
        preload: "metadata",
        backgroundColor: "#000",
        moreVideoAttr: {
          playsInline: true,
          // 夸克 CDN 校验 Referer：本地 referer 会 403，必须 no-referrer
          referrerPolicy: "no-referrer",
        },
      });

      const video = art.video;

      console.info(
        `[夸克播放诊断] 直链（复制到新标签打开 = 决定性测试）: ${props.directUrl} | referrerPolicy=${video.referrerPolicy}`,
      );

      // 上次进度 seek 恢复（片头附近不恢复；直连→代理降级会二次触发 loadeddata，只恢复一次）
      art.on("video:loadeddata", () => {
        if (seekRestored) return;
        seekRestored = true;
        if (props.initialPosition && props.initialPosition > 30) {
          art!.currentTime = props.initialPosition;
          import("@pkg/ui").then(({ message }) =>
            message.info("已恢复到上次观看进度"),
          );
        }
      });

      // 直连失败（未登录夸克 412 / 直链过期）→ 降级后端流代理重试一次；
      // 代理也失败 → 销毁播放器展示错误层
      art.on("video:error", () => {
        const code = video.error?.code ?? 0;
        console.warn(`[夸克播放诊断] video error: code=${code}`);
        if (!usingProxy) {
          usingProxy = true;
          console.warn("[夸克播放诊断] 直连失败，降级到后端流代理");
          void art?.switchUrl(props.proxyUrl).catch(() => undefined);
          return;
        }
        art?.destroy(false);
        art = null;
        error.value = `视频加载失败（错误码 ${code}），请稍后重试`;
      });

      art.on("video:timeupdate", () => onTimeUpdate(video));
      art.on("video:pause", () => reportNow(video));
    });

    onBeforeUnmount(() => {
      // 关闭弹窗/卸载终报（播放记录收口）
      const video = art?.video;
      if (video && hist) reportNow(video);
      art?.destroy(false);
      art = null;
    });

    return () => (
      <div class="video-play-modal">
        {error.value ? (
          <div class="video-play-modal__error" role="alert">
            {error.value}
          </div>
        ) : (
          <div ref={containerRef} class="video-play-modal__player" />
        )}
        <div class="video-play-modal__meta">
          <span class="video-play-modal__name" title={props.name}>
            {props.name}
          </span>
          {props.resolution && <span class="video-play-modal__resolution">{props.resolution}</span>}
        </div>
      </div>
    );
  },
});
