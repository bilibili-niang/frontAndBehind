import { computed, defineComponent, PropType } from "vue";
import { Tag } from "@pkg/ui";
import type { TmdbMeta } from "@/api/share";
import "./index.scss";

// 影片信息：纯内容区块（标题/标签/简介），卡片壳与"影片信息"标题由页面组装
export default defineComponent({
  name: "MediaMetaCard",
  props: {
    tmdbMeta: {
      type: Object as PropType<TmdbMeta | null>,
      required: true,
    },
  },
  setup(props) {
    const releaseLabel = computed(() => {
      if (props.tmdbMeta?.year) return String(props.tmdbMeta.year);
      if (props.tmdbMeta?.releaseDate) return props.tmdbMeta.releaseDate;
      return "年份未知";
    });

    const mediaTypeLabel = computed(() => {
      return props.tmdbMeta?.mediaType === "tv" ? "剧集" : "电影";
    });

    const sourceLabel = computed(() => {
      if (props.tmdbMeta?.source === "bangumi") return "Bangumi";
      if (props.tmdbMeta?.source === "anilist") return "AniList";
      if (props.tmdbMeta?.source === "custom") return "自定义";
      return "TMDB";
    });

    return () => (
      <div class="media-meta-card">
        {props.tmdbMeta && !props.tmdbMeta.notFound ? (
          <>
            <div class="media-meta-card__title-block">
              <h2>{props.tmdbMeta.title}</h2>
              {props.tmdbMeta.originalTitle && (
                <p>{props.tmdbMeta.originalTitle}</p>
              )}
            </div>
            <div class="media-meta-card__meta" aria-label="影片元数据">
              <Tag>{releaseLabel.value}</Tag>
              <Tag>{mediaTypeLabel.value}</Tag>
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
            <p class="media-meta-card__source">影视资料来自 {sourceLabel.value}</p>
          </>
        ) : (
          <div class="media-meta-card__empty-content">
            <p>
              {props.tmdbMeta?.notFound
                ? "暂无匹配的影视信息"
                : "正在匹配影视资料"}
            </p>
          </div>
        )}
      </div>
    );
  },
});
