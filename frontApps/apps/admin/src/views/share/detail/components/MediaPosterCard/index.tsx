import { computed, defineComponent, PropType, ref, watch } from "vue";
import { Empty, useCardTilt } from "@pkg/ui";
import type { TmdbMeta } from "@/api/share";
import "./index.scss";

const POSTER_BASE_URL = "https://image.tmdb.org/t/p/w500";

// 海报卡：顶排左侧独立卡片，只负责海报展示与兜底；
// hover 交互（3D 倾斜 + 视差 + 回弹）与资源列表卡片共用 useCardTilt
export default defineComponent({
  name: "MediaPosterCard",
  props: {
    tmdbMeta: {
      type: Object as PropType<TmdbMeta | null>,
      required: true,
    },
  },
  setup(props) {
    const posterLoadFailed = ref(false);
    const { cardRef, onHoverEnter, onHoverMove, onHoverLeave } = useCardTilt({
      maxTilt: 6,
      maxShift: 10,
    });

    watch(
      () => props.tmdbMeta?.posterPath,
      () => {
        posterLoadFailed.value = false;
      },
    );

    const posterUrl = computed(() => {
      if (!props.tmdbMeta?.posterPath) return "";
      return `${POSTER_BASE_URL}${props.tmdbMeta.posterPath}`;
    });

    const renderPoster = () => {
      if (!props.tmdbMeta) {
        return <Empty description="正在匹配影视信息" />;
      }

      if (props.tmdbMeta.notFound) {
        return <Empty description="暂未匹配影视信息" />;
      }

      if (!posterUrl.value || posterLoadFailed.value) {
        return <Empty description="暂无影视海报" />;
      }

      return (
        <div class="media-poster-card__frame">
          <img
            src={posterUrl.value}
            alt={`${props.tmdbMeta.title} 海报`}
            onError={() => {
              posterLoadFailed.value = true;
            }}
          />
        </div>
      );
    };

    return () => (
      <aside
        ref={cardRef}
        class="media-poster-card"
        aria-live="polite"
        onMouseenter={onHoverEnter}
        onMousemove={onHoverMove}
        onMouseleave={onHoverLeave}
      >
        {renderPoster()}
      </aside>
    );
  },
});
