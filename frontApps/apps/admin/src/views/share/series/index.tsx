/**
 * Share Series - 系列页（作品 = 影片集合，三级模型 P2）
 * 需求：.docs/09-16/资源影片作品三级模型需求.md §5.1
 * 结构：上排系列头（海报/名称/统计），下排影片卡网格（同 tmdbId 季折叠），
 * 点击影片卡进作品页（/share/work/:tmdbId，D2 合并页语义）。
 * 板报风与 share/work 同语言：primary 只归装饰线与主操作。
 */
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty } from "@pkg/ui";
import { getSeries, type SeriesDetail } from "@/api/share";
import { tmdbImageUrl } from "@pkg/utils";
import LandingHeader from "@/components/landing/LandingHeader";
import { formatSeasonCoverage } from "../seasons";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "系列详情",
  hideInMenu: true,
  requiresAuth: false,
  purePage: true,
};

// legacy 标注（0925 梳理 P2-9）：share_series 三级模型已停写，数据按需求保留；
// 新内容入口 = 首页影片卡（item 聚合），本页仅对历史直链可达
export const SERIES_LEGACY_NOTICE = "系列功能已由影片聚合（条目）替代，本页为历史数据保留视图";

export default defineComponent({
  name: "ShareSeries",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const seriesId = computed(() => String(route.params.seriesId || ""));
    const loading = ref(true);
    const notFound = ref(false);
    const series = ref<SeriesDetail | null>(null);

    const loadSeries = async () => {
      if (!seriesId.value) {
        loading.value = false;
        notFound.value = true;
        return;
      }
      loading.value = true;
      notFound.value = false;
      try {
        const res = await getSeries(seriesId.value);
        if (res?.isSuccess()) {
          series.value = res.getData();
          notFound.value = !series.value?.films?.length;
        } else {
          notFound.value = true;
        }
      } catch {
        notFound.value = true;
      } finally {
        loading.value = false;
      }
    };

    onMounted(() => {
      void loadSeries();
    });
    watch(seriesId, () => {
      void loadSeries();
    });

    const posterUrl = computed(() => tmdbImageUrl(series.value?.poster) ?? "");
    const filmCount = computed(() => series.value?.films?.length ?? 0);
    const versionCount = computed(
      () => series.value?.films?.reduce((sum, f) => sum + (f.onlineVersionCount ?? 0), 0) ?? 0,
    );

    const goBack = () => {
      if (window.history.length > 1) router.back();
      else void router.push("/share/home");
    };

    const goFilm = (tmdbId: number) => {
      void router.push(`/share/work/${tmdbId}`);
    };

    /** 影片卡海报：film.posterPath 为 TMDB 相对路径，走代理拼接；无图占位 */
    const filmPoster = (path: string | null) => tmdbImageUrl(path) ?? "";

    return () => {
      if (loading.value) {
        return (
          <div class="share-series">
            <LandingHeader />
            <main class="share-series__main">
              <div class="share-series__skeleton" aria-hidden="true">
                <div class="share-series__skeleton-bar share-series__skeleton-bar--back" />
                <div class="share-series__skeleton-bar share-series__skeleton-bar--title" />
                <div class="share-series__skeleton-card" />
                <div class="share-series__skeleton-card" />
              </div>
            </main>
          </div>
        );
      }

      if (notFound.value || !series.value) {
        return (
          <div class="share-series">
            <LandingHeader />
            <div class="share-series__empty">
              <Empty description="系列不存在或暂无影片">
                <Button type="primary" onClick={() => void router.push("/share/home")}>
                  返回资源广场
                </Button>
              </Empty>
            </div>
          </div>
        );
      }

      return (
        <div class="share-series">
          <LandingHeader />
          <main class="share-series__main">
            <div class="share-series__legacy">{SERIES_LEGACY_NOTICE}</div>
            <header class="share-series__header">
              <Button class="share-series__back" onClick={goBack}>
                返回
              </Button>
              <div class="share-series__head-row">
                <aside class="share-series__poster">
                  {posterUrl.value ? (
                    <img src={posterUrl.value} alt={`${series.value.name} 海报`} loading="lazy" />
                  ) : (
                    <span class="share-series__poster-empty" aria-hidden="true">
                      暂无海报
                    </span>
                  )}
                </aside>
                <div class="share-series__head-info">
                  <h1 class="share-series__title">{series.value.name}</h1>
                  <p class="share-series__meta-row">
                    <span>{filmCount.value} 部影片</span>
                    <span>{versionCount.value} 个资源版本</span>
                    {series.value.source === "manual" && <span>人工归组</span>}
                  </p>
                  {series.value.overview ? (
                    <p class="share-series__overview">{series.value.overview}</p>
                  ) : null}
                </div>
              </div>
            </header>

            <section class="share-series__films">
              <h2 class="share-series__section-title">
                <span class="share-series__section-mark" aria-hidden="true" />
                全部影片
              </h2>
              <div class="share-series__grid">
                {series.value.films.map((film) => {
                  const seasonLabel = formatSeasonCoverage(
                    film.seasons.filter((s) => s >= 1),
                  );
                  return (
                    <button
                      key={film.id}
                      type="button"
                      class="share-series__film-card"
                      onClick={() => goFilm(film.tmdbId)}
                    >
                      <span class="share-series__film-poster">
                        {filmPoster(film.posterPath) ? (
                          <img src={filmPoster(film.posterPath)} alt={`${film.title} 海报`} loading="lazy" />
                        ) : (
                          <span class="share-series__film-poster-empty">{film.title.slice(0, 6)}</span>
                        )}
                      </span>
                      <span class="share-series__film-title">{film.title}</span>
                      <span class="share-series__film-meta">
                        {film.year ? <span>{film.year}</span> : null}
                        {seasonLabel ? <span class="share-series__film-seasons">{seasonLabel}</span> : null}
                        {film.onlineVersionCount > 0 ? (
                          <span>{film.onlineVersionCount} 版本</span>
                        ) : (
                          <span class="share-series__film-empty">暂无资源</span>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          </main>
        </div>
      );
    };
  },
});
