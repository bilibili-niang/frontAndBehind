/**
 * Share Work - 影片详情页（一部影片的全部网盘资源聚合）
 *
 * 交互（0924 用户需求两轮迭代）：首页一影片一卡点进本页；「全部版本」卡片为**选中式**——
 * 点击选中（高亮）而非跳转，选中后在下方展示该资源明细（平台/覆盖季/体积/提取码/打开链接）
 * 与资源文件树（点选时经公开详情接口懒加载，避免版本列表一次性背全部树）。
 * :key 兼容影片键（e:/t: 3 段，首页卡主形态）/ 条目 id / 完整组键 / 旧 tmdbId 深链
 */
import { computed, defineComponent, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty, Icon, ResourceCard, Spin } from "@pkg/ui";
import { FileTree } from "@pkg/core";
import { getWorkVersions, getItemVersions, getShareDetail, type ItemVersions, type WorkVersions } from "@/api/share";
import { LINK_STATUS, PLATFORM_LABELS } from "@/constants/share";
import { tmdbImageUrl } from "@pkg/utils";
import LandingHeader from "@/components/landing/LandingHeader";
import { useSeenResources } from "@/composables/useSeenResources";
import { formatSeasonCoverage } from "../seasons";
import { formatDateTime, formatBytes } from "../detail/utils";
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

    // 选中式版本卡（0924）：点击选中而非跳转，默认选第一个（内容体积最大）；下方展示明细 + 文件树
    const selectedId = ref("");
    const selectedVersion = computed(
      () =>
        work.value?.versions?.find((v) => v.id === selectedId.value) ??
        work.value?.versions?.[0] ??
        null,
    );
    const selectedTree = ref<any>(null);
    const treeLoading = ref(false);

    const selectVersion = (id: string) => {
      selectedId.value = id;
    };

    // 文件树懒加载：点选切换时经公开详情接口拉该资源的树，版本列表本身不背全部树
    const loadTree = async (shareId: string) => {
      treeLoading.value = true;
      selectedTree.value = null;
      try {
        const res = await getShareDetail(shareId);
        if (res?.isSuccess()) {
          selectedTree.value = res.getData()?.fileTree?.tree ?? null;
        }
      } catch {
        selectedTree.value = null;
      } finally {
        treeLoading.value = false;
      }
    };

    watch(
      () => selectedVersion.value?.id ?? "",
      (id) => {
        if (id) void loadTree(id);
      },
      { immediate: true },
    );

    const openLink = () => {
      const url = selectedVersion.value?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    };

    // 复制提取码（0924 用户需求）：clipboard API + execCommand 兜底，按钮文案 2s 反馈
    const copied = ref(false);
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;
    const copyExtractCode = async () => {
      const code = selectedVersion.value?.extractCode;
      if (!code) return;
      try {
        await navigator.clipboard.writeText(code);
      } catch {
        const ta = document.createElement("textarea");
        ta.value = code;
        ta.style.position = "fixed";
        ta.style.opacity = "0";
        document.body.appendChild(ta);
        ta.select();
        document.execCommand("copy");
        ta.remove();
      }
      copied.value = true;
      clearTimeout(copiedTimer);
      copiedTimer = setTimeout(() => {
        copied.value = false;
      }, 2000);
    };

    // 文件数：存储值 fileCount 不可信（历史坑），有树时递归现算，无树回退存储值
    const realFileCount = (node: any): number => {
      let n = 0;
      for (const child of node?.children ?? []) {
        n += child.type === "dir" ? realFileCount(child) : 1;
      }
      return n;
    };
    const fileCountLabel = computed(() => {
      if (selectedTree.value) return String(realFileCount(selectedTree.value));
      return selectedVersion.value?.fileCount != null ? String(selectedVersion.value.fileCount) : "未知";
    });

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
                  {/* 影片详情（0924）：TMDB 简介直接展示在头部 */}
                  {work.value.overview && <p class="share-work__overview">{work.value.overview}</p>}
                </div>
              </div>
            </header>

            <section class="share-work__versions-card">
              <div class="share-work__section-heading">
                <span>全部版本</span>
                <span class="share-work__section-tip">点击选中查看资源详情与文件树</span>
              </div>
              <div class="share-work__grid">
                {work.value.versions.map((v) => (
                  <div
                    key={v.id}
                    class={[
                      "share-work__cell",
                      { "share-work__cell--selected": v.id === selectedVersion.value?.id },
                    ]}
                    role="button"
                    tabindex={0}
                    onClick={() => selectVersion(v.id)}
                    onKeydown={(e: KeyboardEvent) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        selectVersion(v.id);
                      }
                    }}
                  >
                    {/* 0924 选中式：卡不再跳转/外跳，点击仅选中，明细与文件树在下方展示 */}
                    <ResourceCard item={v} seen={isSeen(v.id)} />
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

            {/* 选中资源明细（0924）：影片在该资源内的信息 + 资源文件树 */}
            {selectedVersion.value && (
              <section class="share-work__detail-card">
                <div class="share-work__section-heading">
                  <span>资源详情</span>
                </div>
                <div class="share-work__detail-info">
                  <dl class="share-work__detail-meta">
                    <div class="share-work__detail-item">
                      <dt>资源标题</dt>
                      <dd>{selectedVersion.value.title}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>平台</dt>
                      <dd>{PLATFORM_LABELS[selectedVersion.value.platform] ?? selectedVersion.value.platform}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>链接状态</dt>
                      <dd>{selectedVersion.value.linkStatus === LINK_STATUS.VALID ? "有效" : selectedVersion.value.linkStatus === LINK_STATUS.INVALID ? "已失效" : selectedVersion.value.linkStatus === LINK_STATUS.ERROR ? "检测异常" : "待检测"}</dd>
                    </div>
                    {(selectedVersion.value as { coveredSeasons?: number[] }).coveredSeasons?.length ? (
                      <div class="share-work__detail-item">
                        <dt>覆盖季</dt>
                        <dd>{formatSeasonCoverage((selectedVersion.value as { coveredSeasons?: number[] }).coveredSeasons)}</dd>
                      </div>
                    ) : null}
                    <div class="share-work__detail-item">
                      <dt>内容体积</dt>
                      <dd>{formatBytes(selectedVersion.value.totalSize) ?? "未知"}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>文件数</dt>
                      <dd>{fileCountLabel.value}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>收录时间</dt>
                      <dd>{formatDateTime(selectedVersion.value.createdAt)}</dd>
                    </div>
                    {selectedVersion.value.extractCode ? (
                      <div class="share-work__detail-item">
                        <dt>提取码</dt>
                        <dd>{selectedVersion.value.extractCode}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <div class="share-work__detail-actions">
                    {selectedVersion.value.extractCode && (
                      <Button class="share-work__copy" onClick={copyExtractCode}>
                        <Icon name={copied.value ? "ok-bold" : "copy"} />
                        {copied.value ? "已复制" : "复制提取码"}
                      </Button>
                    )}
                    {selectedVersion.value.url && (
                      <Button type="primary" class="share-work__open" onClick={openLink}>
                        <Icon name="link" />
                        打开网盘链接
                      </Button>
                    )}
                  </div>
                </div>
                <div class="share-work__tree">
                  <div class="share-work__section-heading">
                    <span>资源文件树</span>
                  </div>
                  {/* 固定高度容器：加载/空态/树三种状态渲染在同一容器内，切换选中不抖动 */}
                  <div class="share-work__tree-scroll">
                    {treeLoading.value ? (
                      <div class="share-work__tree-loading">
                        <Spin />
                      </div>
                    ) : selectedTree.value ? (
                      <FileTree node={selectedTree.value} />
                    ) : (
                      <div class="share-work__tree-empty">暂未获取到该资源的目录结构。</div>
                    )}
                  </div>
                </div>
              </section>
            )}
          </main>
        </div>
      );
    };
  },
});
