import { computed, defineComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Button, Empty, Icon, message } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import { usePermissionStore, FileTree, useModal } from "@pkg/core";
import { useRoute, useRouter } from "vue-router";
import { useShareStore } from "@/store/share";
import { adminGetShareDetail } from "@/api/share";
import LandingHeader from "@/components/landing/LandingHeader";
import ShareResourceActions from "@/components/ShareResourceActions";
import MediaMetaCard from "./components/MediaMetaCard";
import MediaPosterCard from "./components/MediaPosterCard";
import ResourceAccessCard from "./components/ResourceAccessCard";
import ShareReportModal from "./components/ShareReportModal";
import KindBadge from "./components/KindBadge";
import { formatSeasonCoverage, stripSeasonSuffix } from "../seasons";
import type { RouteMeta } from "@/router/routeMeta";
import {
  formatBytes,
  formatDateTime,
  getLinkFreshness,
  getTreeStats,
  mediaTypeMatchesKind,
  resolveResourceKind,
} from "./utils";
import { LINK_STATUS, LINK_STATUS_LABEL, PLATFORM_LABELS } from "@/constants/share";
import { useSeenResources } from "@/composables/useSeenResources";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "分享详情",
  hideInMenu: true,
  requiresAuth: false,
  purePage: true,
};

