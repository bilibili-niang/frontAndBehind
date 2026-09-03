import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { Button, Empty, Icon, Spin, message } from "@pkg/ui";
import { useRoute, useRouter } from "vue-router";
import { useShareStore } from "@/store/share";
import LandingHeader from "@/components/landing/LandingHeader";
import FileTree from "./components/FileTree";
import MediaMetaCard from "./components/MediaMetaCard";
import ResourceAccessCard from "./components/ResourceAccessCard";
import type { RouteMeta } from "@/router/routeMeta";
import { formatBytes, formatDateTime, getLinkFreshness, getTreeStats } from "./utils";
import "./index.scss";

const LINK_STATUS = {
  UNCHECKED: 0,
  VALID: 1,
  INVALID: 2,
  ERROR: 3,
} as const;

const LINK_STATUS_LABEL: Record<number, string> = {
  [LINK_STATUS.UNCHECKED]: "尚未检测",
  [LINK_STATUS.VALID]: "链接有效",
  [LINK_STATUS.INVALID]: "链接已失效",
  [LINK_STATUS.ERROR]: "检测异常",
};

const PLATFORM_LABELS: Record<string, string> = {
  ALIYUN: "阿里云盘",
  QUARK: "夸克",
  BAIDU: "百度网盘",
  XUNLEI: "迅雷",
  PAN_115: "115",
  LANZOU: "蓝奏云",
  PAN_123: "123 盘",
  ONEDRIVE: "OneDrive",
  GOOGLE: "GDrive",
  OTHER: "其他网盘",
};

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

    onMounted(loadDetail);
    watch(shareId, loadDetail);

    const copyText = async (value: string, successMessage: string) => {
      try {
        await navigator.clipboard.writeText(value);
        message.success(successMessage);
      } catch {
        message.error("复制失败，请手动复制");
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
            <div class="share-detail__loading">
              <Spin tip="加载中..." />
            </div>
          </div>
        );
      }

      if (notFound.value || !detail.value) {
        return (
          <div class="share-detail share-detail--pure">
            <LandingHeader />
            <Empty
              description="分享不存在或已下架"
              class="share-detail__loading"
            >
              <Button type="primary" onClick={() => router.push("/share/home")}>
                返回资源广场
              </Button>
            </Empty>
          </div>
        );
      }

      const share = detail.value;
      const freshness = getLinkFreshness(share.linkCheckedAt);
      const tree = share.fileTree?.tree || null;
      const treeStats = getTreeStats(tree);
      const tmdbMeta = share.tmdbMeta;
      const platformLabel = PLATFORM_LABELS[share.platform] || share.platform;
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
              <div class="share-detail__header-content">
                <div class="share-detail__eyebrow">
                  <span>{platformLabel}</span>
                  <span>
                    {share.sourceType === "crawl" ? "自动收录" : "人工收录"}
                  </span>
                  <span>{share.viewCount} 次浏览</span>
                </div>
                <h1>{share.title}</h1>
                <div class="share-detail__status-row">
                  <span
                    class={[
                      "share-detail__status",
                      `share-detail__status--${LINK_STATUS_LABEL[share.linkStatus] ? share.linkStatus : LINK_STATUS.UNCHECKED}`,
                    ]}
                  >
                    <span class="share-detail__status-dot" aria-hidden="true" />
                    {LINK_STATUS_LABEL[share.linkStatus] || "状态未知"}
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
                    最后检测：{formatDateTime(share.linkCheckedAt)}
                  </span>
                </div>
              </div>
            </header>

            <section class="share-detail__layout">
              <MediaMetaCard tmdbMeta={tmdbMeta} />

              <div class="share-detail__content">
                <ResourceAccessCard
                  share={share}
                  platformLabel={platformLabel}
                  statusLabel={LINK_STATUS_LABEL[share.linkStatus] || "状态未知"}
                  statusLevel={share.linkStatus}
                  onCopy={copyText}
                  onOpen={handleOpenUrl}
                />

                <section class="share-detail__tree-card share-detail__tree-card--accent-yellow">
                  <div class="share-detail__section-heading">
                    <span>资源文件树</span>
                    {hasTree ? <span>已解析目录结构</span> : <span>暂无目录数据</span>}
                  </div>
                  {hasTree ? (
                    <>
                      <div class="share-detail__tree-summary">
                        <span>{treeStats.directoryCount} 个目录</span>
                        <span>{treeStats.fileCount} 个文件</span>
                        <span>{formatBytes(share.fileTree?.totalSize)}</span>
                        <span>探测于 {formatDateTime(share.fileTree?.probedAt)}</span>
                      </div>
                      {share.fileTree?.truncated && (
                        <p class="share-detail__tree-notice">目录过深或条目过多，当前仅展示部分内容。</p>
                      )}
                      <div class="share-detail__tree-scroll">
                        <FileTree node={tree!} initiallyExpanded />
                      </div>
                    </>
                  ) : (
                    <div class="share-detail__tree-empty">暂未获取目录结构，资源链接仍可正常访问。</div>
                  )}
                </section>
              </div>
            </section>
          </main>
        </div>
      );
    };
  },
});
