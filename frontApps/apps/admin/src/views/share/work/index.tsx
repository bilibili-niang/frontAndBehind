/**
 * Share Work - 作品详情页（同 TMDB 作品的全部资源版本聚合）
 *
 * 从首页作品卡进入：上排海报 + 作品信息，下排「全部版本」卡片网格（复用 ResourceCard，
 * WorkVersion 与其 item 接口同构），点击版本卡进入对应资源详情页
 */
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty, Icon, ResourceCard } from "@pkg/ui";
import { getWorkVersions, type WorkVersions } from "@/api/share";
import { LINK_STATUS } from "@/constants/share";
import LandingHeader from "@/components/landing/LandingHeader";
import { useSeenResources } from "@/composables/useSeenResources";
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

    // 头部海报地址（作品接口无 TMDB 全量元数据，不强行套 MediaPosterCard）
    const posterUrl = computed(() => {
      const path = work.value?.posterPath;
      return path || "";
    });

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
            <Empty
              description="作品不存在或暂无可用版本"
              class="share-work__empty"
            >
              <Button type="primary" onClick={() => void router.push("/share/home")}>
                返回资源广场
              </Button>
            </Empty>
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
                  <p class="share-work__meta-row">
                    {work.value.year ? <span>{work.value.year} 年</span> : null}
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
                  <ResourceCard
                    key={v.id}
                    item={v}
                    to={`/share/detail/${v.id}`}
                    seen={isSeen(v.id)}
                  />
                ))}
              </div>
            </section>
          </main>
        </div>
      );
    };
  },
});
