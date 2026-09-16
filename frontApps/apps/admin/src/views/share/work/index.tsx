/**
 * Share Work - 作品详情页（同 TMDB 作品的全部资源版本聚合）
 *
 * 从首页作品卡进入：上排海报 + 作品信息，下排「全部版本」卡片网格（复用 ResourceCard，
 * WorkVersion 与其 item 接口同构），点击版本卡进入对应资源详情页
 */
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty, Icon, ResourceCard } from "@pkg/ui";
import { getWorkVersions, getSeriesByFilm, type WorkVersions } from "@/api/share";
import { LINK_STATUS } from "@/constants/share";
import { tmdbImageUrl } from "@pkg/utils";
import LandingHeader from "@/components/landing/LandingHeader";
import { useSeenResources } from "@/composables/useSeenResources";
import { formatSeasonCoverage } from "../seasons";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "作品详情",
  hideInMenu: true,
  requiresAuth: false,
  purePage: true,
};

export default defineComponent({
  name: "ShareWork",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const tmdbId = computed(() => Number(route.params.tmdbId));
    const loading = ref(true);
    const notFound = ref(false);
    const work = ref<WorkVersions | null>(null);
    const { has: isSeen } = useSeenResources();

    const loadWork = async () => {
      if (!Number.isFinite(tmdbId.value) || tmdbId.value <= 0) {
        loading.value = false;
        notFound.value = true;
        return;
      }
      loading.value = true;
      notFound.value = false;
      try {
        const res = await getWorkVersions(tmdbId.value);
        if (res?.isSuccess()) {
          work.value = res.getData();
          notFound.value = !work.value?.versions?.length;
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
      void loadWork();
    });

    watch(tmdbId, () => {
      void loadWork();
    });

    // 三级模型 P2：影片归属系列（「属于作品」入口；未归组 data=null 不展示）
    const seriesOf = ref<{ seriesId: string; name: string } | null>(null);
    const loadSeriesOf = async () => {
      try {
        const res = await getSeriesByFilm(tmdbId.value);
        seriesOf.value = res?.isSuccess() ? res.getData() : null;
      } catch {
        seriesOf.value = null;
      }
    };
    watch(tmdbId, () => void loadSeriesOf(), { immediate: true });

    // 头部海报地址（作品接口无 TMDB 全量元数据，不强行套 MediaPosterCard）。
    // posterPath 是 TMDB 相对路径，必须经 tmdbImageUrl 走后端代理拼接（直拼相对路径会 404 裂图）
    const posterUrl = computed(() => tmdbImageUrl(work.value?.posterPath) ?? "");

    const versionCount = computed(() => work.value?.versions?.length ?? 0);
    const validCount = computed(
      () =>
        work.value?.versions?.filter((v) => v.linkStatus === LINK_STATUS.VALID)
          .length ?? 0,
    );

    const goBack = () => {
      if (window.history.length > 1) router.back();
      else void router.push("/share/home");
    };

    return () => {
      // 骨架屏：与真实布局同构（返回条 / 标题 / 头部卡 / 版本网格），不用孤零零 Spin
      if (loading.value) {
        return (
          <div class="share-work">
            <LandingHeader />
            <main class="share-work__main">
              <div class="share-work__skeleton" aria-hidden="true">
                <div class="share-work__skeleton-bar share-work__skeleton-bar--back" />
                <div class="share-work__skeleton-bar share-work__skeleton-bar--title" />
                <div class="share-work__skeleton-card" />
                <div class="share-work__skeleton-card" />
              </div>
            </main>
          </div>
        );
      }

      if (notFound.value || !work.value) {
        return (
          <div class="share-work">
            <LandingHeader />
            {/* 空态容器负责整页居中；Empty 根上不能套 flex（会把插画/文案/按钮拆成横排） */}
            <div class="share-work__empty">
              <Empty description="作品不存在或暂无可用版本">
                <Button type="primary" onClick={() => void router.push("/share/home")}>
                  返回资源广场
                </Button>
              </Empty>
            </div>
          </div>
        );
      }

      return (
        <div class="share-work">
          <LandingHeader />
          <main class="share-work__main">
            <header class="share-work__header">
              <Button class="share-work__back" onClick={goBack}>
                <Icon name="back" />
                返回资源广场
              </Button>
              <div class="share-work__head-row">
                <aside class="share-work__poster">
                  {posterUrl.value ? (
                    <img
                      src={posterUrl.value}
                      alt={`${work.value.tmdbTitle ?? "作品"} 海报`}
                      loading="lazy"
                    />
                  ) : (
                    <span class="share-work__poster-empty" aria-hidden="true">
                      暂无海报
                    </span>
                  )}
                </aside>
                <div class="share-work__head-info">
                  <h1 class="share-work__title">{work.value.tmdbTitle ?? "未知作品"}</h1>
                  {seriesOf.value ? (
                    <p class="share-work__series-link">
                      属于作品：
                      <button
                        type="button"
                        class="share-work__series-btn"
                        onClick={() => void router.push(`/share/series/${seriesOf.value?.seriesId}`)}
                      >
                        {seriesOf.value.name}
                      </button>
                    </p>
                  ) : null}
                  <p class="share-work__meta-row">
                    {work.value.year ? <span>{work.value.year} 年</span> : null}
                    {work.value.rating != null && (
                      <span class="share-work__rating">{work.value.rating.toFixed(1)} 分</span>
                    )}
                    <span>{versionCount.value} 个版本</span>
                    <span>{validCount.value} 条有效链接</span>
                  </p>
                </div>
              </div>
            </header>

            <section class="share-work__versions-card">
              <div class="share-work__section-heading">
                <span>全部版本</span>
              </div>
              <div class="share-work__grid">
                {work.value.versions.map((v) => (
                  <div key={v.id} class="share-work__cell">
                    <ResourceCard
                      item={v}
                      to={`/share/detail/${v.id}`}
                      seen={isSeen(v.id)}
                    />
                    {/* 多季合集资源覆盖标识（works 驱动聚合：一个资源可含该作品多季） */}
                    {formatSeasonCoverage(v.coveredSeasons) && (
                      <span class="share-work__seasons">
                        {formatSeasonCoverage(v.coveredSeasons)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </main>
        </div>
      );
    };
  },
});
