import { computed, defineComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Button, Empty, Icon, message } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import { usePermissionStore } from "@pkg/core";
import { useRoute, useRouter } from "vue-router";
import { useShareStore } from "@/store/share";
import { adminGetShareDetail } from "@/api/share";
import LandingHeader from "@/components/landing/LandingHeader";
import ShareResourceActions from "@/components/ShareResourceActions";
import FileTree from "./components/FileTree";
import MediaMetaCard from "./components/MediaMetaCard";
import MediaPosterCard from "./components/MediaPosterCard";
import ResourceAccessCard from "./components/ResourceAccessCard";
import type { RouteMeta } from "@/router/routeMeta";
import { formatBytes, formatDateTime, getLinkFreshness, getTreeStats } from "./utils";
import { LINK_STATUS, LINK_STATUS_LABEL, PLATFORM_LABELS } from "@/constants/share";
import { useSeenResources } from "@/composables/useSeenResources";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "分享详情",
  hideInMenu: true,
  requiresAuth: false,
  purePage: true,
};

interface FileTreeHandle {
  expandAll: () => void;
  collapseAll: () => void;
}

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
    const treeRef = ref<FileTreeHandle | null>(null);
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
        "@type": meta.mediaType === "tv" ? "TVSeries" : "Movie",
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
                  <div class="share-detail__skeleton-card share-detail__skeleton-card--archive" />
                </div>
                <div class="share-detail__skeleton-card share-detail__skeleton-card--tree" />
              </div>
            </main>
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

      return (
        <div class="share-detail share-detail--pure">
          <LandingHeader />
          <main class="share-detail__main">
            <header class="share-detail__header">
              <Button class="share-detail__back" onClick={() => router.back()}>
                <Icon name="back" />
                返回资源广场
              </Button>
              <h1 class="share-detail__title">{share.title}</h1>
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
              {share.tags && share.tags.length > 0 && (
                <div class="share-detail__tags">
                  {share.tags.map((tag) => (
                    <span key={tag.id} class="share-detail__tag">
                      {tag.name}
                    </span>
                  ))}
                </div>
              )}
            </header>

            <ResourceAccessCard
              share={share}
              onCopy={copyText}
              onOpen={handleOpenUrl}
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
                    <div class="share-detail__section-heading">
                      <span>影片信息</span>
                    </div>
                    <MediaMetaCard tmdbMeta={share.tmdbMeta} />
                  </section>

                  <section class="share-detail__archive">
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
                      {share.searchQuery && (
                        <div class="share-detail__archive-item share-detail__archive-item--wide">
                          <dt>检索词</dt>
                          <dd>{share.searchQuery}</dd>
                        </div>
                      )}
                      {share.source && (
                        <div class="share-detail__archive-item share-detail__archive-item--wide">
                          <dt>来源</dt>
                          <dd>
                            {share.source === "search_text"
                              ? "搜索结果文本"
                              : "搜索结果链接"}
                          </dd>
                        </div>
                      )}
                      {share.linkCheckReason && (
                        <div class="share-detail__archive-item share-detail__archive-item--wide">
                          <dt>检测说明</dt>
                          <dd>{share.linkCheckReason}</dd>
                        </div>
                      )}
                    </dl>
                  </section>
                </section>
              </div>

              <section class="share-detail__tree-card">
                <div class="share-detail__section-heading">
                  <span>资源文件树</span>
                  {hasTree && (
                    <div class="share-detail__tree-toolbar">
                      <button
                        type="button"
                        class="share-detail__tree-tool"
                        onClick={() => treeRef.value?.expandAll()}
                      >
                        展开全部
                      </button>
                      <button
                        type="button"
                        class="share-detail__tree-tool"
                        onClick={() => treeRef.value?.collapseAll()}
                      >
                        收起全部
                      </button>
                    </div>
                  )}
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
                      <FileTree ref={treeRef} node={tree!} />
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
