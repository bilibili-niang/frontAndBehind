import { computed, defineComponent, PropType } from "vue";
import { RouterLink } from "vue-router";
import { Tag } from "@pkg/ui";
import { LINK_STATUS, LINK_STATUS_LABEL, PLATFORM_LABELS } from "@/constants/share";
import "./index.scss";

const PLATFORM_CLASSES: Record<string, string> = {
  ALIYUN: "share-card--platform-aliyun",
  QUARK: "share-card--platform-quark",
  BAIDU: "share-card--platform-baidu",
  XUNLEI: "share-card--platform-xunlei",
  PAN_115: "share-card--platform-pan115",
  LANZOU: "share-card--platform-lanzou",
  PAN_123: "share-card--platform-pan123",
  ONEDRIVE: "share-card--platform-onedrive",
  GOOGLE: "share-card--platform-google",
  OTHER: "share-card--platform-other",
};

const LINK_STATUS_CLASSES: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: "share-card__status--unchecked",
  [LINK_STATUS.VALID]: "share-card__status--valid",
  [LINK_STATUS.INVALID]: "share-card__status--invalid",
  [LINK_STATUS.ERROR]: "share-card__status--error",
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
  name: "ShareCard",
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
    const platformClass = computed(
      () =>
        PLATFORM_CLASSES[props.item.platform] || "share-card--platform-other",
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
        "share-card__status--unchecked",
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

    return () => (
      <RouterLink
        class={[
          "share-card",
          platformClass.value,
          {
            "share-card--invalid": linkStatus.value === LINK_STATUS.INVALID,
            "share-card--error": linkStatus.value === LINK_STATUS.ERROR,
          },
        ]}
        to={props.to}
        aria-label={`查看资源：${props.item.title}`}
      >
        <div class="share-card__cover">
          {posterUrl.value ? (
            <>
              <img
                class="share-card__poster"
                src={posterUrl.value}
                alt={`${props.item.title} 海报`}
                loading="lazy"
                onError={(event) => {
                  event.currentTarget.classList.add(
                    "share-card__poster--failed",
                  );
                }}
              />
              {/*<div
                class="share-card__cover-placeholder share-card__cover-placeholder--fallback"
                aria-hidden="true"
              >
                <span class="share-card__cover-platform-name">
                  {platformLabel.value}
                </span>
                <span class="share-card__cover-caption">资源链接</span>
              </div>*/}
            </>
          ) : (
            <div class="share-card__cover-placeholder" aria-hidden="true" />
          )}
          <div class="share-card__cover-overlay" aria-hidden="true" />
        </div>
        <div class="share-card__content">
          <div class="share-card__badges">
            <Tag class={`share-card__status ${statusClass.value}`}>
              {statusLabel.value}
            </Tag>
            <Tag class="share-card__platform">{platformLabel.value}</Tag>
          </div>
          <h3 class="share-card__title">{props.item.title}</h3>
          <div class="share-card__meta">
            <span>{resourceTime.value}</span>
            <span>{props.item.viewCount} 次浏览</span>
          </div>
          <div class="share-card__footer">
            <span class="share-card__action">
              查看详情 <span aria-hidden="true">→</span>
            </span>
          </div>
        </div>
      </RouterLink>
    );
  },
});
