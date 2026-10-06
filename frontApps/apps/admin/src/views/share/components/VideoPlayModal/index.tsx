import { defineComponent, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
import "./index.scss";

/**
 * 在线播放器弹窗体（m3u8 → hls.js 惰性加载；直链 → 原生 video）
 * 夸克 CDN CORS 回显 Origin，浏览器直拉流，不经后端代理。
 */
export default defineComponent({
  name: "VideoPlayModal",
  props: {
    /** 夸克 CDN 原画直链（浏览器登录夸克时自动携带凭据直连，流量不过服务器） */
    url: { type: String, required: true },
    name: { type: String, required: true },
    resolution: { type: String as PropType<string | null>, default: null },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const videoRef = ref<HTMLVideoElement | null>(null);
    const error = ref("");
    let hls: import("hls.js").default | null = null;

    onMounted(async () => {
      const video = videoRef.value;
      if (!video) return;
      // 夸克 CDN 原画直链：浏览器登录夸克时自动携带 .quark.cn 凭据直连（流量不过服务器）；
      // referrerpolicy=no-referrer 必须——CDN 校验 Referer，本地 referer 会 403
      video.referrerPolicy = "no-referrer";
      video.src = props.url;
      video.onerror = () => {
        error.value = "视频加载失败（需浏览器登录夸克网页版，或稍后重试）";
      };
      void video.play().catch(() => undefined);
    });

    onBeforeUnmount(() => {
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
