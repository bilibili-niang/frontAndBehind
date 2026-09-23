/**
 * Share Work - 影片详情页（一部影片的全部网盘资源聚合，0924 用户需求：首页一影片一卡，
 * 点进直接列包含该影片的资源，资源卡不再下钻第三层，改为外跳网盘链接）
 *
 * :key 兼容影片键（e:/t: 3 段，首页卡主形态）/ 条目 id / 完整组键 / 旧 tmdbId 深链（见 setup 内解析）：
 * 上排海报 + 影片信息，下排「全部版本」卡片网格（复用 ResourceCard，按内容体积降序——后端排序）
 */
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty, Icon, ResourceCard } from "@pkg/ui";
import { getWorkVersions, getItemVersions, type ItemVersions, type WorkVersions } from "@/api/share";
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
    // item 化规范化后 :key 四轨——影片键（e:/t: 3 段，首页卡主形态）/ 条目 id（32hex）/
    // 完整组键（4 段）/ 纯数字旧 tmdbId 深链。前三轨共用 getItemVersions（后端归一到影片键），
    // URL 编码由 getItemVersions 内部 encodeURIComponent 承担，勿二次编码
    const routeKey = computed(() => String(route.params.key ?? ''));
    type RouteKeyTarget =
      | { kind: "itemId"; key: string }
      | { kind: "groupKey"; key: string }
      | { kind: "legacyTmdbId"; tmdbId: number }
      | { kind: "unknown" };
    const routeKeyTarget = computed<RouteKeyTarget>(() => {
      const key = routeKey.value;
      if (!key) return { kind: "unknown" };
      if (/^\d+$/.test(key)) return { kind: "legacyTmdbId", tmdbId: Number(key) };
      if (/^[0-9a-f]{32}$/i.test(key)) return { kind: "itemId", key };
      return { kind: "groupKey", key };
    });
    const loading = ref(true);
    const notFound = ref(false);
    const work = ref<(WorkVersions & { overview?: string | null }) | ItemVersions | null>(null);
    const { has: isSeen } = useSeenResources();

    const loadWork = async () => {
      loading.value = true;
      notFound.value = false;
      try {
        const target = routeKeyTarget.value;
        const res =
          target.kind === "legacyTmdbId"
            ? await getWorkVersions(target.tmdbId)
            : target.kind === "unknown"
              ? null
              : await getItemVersions(target.key);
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

    watch(routeKey, () => {
      void loadWork();
    });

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
                      alt={`${work.value.title ?? work.value.tmdbTitle ?? "作品"} 海报`}
                      loading="lazy"
                    />
                  ) : (
                    <span class="share-work__poster-empty" aria-hidden="true">
                      暂无海报
                    </span>
                  )}
                </aside>
                <div class="share-work__head-info">
                  <h1 class="share-work__title">{work.value.title ?? work.value.tmdbTitle ?? "未知作品"}</h1>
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
                    {/* 0924 用户需求：版本卡不再内部下钻，直接外跳网盘链接；按内容体积降序由后端排序 */}
                    <ResourceCard
                      item={v}
                      href={v.url}
                      actionLabel="打开链接"
                      showExtractCode
                      seen={isSeen(v.id)}
                    />
                    {/* 多季合集资源覆盖标识 */}
                    {formatSeasonCoverage((v as { coveredSeasons?: number[] }).coveredSeasons) && (
                      <span class="share-work__seasons">
                        {formatSeasonCoverage((v as { coveredSeasons?: number[] }).coveredSeasons)}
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
