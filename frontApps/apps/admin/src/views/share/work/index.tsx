/**
 * Share Work - 影片详情页（一部影片的全部网盘资源聚合）
 *
 * 交互（0924 用户需求两轮迭代）：首页一影片一卡点进本页；「全部版本」卡片为**选中式**——
 * 点击选中（高亮）而非跳转，选中后在下方展示该资源明细（平台/覆盖季/体积/提取码/打开链接）
 * 与资源文件树（点选时懒加载，避免版本列表一次性背全部树）。
 * :key 兼容影片键（e:/t: 3 段，首页卡主形态）/ 条目 id / 完整组键 / 旧 tmdbId 深链
 * 0925：管理员登录时明细卡内挂 ShareResourceActions 操作组——选中资源经管理端详情接口
 * 拉全量记录（C 端版本行缺 status/tags，标签编辑会静默清空；管理端接口下架态仍可访问）
 */
import { computed, defineAsyncComponent, defineComponent, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Button, Empty, Icon, ResourceCard, Spin } from "@pkg/ui";
import { isPlayableVideoNode, usePermissionStore, type FileTreeNode } from "@pkg/core";
import { useModalHost } from "@/composables/useModalHost";
import ContentList, { type ContentWork } from "../components/ContentList";
import { useSeoMeta } from "@/composables/useSeoMeta";
import { useQuarkPlay } from "../useQuarkPlay";
import {
  getWorkVersions,
  getItemVersions,
  getShareDetail,
  adminGetShareDetail,
  adminGetItemVersions,
  reportShareView,
  type ItemVersions,
  type ItemVersionsAdmin,
  type WorkVersions,
  type ShareItem,
} from "@/api/share";
import { KIND_TAG_LABEL, LINK_STATUS, PLATFORM_LABELS, SHARE_STATUS } from "@/constants/share";
import { tmdbImageUrl } from "@pkg/utils";
import LandingHeader from "@/components/landing/LandingHeader";
// 管理员操作组异步加载：仅 admin 渲染，C 端访客不背这份组件图（含 AI 识别/手动匹配/标签编辑等重依赖）
const ShareResourceActions = defineAsyncComponent(() => import("@/components/ShareResourceActions"));
const QuarkSaveModal = defineAsyncComponent(() => import("./components/QuarkSaveModal"));
import { SHARE_HOME_LIST_SNAPSHOT_KEY } from "@/views/share/home";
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
    const work = ref<(WorkVersions & { overview?: string | null }) | ItemVersions | ItemVersionsAdmin | null>(null);
    const { has: isSeen } = useSeenResources();
    const permissionStore = usePermissionStore();
    const modalHost = useModalHost();

    // 管理员走管理端口径版本列表（下架/无树成员可见、版本行带 status），离线卡在网格内可见可管理；
    // legacyTmdbId 深链无管理端镜像，维持公开口径（选中资源的操作组走管理端详情兜底，不受影响）。
    // silent（管理员操作后刷新）：失败保留现数据不翻 404，加载态不闪烁
    const loadWork = async (opts?: { silent?: boolean }) => {
      if (!opts?.silent) {
        loading.value = true;
        notFound.value = false;
      }
      try {
        const target = routeKeyTarget.value;
        const res =
          target.kind === "legacyTmdbId"
            ? await getWorkVersions(target.tmdbId)
            : target.kind === "unknown"
              ? null
              : permissionStore.isAdmin
                ? await adminGetItemVersions(target.key)
                : await getItemVersions(target.key);
        if (res?.isSuccess() && res.getData()) {
          work.value = res.getData();
          notFound.value = !work.value?.versions?.length;
        } else if (!opts?.silent) {
          notFound.value = true;
        }
      } catch {
        if (!opts?.silent) notFound.value = true;
      } finally {
        loading.value = false;
      }
    };

    // SEO 深化（2026-10-09）：作品页动态 meta + JSON-LD——title/overview/poster 随作品数据响应式更新
    useSeoMeta(() => {
      const val = work.value as (WorkVersions & { overview?: string | null }) | null
      if (!val) return { title: '作品详情', description: '攒点工具网盘资源作品详情' }
      const title = (val as any).tmdbTitle || (val as any).title || '作品详情'
      const desc = String((val as any).overview || '').slice(0, 160)
      return {
        title: `${title} - 攒点工具网盘资源`,
        description: desc || `${title}的网盘资源聚合，共 ${val.versions?.length ?? 0} 个可用版本`,
        image: val.posterPath ? tmdbImageUrl(val.posterPath) : undefined,
        url: `/share/work/${route.params.key as string}`,
        type: 'website',
        siteName: '攒点工具',
        locale: 'zh_CN'
      }
    })

    const JSONLD_EL_ID = 'seo-jsonld-share-work';
    watch(work, (val) => {
      document.getElementById(JSONLD_EL_ID)?.remove();
      if (!val) return;
      const meta = val as (WorkVersions & { kind?: string });
      const ld = {
        '@context': 'https://schema.org',
        '@type': meta.kind === 'game' ? 'VideoGame' : meta.kind === 'tv' ? 'TVSeries' : 'Movie',
        name: (meta as any).tmdbTitle || (meta as any).title,
        description: (meta as any).overview || undefined,
        image: meta.posterPath ? tmdbImageUrl(meta.posterPath) : undefined,
        ...(meta.rating ? { aggregateRating: { '@type': 'AggregateRating', ratingValue: meta.rating, bestRating: 10 } } : {})
      };
      if (!ld.name) return;
      const el = document.createElement('script');
      el.type = 'application/ld+json';
      el.id = JSONLD_EL_ID;
      el.textContent = JSON.stringify(ld);
      document.head.appendChild(el);
    });
    onBeforeUnmount(() => document.getElementById(JSONLD_EL_ID)?.remove());

    onMounted(() => {
      void loadWork();
    });

    watch(routeKey, () => {
      void loadWork();
    });

    // 头部海报地址（作品接口无 TMDB 全量元数据，不强行套 MediaPosterCard）。
    // posterPath 是 TMDB 相对路径，必须经 tmdbImageUrl 走后端代理拼接（直拼相对路径会 404 裂图）
    const posterUrl = computed(() => tmdbImageUrl(work.value?.posterPath) ?? "");

    // 作品类型文案（0926）：作品页此前无类型标识，游戏/影视/书籍无法分辨；
    // 复用管理端 KIND_TAG_LABEL 文案（movie/tv/game/book/...），legacy works 接口无 kind 时不渲染
    const kindLabel = computed(() => {
      const kind = (work.value as { kind?: string } | null)?.kind;
      return kind ? (KIND_TAG_LABEL[kind]?.label ?? null) : null;
    });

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
    const selectedTruncated = ref(false);
    const selectedWorks = ref<ContentWork[]>([]);
    const treeLoading = ref(false);
    // 选中资源的管理端完整记录（0925 管理员操作组）：C 端版本行没有 status/tags/manualMatch，
    // 缺了会让操作组下架后不翻转、标签编辑器静默清空已有标签——管理员选中时经管理端详情补齐
    const selectedAdminDetail = ref<ShareItem | null>(null);

    const selectVersion = (id: string) => {
      selectedId.value = id;
    };

    // 选中资源懒加载：非管理员走公开详情接口只取文件树；管理员走管理端详情接口
    // （树 + 管理字段一次拿全，且下架/离线态仍可访问，公开接口会 404）
    let selectReqSeq = 0;
    // 详情预取（2026-10-13 链路优化）：CF Tunnel 公网单程 1~2s，把请求提前到 hover/按下动作；
    // 缓存 Promise 本身，loadSelected 真正调用时复用同一请求（selectReqSeq 仍防切换竞态）
    const detailPrefetch = new Map<string, Promise<any>>();
    // 管理员操作（下架/刮削/标签等）会让缓存的详情失效，操作后必须清掉再重拉
    const invalidateDetailCache = (shareId?: string) => {
      if (shareId) detailPrefetch.delete(shareId);
      else detailPrefetch.clear();
    };
    const prefetchDetail = (shareId: string) => {
      if (detailPrefetch.has(shareId)) return detailPrefetch.get(shareId)!;
      const p = (permissionStore.isAdmin ? adminGetShareDetail(shareId) : getShareDetail(shareId))
        .then((res: any) => (res?.isSuccess() ? res.getData() : null))
        .catch(() => null);
      detailPrefetch.set(shareId, p);
      // 失败不缓存负结果，允许下次点击重试
      p.catch(() => detailPrefetch.delete(shareId));
      return p;
    };
    const loadSelected = async (shareId: string) => {
      const seq = ++selectReqSeq;
      treeLoading.value = true;
      selectedTree.value = null;
      selectedAdminDetail.value = null;
      try {
        // 复用预取（无预取时此处发起请求，行为同旧）
        const detail = await prefetchDetail(shareId) as ShareItem | null;
        if (seq !== selectReqSeq) return;
        selectedAdminDetail.value = permissionStore.isAdmin ? detail : null;
        selectedTree.value = detail?.fileTree?.tree ?? null;
        selectedTruncated.value = Boolean(detail?.fileTree?.truncated);
        // 匹配条目（works 叠加树的数据源）：shareItems 优先（item 化边含证据路径），worksFilms 兜底同详情页口径
        const items = ((detail?.shareItems ?? []) as any[]).length
          ? (detail!.shareItems as any[])
          : ((detail?.worksFilms ?? []) as any[]);
        selectedWorks.value = items.map((it) => ({
          title: it.title,
          posterPath: it.posterPath,
          overview: it.overview,
          year: it.year,
          voteAverage: it.voteAverage,
          seasonNumber: it.seasonNumber,
          itemPaths: it.evidence?.paths ?? [],
        }));
      } catch {
        if (seq !== selectReqSeq) return;
        selectedTree.value = null;
        selectedWorks.value = [];
      } finally {
        if (seq === selectReqSeq) treeLoading.value = false;
      }
    };

    // 浏览计数（2026-10-11 方案2）：C 端作品页显式上报，每资源每次进页只计一次——
    // 自动选中首版本与手动点选都算浏览，切回已计资源不重复计；管理员浏览不计数
    // （与 adminDetail「后台不增加浏览量」口径一致）。计数失败静默，不打扰浏览
    const countedShareIds = new Set<string>();
    const reportViewOnce = (shareId: string) => {
      if (permissionStore.isAdmin || countedShareIds.has(shareId)) return;
      countedShareIds.add(shareId);
      void reportShareView(shareId).catch(() => {});
    };

    watch(
      () => selectedVersion.value?.id ?? "",
      (id) => {
        if (!id) return;
        void loadSelected(id);
        reportViewOnce(id);
      },
      { immediate: true },
    );

    // 文件树在线播放（夸克 cookie 链路）：与详情页共用 composable
    const { openPlayModal, prefetchPlayUrl } = useQuarkPlay();
    const handlePlayFile = (node: { fid: string | null; name: string }) => {
      const record = selectedRecord.value;
      if (!record) return;
      void openPlayModal(record.id, { fid: node.fid, name: node.name }, {
        videoTitle: work.value?.title || record.title,
        posterPath: record.posterPath ?? work.value?.posterPath ?? null,
        platform: record.platform,
      });
    };
    // 播放地址预取（2026-10-17 方案B）：hover/按下播放钮提前发起 play-url（10~20s 全链路前置）
    const handlePlayPrefetch = (node: { fid: string | null; name: string }) => {
      const record = selectedRecord.value;
      if (!record || !node.fid) return;
      prefetchPlayUrl(record.id, node.fid);
    };

    // 明细卡「在线播放」：树中第一个可播视频（QUARK + 有 fid + 视频扩展名，与行内播放钮同判定）
    const firstPlayable = computed<FileTreeNode | null>(() => {
      const platform = selectedRecord.value?.platform ?? null;
      if (!platform || !selectedTree.value) return null;
      const walk = (node: FileTreeNode): FileTreeNode | null => {
        if (isPlayableVideoNode(node, platform)) return node;
        for (const child of node.children ?? []) {
          const hit = walk(child);
          if (hit) return hit;
        }
        return null;
      };
      return walk(selectedTree.value);
    });
    const handlePlayFirst = () => {
      const node = firstPlayable.value;
      const record = selectedRecord.value;
      if (!node?.fid || !record) return;
      void openPlayModal(record.id, { fid: node.fid, name: node.name }, {
        videoTitle: work.value?.title || record.title,
        posterPath: record.posterPath ?? work.value?.posterPath ?? null,
        platform: record.platform,
      });
    };

    // 明细卡展示记录：管理端详情字段（status/extractCode/url/linkStatus/tags）覆盖版本行同名字段；
    // 版本行聚合字段（totalSize/fileCount/coveredSeasons）管理端不返回，原样保留
    const selectedRecord = computed<ShareItem | null>(() => {
      const version = selectedVersion.value;
      if (!version) return null;
      if (!selectedAdminDetail.value) return version as unknown as ShareItem;
      return { ...version, ...selectedAdminDetail.value } as unknown as ShareItem;
    });

    // 硬删除成功：失效首页列表快照（防快照恢复出死链卡片）并静默重拉版本列表——
    // 选中版本已被物理删除，refreshSelected 会打 404；重拉后选中自动落回首个版本
    const handlePurged = () => {
      sessionStorage.removeItem(SHARE_HOME_LIST_SNAPSHOT_KEY);
      invalidateDetailCache(selectedVersion.value?.id);
      void loadWork({ silent: true });
    };

    // 保存到网盘（2026-10-14 夸克资源管理员转存）：弹窗内勾选文件树节点 + 选目标文件夹，
    // 最近使用的目标文件夹存浏览器（最多 5 个，弹窗组件内自管理）
    const openQuarkSave = () => {
      const record = selectedRecord.value;
      if (!record) return;
      modalHost.open({
        title: "保存资源到夸克网盘",
        width: 860,
        content: (close) => <QuarkSaveModal record={record} onClose={close} />
      });
    };

    // 硬刷新竞态：initPermission 异步返回前 loadWork 可能已按 C 端口径拉取——
    // 下架卡被过滤、详情缺管理字段。admin 身份就绪后按管理端口径重拉一次
    watch(
      () => permissionStore.isLoaded && permissionStore.isAdmin,
      (adminReady) => {
        if (!adminReady || !work.value) return;
        invalidateDetailCache();
        void loadWork({ silent: true });
        const id = selectedVersion.value?.id;
        if (id) void loadSelected(id);
      }
    );

    // 管理员操作后的刷新（skill 刷新语义）：管理端详情优先更新选中明细，随后静默重拉
    // 管理端口径版本列表（下架卡仍留在网格，仅徽章/降透明度变化，选中不跳走）；
    // 详情拉取失败（已删除等）回退重拉列表，选中自动落回首个在线版本
    const refreshSelected = async () => {
      const id = selectedVersion.value?.id;
      if (!id) return;
      invalidateDetailCache(id);
      if (permissionStore.isAdmin) {
        try {
          const res = await adminGetShareDetail(id);
          if (res?.isSuccess() && res.getData()) {
            selectedAdminDetail.value = res.getData();
            selectedTree.value = res.getData()?.fileTree?.tree ?? null;
            const fresh = res.getData();
            selectedWorks.value = (((fresh.shareItems ?? []) as any[]).length
              ? (fresh.shareItems as any[])
              : ((fresh.worksFilms ?? []) as any[])
            ).map((it) => ({
              title: it.title,
              posterPath: it.posterPath,
              overview: it.overview,
              year: it.year,
              voteAverage: it.voteAverage,
              seasonNumber: it.seasonNumber,
              itemPaths: it.evidence?.paths ?? [],
            }));
            await loadWork({ silent: true });
            return;
          }
        } catch {
          // 管理端拉取失败（已删除）走下方回退
        }
      }
      await loadWork();
    };

    const openLink = () => {
      const url = selectedRecord.value?.url;
      if (url) window.open(url, "_blank", "noopener,noreferrer");
    };

    // 复制提取码（0924 用户需求）：clipboard API + execCommand 兜底，按钮文案 2s 反馈
    const copied = ref(false);
    let copiedTimer: ReturnType<typeof setTimeout> | undefined;
    const copyExtractCode = async () => {
      const code = selectedRecord.value?.extractCode;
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
    // 根节点本身是文件（2026-10-09 单文件分享不包合成目录壳）时直接计 1
    const realFileCount = (node: any): number => {
      if (node?.type === "file") return 1;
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

    // 无树原因标注（2026-10-04）：磁力天然无树 / 失效链取不到 / 缺码锁树 / 未探测可补——
    // 替代干巴巴的「暂未获取到目录结构」，管理员一眼知道该不该补
    const treeEmptyReason = computed(() => {
      const rec = selectedRecord.value;
      if (!rec) return "暂未获取到该资源的目录结构。";
      if (rec.platform === "MAGNET") return "磁力/电驴资源：链接有效但无网盘目录结构（DHT 元数据不可得）。";
      if (Number(rec.linkStatus) === LINK_STATUS.INVALID) return "链接已失效，无法获取目录结构。";
      if (Number(rec.linkStatus) === LINK_STATUS.VALID)
        return "链接有效但目录不可访问（缺提取码或分享受限），未能获取目录结构。";
      if (Number(rec.linkStatus) === LINK_STATUS.UNCHECKED || Number(rec.linkStatus) === LINK_STATUS.ERROR)
        return "链接尚未探测成功，可执行「检测链接」「更新文件树」补齐。";
      return "暂未获取到该资源的目录结构。";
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
                    {kindLabel.value && (
                      <span class="share-work__kind-chip">{kindLabel.value}</span>
                    )}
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
                      {
                        "share-work__cell--selected": v.id === selectedVersion.value?.id,
                        "share-work__cell--offline":
                          Number((v as { status?: number }).status) === SHARE_STATUS.OFFLINE,
                      },
                    ]}
                    role="button"
                    tabindex={0}
                    onPointerdown={() => prefetchDetail(v.id)}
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
                    {/* 管理端口径（0925）：下架版本在组内可见可管理，左上角状态徽章 */}
                    {Number((v as { status?: number }).status) === SHARE_STATUS.OFFLINE && (
                      <span class="share-work__cell-offline">已下架</span>
                    )}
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

            {/* 选中资源明细（0924）：影片在该资源内的信息 + 资源文件树；0925 管理员操作组挂在明细与文件树之间 */}
            {selectedVersion.value && (
              <section class="share-work__detail-card">
                <div class="share-work__section-heading">
                  <span>资源详情</span>
                </div>
                <div class="share-work__detail-info">
                  <dl class="share-work__detail-meta">
                    <div class="share-work__detail-item">
                      <dt>资源标题</dt>
                      <dd>{selectedRecord.value?.title}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>平台</dt>
                      <dd>{PLATFORM_LABELS[selectedRecord.value?.platform ?? ""] ?? selectedRecord.value?.platform}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>链接状态</dt>
                      <dd>{selectedRecord.value?.linkStatus === LINK_STATUS.VALID ? "有效" : selectedRecord.value?.linkStatus === LINK_STATUS.INVALID ? "已失效" : selectedRecord.value?.linkStatus === LINK_STATUS.ERROR ? "检测异常" : "待检测"}</dd>
                    </div>
                    {(selectedRecord.value as { coveredSeasons?: number[] } | null)?.coveredSeasons?.length ? (
                      <div class="share-work__detail-item">
                        <dt>覆盖季</dt>
                        <dd>{formatSeasonCoverage((selectedRecord.value as unknown as { coveredSeasons?: number[] }).coveredSeasons)}</dd>
                      </div>
                    ) : null}
                    <div class="share-work__detail-item">
                      <dt>内容体积</dt>
                      <dd>{formatBytes((selectedRecord.value as { totalSize?: number | null } | null)?.totalSize) ?? "未知"}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>文件数</dt>
                      <dd>{fileCountLabel.value}</dd>
                    </div>
                    <div class="share-work__detail-item">
                      <dt>收录时间</dt>
                      <dd>{formatDateTime(selectedRecord.value?.createdAt)}</dd>
                    </div>
                    {selectedRecord.value?.extractCode ? (
                      <div class="share-work__detail-item">
                        <dt>提取码</dt>
                        <dd>{selectedRecord.value.extractCode}</dd>
                      </div>
                    ) : null}
                  </dl>
                  <div class="share-work__detail-actions">
                    {permissionStore.isAdmin && firstPlayable.value && (
                      <Button
                        type="primary"
                        class="share-work__play"
                        onMouseenter={() => handlePlayPrefetch(firstPlayable.value!)}
                        onPointerdown={() => handlePlayPrefetch(firstPlayable.value!)}
                        onClick={handlePlayFirst}
                      >
                        在线播放
                      </Button>
                    )}
                    {selectedRecord.value?.extractCode && (
                      <Button class="share-work__copy" onClick={copyExtractCode}>
                        <Icon name={copied.value ? "ok-bold" : "copy"} />
                        {copied.value ? "已复制" : "复制提取码"}
                      </Button>
                    )}
                    {selectedRecord.value?.url && (
                      <Button type="primary" class="share-work__open" onClick={openLink}>
                        <Icon name="link" />
                        打开网盘链接
                      </Button>
                    )}
                  </div>
                </div>
                {permissionStore.isAdmin && selectedRecord.value && (
                  <div class="share-work__admin-bar">
                    <ShareResourceActions
                      record={selectedRecord.value}
                      onChanged={refreshSelected}
                      enableHardDelete
                      onPurged={handlePurged}
                      navigateToWorkAfterAiReview
                      onQuarkSave={openQuarkSave}
                    />
                  </div>
                )}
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
                      <ContentList
                        tree={selectedTree.value}
                        works={selectedWorks.value}
                        truncated={selectedTruncated.value}
                        platform={selectedRecord.value?.platform ?? null}
                        onPlayFile={permissionStore.isAdmin ? handlePlayFile : undefined}
                        onPlayPrefetch={permissionStore.isAdmin ? handlePlayPrefetch : undefined}
                      />
                    ) : (
                      <div class="share-work__tree-empty">{treeEmptyReason.value}</div>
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
