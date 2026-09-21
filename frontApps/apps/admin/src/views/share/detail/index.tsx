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
    // P5-8.6：数据源从 aiReviewResult.works JSON 迁移到 share_film_map JOIN share_film。
    // AI 资源类型清洗分级（.docs/09-20 §3.3）：tmdbId>0 影视走作品卡；
    // 非影视（book/comic/course…，tmdbId≤0 伪 ID 行）降级为纯文本内容说明（不丢信息不再剔除）。
    // 书籍卡化（.docs/09-21 §5.3）：有封面的 book/comic 行升级为海报卡（authors 取 extraMeta），
    // 纯展示不可点（volumeId 跳转留 M6）；无封面维持纯文本行。
    // 作品卡仅多于「单作品单季」（详情卡已展示）时渲染；书籍卡与纯文本清单 ≥1 即展示。
    const MEDIA_TYPE_LABELS: Record<string, string> = {
      book: "书籍",
      comic: "漫画",
      software: "软件",
      course: "课程",
      music: "音乐",
      other: "其他",
    };
    const worksOfShare = computed(() => {
      const works: any[] = (detail.value as any)?.worksFilms ?? [];
      const seen = new Set<string>();
      const textSeen = new Set<string>();
      const cards: Array<{
        tmdbId: number; title: string; posterPath: string | null; overview: string | null;
        year: number | null; rating: number | null; seasonBadge: string; entryCount: number;
      }> = [];
      const bookCards: Array<{
        tmdbId: number; title: string; label: string; posterPath: string | null;
        overview: string | null; year: number | null; authors: string[] | null;
      }> = [];
      const textItems: Array<{ title: string; label: string; sizeHint: string | null }> = [];
      for (const w of works) {
        const tmdbId = Number(w?.tmdbId);
        const mediaType = String(w?.mediaType || "");
        const title = String(w?.title || "").trim();
        // 非影视内容：有封面的 book/comic 升级海报卡（§5.3 书籍卡化，纯展示不可点），无封面降级纯文本
        if (!Number.isFinite(tmdbId) || tmdbId <= 0 || !["movie", "tv", "game"].includes(mediaType)) {
          if (!title || !MEDIA_TYPE_LABELS[mediaType]) continue;
          const extra =
            w?.extraMeta && typeof w.extraMeta === "object" ? (w.extraMeta as any) : null;
          const posterPath = typeof w?.posterPath === "string" && w.posterPath ? w.posterPath : null;
          const dedupKey = `${mediaType}:${title.toLowerCase()}`;
          if (posterPath && (mediaType === "book" || mediaType === "comic")) {
            if (seen.has(dedupKey)) continue;
            seen.add(dedupKey);
            bookCards.push({
              tmdbId,
              title,
              label: MEDIA_TYPE_LABELS[mediaType],
              posterPath,
              overview: w.overview ?? null,
              year: Number.isFinite(Number(w.year)) && Number(w.year) > 1900 ? Number(w.year) : null,
              authors: Array.isArray(extra?.authors) ? extra.authors.slice(0, 3) : null,
            });
            continue;
          }
          if (textSeen.has(dedupKey)) continue;
          textSeen.add(dedupKey);
          const sizeHint = extra && typeof extra.sizeHint === "string" ? extra.sizeHint : null;
          textItems.push({ title, label: MEDIA_TYPE_LABELS[mediaType], sizeHint });
          continue;
        }
        const sn = Number(w.seasonNumber);
        const seasonBadge = Number.isFinite(sn) && sn >= 1 ? `S${sn}` : "整部";
        const key = `${tmdbId}:${seasonBadge}`;
        if (seen.has(key)) continue;
        seen.add(key);
        cards.push({
          tmdbId,
          title: stripSeasonSuffix(title) || title,
          posterPath: w.posterPath ?? null,
          overview: w.overview ?? null,
          year: Number.isFinite(Number(w.year)) && Number(w.year) > 1900 ? Number(w.year) : null,
          rating: Number.isFinite(Number(w.voteAverage)) && Number(w.voteAverage) > 0 ? Number(w.voteAverage) : null,
          seasonBadge,
          entryCount: 1,
        });
      }
      return { cards: cards.length >= 2 ? cards : [], bookCards, textItems };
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

                {/* 元数据 + 收录详情合并为一个信息卡（两段虚线分隔，2026-09-19 布局合并） */}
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

                  <section class="share-detail__archive-section">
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
                </section>
              </div>

              {/* 「包含作品」：多季合集 / 多作品打包资源的内容清单（works 驱动） */}
              {(worksOfShare.value.cards.length > 0 || worksOfShare.value.bookCards.length > 0 || worksOfShare.value.textItems.length > 0) && (
                <section class="share-detail__works-card">
                  <div class="share-detail__section-heading">
                    <span>包含作品</span>
                  </div>
                  {worksOfShare.value.cards.length > 0 && (
                    <div class="share-detail__works-row">
                      {/* 内容清单：纯展示，不支持点击跳转（跳作品页走作品广场的卡片） */}
                      {worksOfShare.value.cards.map((w) => (
                        <div key={`${w.tmdbId}:${w.seasonBadge}`} class="share-detail__work">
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
                  )}
                  {worksOfShare.value.bookCards.length > 0 && (
                    <div class="share-detail__works-row">
                      {/* 书籍卡化（§5.3）：带封面的书籍/漫画行，纯展示不可点（volumeId 跳转留 M6） */}
                      {worksOfShare.value.bookCards.map((w) => (
                        <div key={`${w.tmdbId}:book`} class="share-detail__work">
                          {w.posterPath ? (
                            <img
                              class="share-detail__work-poster"
                              src={tmdbImageUrl(w.posterPath) ?? ""}
                              alt={`${w.title} 封面`}
                              loading="lazy"
                            />
                          ) : (
                            <span class="share-detail__work-poster share-detail__work-poster--empty" aria-hidden="true">
                              暂无封面
                            </span>
                          )}
                          <span class="share-detail__work-body">
                            <span class="share-detail__work-title">{w.title}</span>
                            <span class="share-detail__work-seasons">{w.label}</span>
                            {(w.year != null || w.authors != null) && (
                              <span class="share-detail__work-meta">
                                {w.year != null ? <span>{w.year}</span> : null}
                                {w.authors != null && w.authors.length > 0 ? <span>{w.authors.join(" / ")}</span> : null}
                              </span>
                            )}
                            {w.overview && (
                              <span class="share-detail__work-overview">{w.overview}</span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                  {worksOfShare.value.textItems.length > 0 && (
                    <ul class="share-detail__work-texts" aria-label="其他内容说明">
                      {/* 非影视内容（书籍/漫画/课程等）：纯文本降级展示，弱视觉权重（.docs/09-20 §3.3） */}
                      {worksOfShare.value.textItems.map((t) => (
                        <li key={`${t.label}:${t.title}`} class="share-detail__work-text">
                          <span class="share-detail__work-text-badge">{t.label}</span>
                          <span class="share-detail__work-text-title">{t.title}</span>
                          {t.sizeHint && <span class="share-detail__work-text-size">{t.sizeHint}</span>}
                        </li>
                      ))}
                    </ul>
                  )}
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
