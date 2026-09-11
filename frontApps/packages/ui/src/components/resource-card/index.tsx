import { computed, defineComponent, type PropType } from "vue";
import PosterCard from "../poster-card";
import { tmdbImageUrl } from "@pkg/utils";

const PLATFORM_CLASSES: Record<string, string> = {
  ALIYUN: "resource-card--platform-aliyun",
  QUARK: "resource-card--platform-quark",
  BAIDU: "resource-card--platform-baidu",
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

// 资源卡：PosterCard 壳 + 资源信息层（链接状态/平台/标题/收录与浏览）；
// 壳负责卡片视觉、3D 倾斜、背景图与空态，这里只拼装业务内容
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
        /** 扁平海报路径（作品版本行等无 tmdbMeta 的轻量行） */
        posterPath?: string | null;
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
    // FR-3b 已读标记：true 时根节点追加 resource-card--seen（透明度降权），可选 prop 不破坏既有调用
    seen: {
      type: Boolean,
      default: false,
    },
  },
  setup(props) {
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
    // 收录时间语义 = 首次入库时间（createdAt）；updatedAt 会被链接复检等副作用刷新，不能代表收录
    const resourceTime = computed(() => formatResourceTime(props.item.createdAt));
    const posterUrl = computed(() => {
      // 完整列表行带 tmdbMeta，轻量行（作品版本等）带扁平 posterPath，二者取其一
      const posterPath = props.item.tmdbMeta?.posterPath ?? props.item.posterPath;
      return tmdbImageUrl(posterPath);
    });

    return () => (
      <PosterCard
        image={posterUrl.value}
        imageAlt={`${props.item.title} 海报`}
        to={props.to}
        ariaLabel={`查看资源：${props.item.title}`}
        seen={props.seen}
        rootClass={[
          platformClass.value,
          {
            "resource-card--invalid": linkStatus.value === LINK_STATUS.INVALID,
            "resource-card--error": linkStatus.value === LINK_STATUS.ERROR,
          },
        ]}
      >
        {{
          info: () => (
            <>
              <div class="card-info-head">
                <span
                  class={[
                    "resource-card__status",
                    "resource-card__tag",
                    "card-info-status",
                    statusClass.value,
                  ]}
                >
                  {statusLabel.value}
                </span>
                <span class="resource-card__platform resource-card__tag card-info-platform">
                  {platformLabel.value}
                </span>
              </div>
              <h3 class="card-info-title">{props.item.title}</h3>
              <div class="card-info-secondary">
                <div class="card-info-meta">
                  <span>{resourceTime.value}</span>
                  <span>{props.item.viewCount} 次浏览</span>
                </div>
                <div class="card-info-footer">
                  <span class="card-info-action">查看详情</span>
                </div>
              </div>
            </>
          ),
        }}
      </PosterCard>
    );
  },
});
