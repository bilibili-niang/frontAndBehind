import { computed, defineComponent, onMounted, onUnmounted, ref, type PropType } from "vue";
import { RouterLink } from "vue-router";
import "./index.scss";

const PLATFORM_CLASSES: Record<string, string> = {
  ALIYUN: "resource-card--platform-aliyun",
  QUARK: "resource-card--platform-quark",
  BAIDU: "resource-card--platform-baidu",
  XUNLEI: "resource-card--platform-xunlei",
  PAN_115: "resource-card--platform-pan115",
  LANZOU: "resource-card--platform-lanzou",
  PAN_123: "resource-card--platform-pan123",
  ONEDRIVE: "resource-card--platform-onedrive",
  GOOGLE: "resource-card--platform-google",
  OTHER: "resource-card--platform-other",
};

const PLATFORM_LABELS: Record<string, string> = {
  ALIYUN: "阿里云盘",
  QUARK: "夸克",
  BAIDU: "百度网盘",
  XUNLEI: "迅雷",
  PAN_115: "115",
  LANZOU: "蓝奏云",
  PAN_123: "123 盘",
  ONEDRIVE: "OneDrive",
  GOOGLE: "GDrive",
  OTHER: "其他",
};

const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3,
} as const;

const LINK_STATUS_CLASSES: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: "resource-card__status--unchecked",
  [LINK_STATUS.VALID]: "resource-card__status--valid",
  [LINK_STATUS.INVALID]: "resource-card__status--invalid",
  [LINK_STATUS.ERROR]: "resource-card__status--error",
};

const LINK_STATUS_LABELS: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: "待检测",
  [LINK_STATUS.VALID]: "链接有效",
  [LINK_STATUS.INVALID]: "链接已失效",
  [LINK_STATUS.ERROR]: "检测异常",
};

function formatResourceTime(value?: string): string {
  if (!value) return "最近收录";

  const time = new Date(value);
  if (Number.isNaN(time.getTime())) return "最近收录";

  const days = Math.max(
    0,
    Math.floor((Date.now() - time.getTime()) / 86400000),
  );
  if (days === 0) return "今日收录";
  if (days < 30) return `${days} 天前收录`;
  return `${time.getFullYear()}-${String(time.getMonth() + 1).padStart(2, "0")}`;
}

export default defineComponent({
  name: "ResourceCard",
  props: {
    item: {
      type: Object as PropType<{
        id: string;
        title: string;
        platform: string;
        viewCount: number;
        extractCode?: string | null;
        createdAt?: string;
        updatedAt?: string;
        linkStatus?: number;
        tmdbMeta?: {
          posterPath?: string | null;
        } | null;
      }>,
      required: true,
    },
    to: {
      type: String,
      required: true,
    },
  },
  setup(props) {
    const cardRef = ref<HTMLDivElement | null>(null);
    const width = ref(0);
    const height = ref(0);
    const mouseX = ref(0);
    const mouseY = ref(0);
    const isHovering = ref(false);
    const mouseLeaveDelay = ref<ReturnType<typeof setTimeout> | null>(null);

    const platformClass = computed(
      () =>
        PLATFORM_CLASSES[props.item.platform] || "resource-card--platform-other",
    );
    const platformLabel = computed(
      () => PLATFORM_LABELS[props.item.platform] || props.item.platform,
    );
    const linkStatus = computed(
      () => props.item.linkStatus ?? LINK_STATUS.UNCHECKED,
    );
    const statusClass = computed(
      () =>
        LINK_STATUS_CLASSES[linkStatus.value] ||
        "resource-card__status--unchecked",
    );
    const statusLabel = computed(
      () => LINK_STATUS_LABELS[linkStatus.value] || "待检测",
    );
    const resourceTime = computed(() =>
      formatResourceTime(props.item.updatedAt || props.item.createdAt),
    );
    const posterUrl = computed(() => {
      const posterPath = props.item.tmdbMeta?.posterPath;
      return posterPath ? `https://image.tmdb.org/t/p/w500${posterPath}` : null;
    });

    const mousePX = computed(() => {
      if (width.value === 0) return 0;
      return mouseX.value / (width.value / 2);
    });

    const mousePY = computed(() => {
      if (height.value === 0) return 0;
      return mouseY.value / (height.value / 2);
    });

    const cardStyle = computed(() => {
      const rY = mousePX.value * 30;
      const rX = mousePY.value * -30;
      return {
        transform: `rotateY(${rY}deg) rotateX(${rX}deg)`,
      };
    });

    const cardBgTransform = computed(() => {
      const tX = mousePX.value * -40;
      const tY = mousePY.value * -40;
      return {
        transform: `translateX(${tX}px) translateY(${tY}px)`,
      };
    });

    const cardBgImage = computed(() => {
      if (!posterUrl.value) return {};
      return {
        backgroundImage: `url(${posterUrl.value})`,
      };
    });

    const handleMouseMove = (event: MouseEvent) => {
      if (!cardRef.value) return;
      const rect = cardRef.value.getBoundingClientRect();
      mouseX.value = event.clientX - rect.left - width.value / 2;
      mouseY.value = event.clientY - rect.top - height.value / 2;
    };

    const handleMouseEnter = () => {
      isHovering.value = true;
      if (mouseLeaveDelay.value) {
        clearTimeout(mouseLeaveDelay.value);
        mouseLeaveDelay.value = null;
      }
    };

    const handleMouseLeave = () => {
      isHovering.value = false;
      if (mouseLeaveDelay.value) {
        clearTimeout(mouseLeaveDelay.value);
        mouseLeaveDelay.value = null;
      }
      mouseX.value = 0;
      mouseY.value = 0;
    };

    onMounted(() => {
      if (cardRef.value) {
        width.value = cardRef.value.offsetWidth;
        height.value = cardRef.value.offsetHeight;
      }
    });

    onUnmounted(() => {
      if (mouseLeaveDelay.value) {
        clearTimeout(mouseLeaveDelay.value);
      }
    });

    return () => (
      <RouterLink
        class={[
          "card-wrap",
          platformClass.value,
          {
            "resource-card--invalid": linkStatus.value === LINK_STATUS.INVALID,
            "resource-card--error": linkStatus.value === LINK_STATUS.ERROR,
          },
        ]}
        to={props.to}
        aria-label={`查看资源：${props.item.title}`}
        onMousemove={handleMouseMove}
        onMouseenter={handleMouseEnter}
        onMouseleave={handleMouseLeave}
      >
        <div
          ref={cardRef}
          class="card"
          style={cardStyle.value}
        >
          <div
            class={["card-bg", { "card-bg--no-image": !posterUrl.value }]}
            style={[cardBgTransform.value, cardBgImage.value]}
          />
          <div class="card-info">
            <div class="card-info-badges">
              <span
                class={[
                  "resource-card__status",
                  "resource-card__tag",
                  statusClass.value,
                ]}
              >
                {statusLabel.value}
              </span>
              <span class="resource-card__platform resource-card__tag">
                {platformLabel.value}
              </span>
            </div>
            <h3 class="card-info-title">{props.item.title}</h3>
            <div class="card-info-meta">
              <span>{resourceTime.value}</span>
              <span>{props.item.viewCount} 次浏览</span>
            </div>
            <div class="card-info-footer">
              <span class="card-info-action">
                查看详情 <span aria-hidden="true">→</span>
              </span>
            </div>
          </div>
        </div>
      </RouterLink>
    );
  },
});
