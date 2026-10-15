import { defineComponent, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
import { reportPlayProgress } from "@/api/playHistory";
import "./index.scss";

/**
 * 在线播放器弹窗体（m3u8 → hls.js 惰性加载；直链 → 原生 video）
 * 夸克 CDN CORS 回显 Origin，浏览器直拉流，不经后端代理。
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
    const videoRef = ref<HTMLVideoElement | null>(null);
    const error = ref("");
    let hls: import("hls.js").default | null = null;

    // ---- 播放记录（B 站式）：心跳节流上报 + 关闭/卸载终报 + 上次进度 seek 恢复 ----
    const hist = props.history;
    const lastReported = ref(0);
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

    onMounted(async () => {
      const video = videoRef.value;
      if (!video) return;
      // 夸克 CDN 原画直链：浏览器登录夸克时自动携带 .quark.cn 凭据直连（流量不过服务器）；
      // referrerpolicy=no-referrer 必须——CDN 校验 Referer，本地 referer 会 403
      video.referrerPolicy = "no-referrer";
      let usingProxy = false;
      video.src = props.directUrl;

      // ---- 播放诊断输出（定位直链拉流失败层）----
      const ERROR_CODE_MAP: Record<number, string> = {
        1: "MEDIA_ERR_ABORTED（加载被中止）",
        2: "MEDIA_ERR_NETWORK（网络错误）",
        3: "MEDIA_ERR_DECODE（解码失败，容器/编码不支持）",
        4: "MEDIA_ERR_SRC_NOT_SUPPORTED（源不可达或格式不支持——多为 HTTP 4xx/5xx）",
      };
      console.group("%c[夸克播放诊断]", "color:#e8b339;font-weight:bold;font-size:13px");
      console.log("直链 URL（复制到新标签打开 = 决定性测试：能直接播放 → 问题在 video 请求形态；显示夸克错误 JSON → 直链/会话失效）:");
      console.log(props.directUrl);
      console.log("referrerPolicy:", video.referrerPolicy, "| 页面 meta referrer:", document.querySelector('meta[name="referrer"]')?.getAttribute("content") ?? "(无)");
      console.log("提示: 打开 DevTools → Network 面板 → 找到该直链的请求 → 看状态码与是否携带 Cookie 请求头");
      console.groupEnd();
      video.onerror = () => {
        const code = video.error?.code ?? 0;
        console.error(`[夸克播放诊断] video error: code=${code} (${ERROR_CODE_MAP[code] ?? "未知"}), detail:`, video.error?.message);
        // 直连失败（未登录夸克 412 / 直链过期）→ 降级后端流代理重试一次
        if (!usingProxy) {
          usingProxy = true;
          console.warn("[夸克播放诊断] 直连失败，降级到后端流代理");
          video.src = props.proxyUrl;
          void video.play().catch(() => undefined);
          return;
        }
        error.value = `视频加载失败（错误码 ${code}：${ERROR_CODE_MAP[code] ?? "未知"}）`;
      };
      video.onloadeddata = () => {
        console.log(`[夸克播放诊断] 视频加载成功 ${video.videoWidth}x${video.videoHeight}`);
        // 上次进度 seek 恢复（片头/片尾附近不恢复）
        if (props.initialPosition && props.initialPosition > 30) {
          video.currentTime = props.initialPosition;
          import("@pkg/ui").then(({ message }) =>
            message.info("已恢复到上次观看进度"),
          );
        }
      };
      video.addEventListener("timeupdate", () => onTimeUpdate(video));
      video.addEventListener("pause", () => reportNow(video));
      void video.play().catch((e) => console.warn("[夸克播放诊断] play() 被拒绝:", String(e).slice(0, 100)));
    });

    onBeforeUnmount(() => {
      // 关闭弹窗/卸载终报（播放记录收口）
      const video = videoRef.value;
      if (video && hist) reportNow(video);
      hls?.destroy();
      hls = null;
    });

    return () => (
      <div class="video-play-modal">
        {error.value ? (
          <div class="video-play-modal__error" role="alert">
            {error.value}
          </div>
        ) : (
          <video ref={videoRef} class="video-play-modal__video" controls playsinline />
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
