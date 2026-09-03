import { computed, defineComponent, PropType, ref, watch } from "vue";
import { Card, Empty, Tag } from "@pkg/ui";
import type { TmdbMeta } from "@/api/share";
import "./index.scss";

const POSTER_BASE_URL = "https://image.tmdb.org/t/p/w500";

export default defineComponent({
  name: "MediaMetaCard",
  props: {
    tmdbMeta: {
      type: Object as PropType<TmdbMeta | null>,
      required: true,
    },
  },
  setup(props) {
    const posterLoadFailed = ref(false);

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

    const releaseLabel = computed(() => {
      if (props.tmdbMeta?.year) return String(props.tmdbMeta.year);
      if (props.tmdbMeta?.releaseDate) return props.tmdbMeta.releaseDate;
      return "上映日期未知";
    });

    const mediaTypeLabel = computed(() => {
      if (!props.tmdbMeta) return "影视信息";
      return props.tmdbMeta.mediaType === "tv" ? "剧集" : "电影";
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
        <img
          src={posterUrl.value}
          alt={`${props.tmdbMeta.title} 海报`}
          onError={() => {
            posterLoadFailed.value = true;
          }}
        />
      );
    };

    return () => (
      <Card class="media-meta-card">
        <div class="media-meta-card__poster" aria-live="polite">
          {renderPoster()}
        </div>
        <div class="media-meta-card__content">
          <div class="media-meta-card__heading">
            <span>影视信息</span>
            <Tag color="red">TMDB</Tag>
          </div>
          {props.tmdbMeta && !props.tmdbMeta.notFound ? (
            <>
              <div class="media-meta-card__title-block">
                <h2>{props.tmdbMeta.title}</h2>
                {props.tmdbMeta.originalTitle && (
                  <p>{props.tmdbMeta.originalTitle}</p>
                )}
              </div>
              <div class="media-meta-card__meta" aria-label="影片元数据">
                <Tag color="red">{releaseLabel.value}</Tag>
                <Tag color="blue">{mediaTypeLabel.value}</Tag>
                {props.tmdbMeta.voteAverage !== null && (
                  <Tag color="orange">
                    评分 {props.tmdbMeta.voteAverage.toFixed(1)}
                  </Tag>
                )}
              </div>
              {props.tmdbMeta.genres.length > 0 && (
                <div class="media-meta-card__genres" aria-label="影片类型">
                  {props.tmdbMeta.genres.map((genre) => (
                    <Tag key={genre}>{genre}</Tag>
                  ))}
                </div>
              )}
              {props.tmdbMeta.overview && (
                <p class="media-meta-card__overview">{props.tmdbMeta.overview}</p>
              )}
            </>
          ) : (
            <div class="media-meta-card__empty-content">
              <p>{props.tmdbMeta?.notFound ? "暂无匹配结果" : "等待影视资料"}</p>
            </div>
          )}
        </div>
      </Card>
    );
  },
});
