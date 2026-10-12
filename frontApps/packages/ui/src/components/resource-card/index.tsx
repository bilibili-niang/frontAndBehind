import { computed, defineComponent, type PropType } from "vue";
import PosterCard from "../poster-card";
import { tmdbImageUrl } from "@pkg/utils";
import { LINK_STATUS, PLATFORM_LABELS_CARD as PLATFORM_LABELS } from "@pkg/config";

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

/** 0922 T2.2：字节数人性化（卡片常显资源大小；包内私有，避免反向依赖 app） */
function formatBytes(value: number | null | undefined): string | null {
  if (!value || value < 0) return null;
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return `${(value / 1024 ** index).toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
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
        /** 收录来源（telegram=TG 网盘频道，卡头显示来源徽章） */
        source?: string | null;
        tmdbMeta?: {
          posterPath?: string | null;
          /** 0922 T2.2：评分常显（完整列表行/作品版本行的 tmdbMeta/voteAverage） */
          voteAverage?: number | null;
        } | null;
        /** 0922 T2.2：资源大小常显（完整列表行带 fileTree；作品版本行由接口投影 totalSize 展平到此） */
        fileTree?: { totalSize?: number | null } | null;
        totalSize?: number | null;
      }>,
      required: true,
    },
    to: {
      type: String,
      default: "",
    },
    /** 外部链接（影片详情页版本卡直跳网盘）：有值时优先于 to，点击新标签打开不内部下钻 */
    href: {
      type: String,
      default: "",
    },
    /** 底部动作文案（默认「查看详情」；外链卡传「打开链接」） */
    actionLabel: {
      type: String,
      default: "查看详情",
    },
    /** 展示提取码标签（影片详情页版本卡：不再下钻，提取码直接上卡） */
    showExtractCode: {
      type: Boolean,
      default: false,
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
    // 0922 T2.2：评分/大小常显段（无值不渲染，避免空段占位）
    const ratingLabel = computed(() => {
      const vote = props.item.tmdbMeta?.voteAverage;
      return vote != null && Number(vote) > 0 ? `${Number(vote).toFixed(1)} 分` : null;
    });
    const sizeLabel = computed(
      () => formatBytes(props.item.fileTree?.totalSize ?? props.item.totalSize),
    );
    const hasMetaLine = computed(() => Boolean(ratingLabel.value || sizeLabel.value));

    return () => (
      <PosterCard
        image={posterUrl.value}
        imageAlt={`${props.item.title} 海报`}
        to={props.href ? "" : props.to}
        href={props.href}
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
                {props.item.source === "telegram" && (
                  <span class="resource-card__source resource-card__tag card-info-source">TG 频道</span>
                )}
                {props.showExtractCode && props.item.extractCode && (
                  <span class="resource-card__tag card-info-code">
                    提取码 {props.item.extractCode}
                  </span>
                )}
              </div>
              <h3 class="card-info-title">{props.item.title}</h3>
              {hasMetaLine.value && (
                <div class="card-info-meta-line">
                  {ratingLabel.value && <span>{ratingLabel.value}</span>}
                  {sizeLabel.value && <span>{sizeLabel.value}</span>}
                </div>
              )}
              <div class="card-info-secondary">
                <div class="card-info-meta">
                  <span>{resourceTime.value}</span>
                  <span>{props.item.viewCount} 次浏览</span>
                </div>
                <div class="card-info-footer">
                  <span class="card-info-action">{props.actionLabel}</span>
                </div>
              </div>
            </>
          ),
        }}
      </PosterCard>
    );
  },
});