export default defineComponent({
  name: "ShareDetail",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const store = useShareStore();
    const { markSeen } = useSeenResources();
    const shareId = computed(() => route.params.id as string);
    const loading = ref(true);
    const notFound = ref(false);
    const detail = computed(() => store.detail);

    const loadDetail = async () => {
      loading.value = true;
      notFound.value = false;
      store.detail = null;
      try {
        await store.fetchDetail(shareId.value);
        notFound.value = !store.detail;
      } catch {
        notFound.value = true;
      } finally {
        loading.value = false;
      }
    };

    // 管理员操作后的刷新：走管理端详情接口，下架/离线态仍能拿到数据；
    // 非 admin（或管理端拉取失败）回退 C 端接口，404 即下架/删除
    const permissionStore = usePermissionStore();
    const refreshDetail = async () => {
      if (permissionStore.isAdmin) {
        try {
          const res = await adminGetShareDetail(shareId.value);
          if (res?.isSuccess() && res.getData()) {
            store.detail = res.getData() as any;
            return;
          }
        } catch {
          // 管理端拉取失败时回退 C 端接口
        }
      }
      await loadDetail();
    };

    onMounted(() => {
      // FR-3b 已读标记：进入详情页 mount 即记入本地已读集合（v1 语义，见需求 §5.3）
      if (shareId.value) markSeen(shareId.value)
      loadDetail();
    });

    // R10 SEO：详情注入 JSON-LD 结构化数据（爬虫执行 JS 后读取；name/description 取 tmdbMeta）
    const JSONLD_EL_ID = "seo-jsonld-share-detail";
    watch(detail, (val) => {
      document.getElementById(JSONLD_EL_ID)?.remove();
      const meta = (val as any)?.tmdbMeta;
      if (!meta?.title) return;
      const ld = {
        "@context": "https://schema.org",
        "@type": meta.mediaType === "game" ? "VideoGame" : meta.mediaType === "tv" ? "TVSeries" : "Movie",
        name: meta.title,
        alternateName: meta.originalTitle || undefined,
        description: meta.overview || undefined,
        image: meta.posterPath ? tmdbImageUrl(meta.posterPath) : undefined,
        datePublished: meta.releaseDate || undefined,
      };
      const el = document.createElement("script");
      el.type = "application/ld+json";
      el.id = JSONLD_EL_ID;
      el.textContent = JSON.stringify(ld);
      document.head.appendChild(el);
    });
    onBeforeUnmount(() => document.getElementById(JSONLD_EL_ID)?.remove());
    watch(shareId, (val) => {
      if (val) markSeen(val)
      loadDetail();
    });

    // 成功只给按钮内联反馈（ResourceAccessCard 内部），失败才全局提示
    const copyText = async (value: string): Promise<boolean> => {
      try {
        await navigator.clipboard.writeText(value);
        return true;
      } catch {
        message.error("复制失败，请手动复制");
        return false;
      }
    };

    const handleOpenUrl = (url: string) => {
      window.open(url, "_blank", "noopener,noreferrer");
    };

    // 「包含作品」区（works 驱动，2026-09-15）：worksFilms 是资源内容清单——
    // 一个网盘资源可含同一作品的多季或多部不同作品，按「tmdbId × 季」逐条展示
    // （每季简介/年份/评分各不相同，折叠成 S01–S02 角标会丢季级信息，2026-09-19 优化）。
    // 伪影片（tmdbId≤0，站内占位）无 TMDB 详情可跳，过滤掉。仅多于「单作品单季」（详情卡已展示）时渲染。
    // P5-8.6：数据源从 aiReviewResult.works JSON 迁移到 share_film_map JOIN share_film
    const worksOfShare = computed(() => {
      const works: any[] = (detail.value as any)?.worksFilms ?? [];
      const seen = new Set<string>();
      const list: Array<{
        tmdbId: number; title: string; posterPath: string | null; overview: string | null;
        year: number | null; rating: number | null; seasonBadge: string; entryCount: number;
      }> = [];
      for (const w of works) {
        const tmdbId = Number(w?.tmdbId);
        if (!Number.isFinite(tmdbId) || tmdbId <= 0) continue;
        const sn = Number(w.seasonNumber);
        const seasonBadge = Number.isFinite(sn) && sn >= 1 ? `S${sn}` : "整部";
        const key = `${tmdbId}:${seasonBadge}`;
        if (seen.has(key)) continue;
        seen.add(key);
        list.push({
          tmdbId,
          title: stripSeasonSuffix(String(w.title || "")) || String(w.title || ""),
          posterPath: w.posterPath ?? null,
          overview: w.overview ?? null,
          year: Number.isFinite(Number(w.year)) && Number(w.year) > 1900 ? Number(w.year) : null,
          rating: Number.isFinite(Number(w.voteAverage)) && Number(w.voteAverage) > 0 ? Number(w.voteAverage) : null,
          seasonBadge,
          entryCount: 1,
        });
      }
      // 单作品单项（详情卡已覆盖该信息）不重复展示
      return list.length >= 2 ? list : [];
    });

    // 侵权投诉弹窗（useModal 命令式，§17.10 惯例）
    let reportModal: { close?: () => void } | null = null;
    const openReportModal = () => {
      reportModal = useModal({
        title: "投诉侵权",
        width: 520,
        content: () => (
          <ShareReportModal
            shareId={shareId.value}
            shareTitle={store.detail?.title || ""}
            onClose={() => reportModal?.close?.()}
          />
        ),
        actions: () => null,
      });
    };

    return () => {
      if (loading.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <main class="share-detail__main">
              <div class="share-detail__skeleton" aria-hidden="true">
                <div class="share-detail__skeleton-bar share-detail__skeleton-bar--back" />
                <div class="share-detail__skeleton-bar share-detail__skeleton-bar--title" />
                <div class="share-detail__skeleton-bar share-detail__skeleton-bar--meta" />
                <div class="share-detail__skeleton-card" />
                <div class="share-detail__skeleton-top">
                  <div class="share-detail__skeleton-card share-detail__skeleton-card--media" />
                  <div class="share-detail__skeleton-card share-detail__skeleton-card--info" />
                </div>
                <div class="share-detail__skeleton-card share-detail__skeleton-card--archive" />
                <div class="share-detail__skeleton-card share-detail__skeleton-card--tree" />
              </div>            </main>
          </div>
        );
      }

      if (notFound.value || !detail.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            {/* 空态容器负责整页居中；Empty 根上不能套 flex（会把插画/文案/按钮拆成横排） */}
            <div class="share-detail__loading">
              <Empty description="分享不存在或已下架">
                <Button type="primary" onClick={() => router.push("/share/home")}>
                  返回资源广场
                </Button>
              </Empty>
            </div>
          </div>
        );
      }

      const share = detail.value;
      const freshness = getLinkFreshness(share.linkCheckedAt);
      const tree = share.fileTree?.tree || null;
      const treeStats = getTreeStats(tree);
      const platformLabel = PLATFORM_LABELS[share.platform] || share.platform;
      const statusLabel = LINK_STATUS_LABEL[share.linkStatus] || "状态未知";
      const statusLevel = LINK_STATUS_LABEL[share.linkStatus]
        ? share.linkStatus
        : LINK_STATUS.UNCHECKED;
      const hasTree = Boolean(tree);
      // 资源类型：徽章 + 整页点缀色（data-kind）；命中的标签不再重复出现在 chips 里
      const kindInfo = resolveResourceKind(share);

      return (
        <div
          class="share-detail share-detail--pure"
          data-kind={kindInfo.kind ?? undefined}
        >
          <LandingHeader />
          <main class="share-detail__main">
            <header class="share-detail__header">
              <Button class="share-detail__back" onClick={() => router.back()}>
                <Icon name="back" />
                返回资源广场
              </Button>
              <h1 class="share-detail__title">{share.title}</h1>
              <div class="share-detail__tags">
                {kindInfo.kind && <KindBadge kind={kindInfo.kind} />}
                {(share.tags ?? [])
                  .filter((tag) => tag.id !== kindInfo.tag?.id)
                  .map((tag) => (
                    <span key={tag.id} class="share-detail__tag">
                      {tag.name}
                    </span>
                  ))}
              </div>
              <div class="share-detail__meta-row">
                <span class="share-detail__platform">{platformLabel}</span>
                <span
                  class={[
                    "share-detail__status",
                    `share-detail__status--${statusLevel}`,
                  ]}
                >
                  <span class="share-detail__status-dot" aria-hidden="true" />
                  {statusLabel}
                </span>
                <span
                  class={[
                    "share-detail__freshness",
                    `share-detail__freshness--${freshness.level}`,
                  ]}
                >
                  {freshness.label}
                </span>
                <span class="share-detail__checked-at">
                  最后检测 {formatDateTime(share.linkCheckedAt)}
                </span>
              </div>
            </header>

            <ResourceAccessCard
              share={share}
              onCopy={copyText}
              onOpen={handleOpenUrl}
              onReport={openReportModal}
            />

            {permissionStore.isAdmin && (
              <div class="share-detail__admin-bar">
                <ShareResourceActions record={share} onChanged={refreshDetail} />
              </div>
            )}

            <section class="share-detail__layout">
              <div class="share-detail__top-row">
                <MediaPosterCard tmdbMeta={share.tmdbMeta} />

                <section class="share-detail__info-card">
                  <section class="share-detail__info-section">
                    <MediaMetaCard
                      tmdbMeta={share.tmdbMeta}
                      hideMediaTypeTag={mediaTypeMatchesKind(
                        kindInfo.kind,
                        share.tmdbMeta?.mediaType,
                      )}
                    />
                  </section>
                </section>

                <section class="share-detail__archive-card">
                  <div class="share-detail__section-heading">
                    <span>收录详情</span>
                  </div>
                  <dl class="share-detail__archive-list">
                    <div class="share-detail__archive-item">
                      <dt>收录时间</dt>
                      <dd>{formatDateTime(share.createdAt)}</dd>
                    </div>
                    <div class="share-detail__archive-item">
                      <dt>收录方式</dt>
                      <dd>
                        {share.sourceType === "crawl" ? "自动收录" : "人工收录"}
                      </dd>
                    </div>
                    <div class="share-detail__archive-item">
                      <dt>浏览次数</dt>
                      <dd>{share.viewCount}</dd>
                    </div>
                    {share.fileTree?.probedAt && (
                      <div class="share-detail__archive-item">
                        <dt>结构探测</dt>
                        <dd>{formatDateTime(share.fileTree.probedAt)}</dd>
                      </div>
                    )}
                  </dl>
                </section>
              </div>

              {/* 「包含作品」：多季合集 / 多作品打包资源的内容清单（works 驱动） */}
              {worksOfShare.value.length > 0 && (
                <section class="share-detail__works-card">
                  <div class="share-detail__section-heading">
                    <span>包含作品</span>
                  </div>
                  <div class="share-detail__works-row">
                    {worksOfShare.value.map((w) => (
                      <div
                        key={w.tmdbId}
                        class="share-detail__work"
                        role="link"
                        tabIndex={0}
                        onClick={() => router.push(`/share/work/${w.tmdbId}`)}
                        onKeydown={(e: KeyboardEvent) => {
                          if (e.key === "Enter" || e.key === " ") router.push(`/share/work/${w.tmdbId}`);
                        }}
                      >
                        {w.posterPath ? (
                          <img
                            class="share-detail__work-poster"
                            src={tmdbImageUrl(w.posterPath) ?? ""}
                            alt={`${w.title} 海报`}
                            loading="lazy"
                          />
                        ) : (
                          <span class="share-detail__work-poster share-detail__work-poster--empty" aria-hidden="true">
                            暂无海报
                          </span>
                        )}
                        <span class="share-detail__work-body">
                          <span class="share-detail__work-title">{w.title}</span>
                          <span class="share-detail__work-seasons">{w.seasonBadge}</span>
                          {(w.year != null || w.rating != null) && (
                            <span class="share-detail__work-meta">
                              {w.year != null ? <span>{w.year}</span> : null}
                              {w.rating != null ? <span>{w.rating.toFixed(1)} 分</span> : null}
                            </span>
                          )}
                          {w.overview && (
                            <span class="share-detail__work-overview">{w.overview}</span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </section>
              )}

              <section class="share-detail__tree-card">
                <div class="share-detail__section-heading">
                  <span>资源文件树</span>
                </div>
                {hasTree ? (
                  <>
                    <div class="share-detail__tree-summary">
                      <span>{treeStats.directoryCount} 个目录</span>
                      <span>{treeStats.fileCount} 个文件</span>
                      <span>{formatBytes(share.fileTree?.totalSize)}</span>
                    </div>
                    {share.fileTree?.truncated && (
                      <p class="share-detail__tree-notice">
                        目录过深或条目过多，当前仅展示部分内容。
                      </p>
                    )}
                    <div class="share-detail__tree-scroll">
                      <FileTree node={tree!} />
                    </div>
                  </>
                ) : (
                  <div class="share-detail__tree-empty">
                    暂未获取目录结构，资源链接仍可正常访问。
                  </div>
                )}
              </section>
            </section>
          </main>
        </div>
      );
    };
  },
});
