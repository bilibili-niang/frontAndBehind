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

      // 直链失败（夸克直链绑定后端会话，浏览器跨会话拉被 403/412）→ 降级到后端流代理重试一次
      let triedProxy = false;
      video.onerror = () => {
        if (triedProxy) {
          error.value = "视频加载失败，请稍后重试";
          return;
        }
        triedProxy = true;
        video.src = props.url;
        void video.play().catch(() => undefined);
      };

      if (props.directUrl) {
        // 直链优先：夸克 CDN 原画直连（流量不过服务器）；失败由 onerror 降级流代理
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
