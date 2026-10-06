import { defineComponent, onBeforeUnmount, onMounted, ref, type PropType } from "vue";
import "./index.scss";

/**
 * 在线播放器弹窗体（m3u8 → hls.js 惰性加载；直链 → 原生 video）
 * 夸克 CDN CORS 回显 Origin，浏览器直拉流，不经后端代理。
 */
export default defineComponent({
  name: "VideoPlayModal",
  props: {
    url: { type: String, required: true },
    /** 夸克 CDN 原画直链（优先直连，流量不过服务器；失败自动降级到 url 流代理） */
    directUrl: { type: String, default: "" },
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

      // 直链播放失败（未登录夸克 412 / 直链过期）→ 降级到后端流代理重试一次
      const fallbackToProxy = () => {
        video.onerror = null;
        if (!props.directUrl || props.url.startsWith("/api/")) {
          error.value = "视频加载失败（需浏览器登录夸克网页版，或稍后重试）";
          return;
        }
        video.referrerPolicy = "no-referrer";
        video.src = props.url;
        void video.play().catch(() => undefined);
      };
      video.onerror = fallbackToProxy;

      if (props.directUrl) {
        // 直链优先：浏览器登录过夸克时 video 自动携带 .quark.cn cookie 直连 CDN（流量不过服务器）；
        // referrerpolicy=no-referrer 必须——CDN 校验 Referer，本地 referer 会 403
        video.referrerPolicy = "no-referrer";
        video.src = props.directUrl;
      } else if (props.url.split("?")[0].endsWith(".m3u8")) {
        const { default: Hls } = await import("hls.js");
        if (!Hls.isSupported()) {
          error.value = "当前浏览器不支持 HLS 播放";
          return;
        }
        hls = new Hls();
        hls.loadSource(props.url);
        hls.attachMedia(video);
        hls.on(Hls.Events.ERROR, (_evt, data) => {
          if (data.fatal) error.value = `视频流加载失败（${data.details}）`;
        });
      } else {
        video.src = props.url;
      }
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
