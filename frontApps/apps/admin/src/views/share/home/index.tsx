/**
 * Share Home - C 端首页（搜索 + 瀑布流 + 来源类型 Tab + 平台筛选）
 *
 * 网盘搜索主页，核心交互为搜索框 + 来源类型切换 + 平台筛选
 */

import {
  defineComponent,
  nextTick,
  onMounted,
  ref,
  computed,
  watch,
} from "vue";
import { onBeforeRouteLeave, useRoute, useRouter } from "vue-router";
import { Empty, Spin, Select, Input } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import { useShareStore } from "@/store/share";
import { ResourceCard } from "@pkg/ui";
import LandingHeader from "@/components/landing/LandingHeader";
import type { RouteMeta } from "@/router/routeMeta";
import { PLATFORM_OPTIONS, TMDB_GENRE_OPTIONS, YEAR_RANGE_OPTIONS, LINK_STATUS_LABEL } from "@/constants/share";
import { getShareTagTypes, listWorks, type ShareTagItem, type WorkCard, type WorkVersion } from "@/api/share";
import { useSeenResources } from "@/composables/useSeenResources";
import "./index.scss";

// 从详情页返回时恢复列表上下文（页码/搜索词/平台/滚动位置）。
// 仅在去往详情页时写入快照，其他离开目标清除，保证从导航重新进入时回到第一页。
const LIST_SNAPSHOT_KEY = "share-home:list-snapshot";
const LIST_SNAPSHOT_TTL = 10 * 60 * 1000;

interface ListSnapshot {
  page: number;
  keyword: string;
  platform: string;
  sort: string;
  scrollTop: number;
  savedAt: number;
}

function readListSnapshot(): ListSnapshot | null {
  try {
    const raw = sessionStorage.getItem(LIST_SNAPSHOT_KEY);
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as ListSnapshot;
    if (Date.now() - snapshot.savedAt > LIST_SNAPSHOT_TTL) return null;
    if (!Number.isInteger(snapshot.page) || snapshot.page < 1) return null;
    return snapshot;
  } catch {
    return null;
  }
}

export const routeMeta: RouteMeta = {
  title: "资源分享",
  icon: "Share",
  order: 8,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true,
};

export default defineComponent({
  name: "ShareHome",
  setup() {
    const store = useShareStore();
    const route = useRoute();
    const router = useRouter();
    const keyword = ref("");
    const selectedPlatform = ref("");
    const displayPage = ref(1);
    // FR-4 排序（白名单校验在后端，非法值自动回落 createdAt）
    const selectedSort = ref("createdAt");
    // FR-3b 已读标记（列表卡片透明度降权）
    const { has: isSeen } = useSeenResources();
    // 标签筛选（多选 AND：资源需同时拥有全部选中标签）
    const selectedTagIds = ref<string[]>([]);
    const tagList = ref<ShareTagItem[]>([]);

    const loadTags = async () => {
      const res = await getShareTagTypes();
      if (res?.isSuccess()) {
        tagList.value = (res.getData() ?? []).flatMap((t) => t.tags);
      }
    };

    const toggleTag = async (tagId: string) => {
      const index = selectedTagIds.value.indexOf(tagId);
      if (index > -1) selectedTagIds.value.splice(index, 1);
      else selectedTagIds.value.push(tagId);
      await loadPage(1);
    };

    const SORT_OPTIONS = [
      { label: "最新收录", value: "createdAt" },
      { label: "浏览最多", value: "viewCount" },
      { label: "最近更新", value: "updatedAt" },
      { label: "评分最高", value: "rating" },
    ];

    // R5 TMDB 元数据筛选（genre 白名单/年代区间映射 yearFrom-yearTo）
    const selectedGenre = ref("");
    const selectedYearRange = ref("");

    const yearRangeToParams = (value: string) => {
      if (!value) return {};
      if (value.endsWith("-")) return { yearFrom: Number(value.slice(0, -1)) };
      if (value.startsWith("-")) return { yearTo: Number(value.slice(1)) };
      const [from, to] = value.split("-");
      return { yearFrom: Number(from), yearTo: Number(to) };
    };

    const handleGenreChange = async (genre: string) => {
      selectedGenre.value = genre;
      await loadData();
    };

    const handleYearRangeChange = async (range: string) => {
      selectedYearRange.value = range;
      await loadData();
    };

    // R3 作品视图（独立数据源，不进列表快照）
    const viewMode = ref<"list" | "work">("list");
    const works = ref<WorkCard[]>([]);
    const worksTotal = ref(0);
    const worksPage = ref(1);
    const worksLoading = ref(false);
    const expandedTmdbId = ref<number | null>(null);
    const expandedVersions = ref<WorkVersion[]>([]);
    const expandedLoading = ref(false);

    const loadWorks = async (page = 1) => {
      worksLoading.value = true;
      try {
        const res = await listWorks({
          keyword: keyword.value || undefined,
          sort: selectedSort.value === "viewCount" ? "viewCount" : undefined,
          current: page,
          size: 20,
        });
        if (res?.isSuccess()) {
          const data = res.getData();
          works.value = data.records;
          worksTotal.value = data.total;
          worksPage.value = data.current;
        }
      } finally {
        worksLoading.value = false;
      }
    };

    const switchView = async (mode: "list" | "work") => {
      if (viewMode.value === mode) return;
      viewMode.value = mode;
      expandedTmdbId.value = null;
      expandedVersions.value = [];
      if (mode === "work") await loadWorks(1);
    };

    const toggleWorkExpand = async (work: WorkCard) => {
      if (!work.tmdbId) return;
      if (expandedTmdbId.value === work.tmdbId) {
        expandedTmdbId.value = null;
        expandedVersions.value = [];
        return;
      }
      expandedTmdbId.value = work.tmdbId;
      expandedVersions.value = [];
      expandedLoading.value = true;
      try {
        const res = await getWorkVersions(work.tmdbId);
        if (res?.isSuccess()) expandedVersions.value = res.getData()?.versions ?? [];
      } finally {
        expandedLoading.value = false;
      }
    };

    const worksTotalPages = computed(() => Math.max(1, Math.ceil(worksTotal.value / 20)));


    const totalPages = computed(() => {
      if (!store.total || !store.size) return 1;
      return Math.ceil(store.total / store.size);
    });
    const hasMore = computed(() => displayPage.value < totalPages.value);

    // 页码条折叠算法：始终含首末页与当前页邻域，其余以省略号折叠
    // 输出元素为 { type: 'page'|'ellipsis', page?: number, key: string }
    const pageItems = computed(() => {
      const total = totalPages.value;
      const current = displayPage.value;
      if (total <= 7) {
        return Array.from({ length: total }, (_, i) => ({
          type: "page" as const,
          page: i + 1,
          key: `p${i + 1}`,
        }));
      }
      const items: Array<
        { type: "page"; page: number; key: string } | { type: "ellipsis"; key: string }
      > = [{ type: "page", page: 1, key: "p1" }];
      const left = Math.max(2, current - 1);
      const right = Math.min(total - 1, current + 1);
      if (left > 2) items.push({ type: "ellipsis", key: "el" });
      for (let p = left; p <= right; p++) {
        items.push({ type: "page", page: p, key: `p${p}` });
      }
      if (right < total - 1) items.push({ type: "ellipsis", key: "er" });
      items.push({ type: "page", page: total, key: `p${total}` });
      return items;
    });

    watch(
      () => store.current,
      (val) => {
        displayPage.value = val;
      },
    );

    const scrollToTop = () => {
      document.querySelector(".main-layout__page-only")?.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    };

    const getScrollContainer = () =>
      document.querySelector<HTMLElement>(".main-layout__page-only");

    const saveListSnapshot = () => {
      const snapshot: ListSnapshot = {
        page: displayPage.value,
        keyword: keyword.value,
        platform: selectedPlatform.value,
        sort: selectedSort.value,
        scrollTop: getScrollContainer()?.scrollTop ?? 0,
        savedAt: Date.now(),
      };
      sessionStorage.setItem(LIST_SNAPSHOT_KEY, JSON.stringify(snapshot));
    };

    const clearListSnapshot = () =>
      sessionStorage.removeItem(LIST_SNAPSHOT_KEY);

    onBeforeRouteLeave((to) => {
      if (to.path.startsWith("/share/detail/")) {
        saveListSnapshot();
      } else {
        clearListSnapshot();
      }
    });

    const loadPage = async (page: number, restoreScrollTop?: number) => {
      await store.fetchList({
        keyword: keyword.value || undefined,
        platform: selectedPlatform.value || undefined,
        sort: selectedSort.value || undefined,
        tagIds: selectedTagIds.value.length ? selectedTagIds.value : undefined,
        genre: selectedGenre.value || undefined,
        ...yearRangeToParams(selectedYearRange.value),
        current: page,
        size: 30,
      });
      displayPage.value = store.current;
      if (restoreScrollTop === undefined) {
        scrollToTop();
        return;
      }
      // 恢复型加载：数据收缩导致该页已不存在时，兜底回第一页
      if (page > 1 && store.list.length === 0) {
        await loadPage(1);
        return;
      }
      await nextTick();
      getScrollContainer()?.scrollTo({ top: restoreScrollTop });
    };

    const loadData = async () => {
      await loadPage(1);
    };

    onMounted(async () => {
      // 标签条加载失败不阻断首查(搜索与列表比标签条更重要)
      await loadTags().catch(() => {});
      // 落地页搜索带词进入：显式用户意图，优先于快照恢复并强制回第一页重查
      const queryKeyword =
        typeof route.query.keyword === "string" ? route.query.keyword.trim() : "";
      if (queryKeyword) {
        keyword.value = queryKeyword;
        clearListSnapshot();
        await loadPage(1);
        return;
      }
      const snapshot = readListSnapshot()
      if (!snapshot) {
        await loadPage(1)
        return
      }
      keyword.value = snapshot.keyword
      selectedPlatform.value = snapshot.platform
      selectedSort.value = snapshot.sort || "createdAt"
      // FR-3a 返回不刷新：store 数据仍在（路由切换不销毁）且页码与快照一致 → 直接复用，
      // 不发请求（Network 无 /share/list）；store 为空（刷新/新标签）或页码错位 → 回退 fetch
      const storeMatches =
        store.list.length > 0 && store.current === snapshot.page
      if (storeMatches) {
        clearListSnapshot()
        await nextTick()
        getScrollContainer()?.scrollTo({ top: snapshot.scrollTop })
        return
      }
      clearListSnapshot()
      await loadPage(snapshot.page, snapshot.scrollTop)
    });

    const handleSearch = async () => {
      await loadData();
    };

    const handlePlatformChange = async (platform: string) => {
      selectedPlatform.value = platform;
      await loadData();
    };

    // FR-4 排序切换：回第一页重拉，排序状态随快照保存（返回时保持用户选的排序）
    // 注意：UiSelect 的 v-model 生效后 update:modelValue 先于 change 更新 selectedSort，
    // 这里不能再做 sort === selectedSort 同值守卫（会吞掉真实切换），同值点击由 rc-select 不派发 change 保证
    const handleSortChange = async (sort: string) => {
      selectedSort.value = sort;
      await loadData();
    };

    const handlePrev = async () => {
      if (displayPage.value <= 1 || store.loading) return;
      await loadPage(displayPage.value - 1);
    };

    const handleNext = async () => {
      if (store.loading || !hasMore.value) return;
      await loadPage(displayPage.value + 1);
    };

    const handleJumpPage = async (page: number) => {
      if (
        store.loading ||
        page === displayPage.value ||
        page < 1 ||
        page > totalPages.value
      ) {
        return;
      }
      await loadPage(page);
    };

    // P1：移动端跳页输入（回车提交，非法输入回显当前页）
    const jumpInput = ref("");
    const handleJumpInput = async () => {
      const parsed = Number.parseInt(jumpInput.value, 10);
      jumpInput.value = "";
      if (Number.isNaN(parsed)) return;
      const target = Math.min(Math.max(parsed, 1), totalPages.value);
      await handleJumpPage(target);
    };

    return () => (
      <div class="share-home">
        <LandingHeader />
        <section class="share-home__hero">
          <p>发现优质网盘资源，一键复制下载</p>

          <div class="share-home__search">
            <Input
              class="share-home__search-input"
              v-model={keyword.value}
              placeholder="搜索资源标题、描述..."
              size="large"
              onPressEnter={handleSearch}
            />
            <Select
              class="share-home__platform-select"
              v-model={selectedPlatform.value}
              options={PLATFORM_OPTIONS}
              size="large"
              placeholder="全部平台"
              onChange={handlePlatformChange}
            />
            <Select
              class="share-home__sort-select"
              v-model={selectedSort.value}
              options={SORT_OPTIONS}
              size="large"
              onChange={handleSortChange}
            />
            {/* R5 TMDB 元数据筛选：类型 + 年代 */}
            <Select
              class="share-home__genre-select"
              v-model={selectedGenre.value}
              options={TMDB_GENRE_OPTIONS}
              size="large"
              placeholder="全部类型"
              onChange={handleGenreChange}
            />
            <Select
              class="share-home__year-select"
              v-model={selectedYearRange.value}
              options={YEAR_RANGE_OPTIONS}
              size="large"
              placeholder="全部年份"
              onChange={handleYearRangeChange}
            />
            <button class="share-home__search-btn" onClick={handleSearch}>
              搜索
            </button>
          </div>
          {/* R3 视图切换：列表 / 作品聚合 */}
          <div class="share-home__view-switch" role="tablist">
            <button
              type="button"
              class={["share-home__view-btn", { "is-active": viewMode.value === "list" }]}
              onClick={() => switchView("list")}
            >
              资源列表
            </button>
            <button
              type="button"
              class={["share-home__view-btn", { "is-active": viewMode.value === "work" }]}
              onClick={() => switchView("work")}
            >
              按作品聚合
            </button>
          </div>
          {tagList.value.length > 0 && (
            <div class="share-home__tag-bar">
              {tagList.value.map((tag) => (
                <button
                  type="button"
                  key={tag.id}
                  class={[
                    "share-home__tag-chip",
                    { "share-home__tag-chip--active": selectedTagIds.value.includes(tag.id) },
                  ]}
                  onClick={() => toggleTag(tag.id)}
                >
                  {tag.name}
                </button>
              ))}
            </div>
          )}
        </section>

        {viewMode.value === "work" ? (
          /* R3 作品聚合视图：同 tmdbId 资源聚合为作品卡，展开显示全部版本 */
          <Spin spinning={worksLoading.value}>
            {works.value.length === 0 ? (
              <Empty description="暂无作品" />
            ) : (
              <>
                <div class="share-home__grid share-home__grid--work">
                  {works.value.map((work) => (
                    <div
                      key={work.id}
                      class={["share-home__work-card", { "is-expanded": expandedTmdbId.value === work.tmdbId }]}
                    >
                      <div
                        class="share-home__work-main"
                        onClick={() => toggleWorkExpand(work)}
                      >
                        {work.posterPath ? (
                          <img
                            class="share-home__work-poster"
                            src={tmdbImageUrl(work.posterPath)}
                            alt={work.title}
                            loading="lazy"
                          />
                        ) : (
                          <span class="share-home__work-poster is-empty" aria-hidden />
                        )}
                        <span class="share-home__work-info">
                          <span class="share-home__work-title">{work.title}</span>
                          <span class="share-home__work-meta">
                            {work.year ? `${work.year} 年 · ` : ""}
                            {work.rating ? `${Number(work.rating).toFixed(1)} 分 · ` : ""}
                            {work.viewCount} 次浏览
                          </span>
                          <span class="share-home__work-badge">
                            {work.versionCount} 个版本{work.tmdbId ? "" : "（未匹配作品）"}
                          </span>
                        </span>
                      </div>
                      {expandedTmdbId.value === work.tmdbId && (
                        <div class="share-home__work-versions">
                          {expandedLoading.value ? (
                            <Spin />
                          ) : (
                            expandedVersions.value.map((v) => (
                              <button
                                key={v.id}
                                type="button"
                                class="share-home__work-version"
                                onClick={(e: MouseEvent) => {
                                  e.stopPropagation();
                                  void router.push(`/share/detail/${v.id}`);
                                }}
                              >
                                <span class="share-home__work-version-title">{v.title}</span>
                                <span class="share-home__work-version-meta">
                                  {v.platform} · {LINK_STATUS_LABEL[v.linkStatus] ?? "未知"}
                                  {v.hasExtractCode ? " · 有码" : ""}
                                </span>
                              </button>
                            ))
                          )}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
                <nav class="share-home__pagination" aria-label="作品分页">
                  <button
                    class="share-home__page-btn"
                    disabled={worksPage.value <= 1 || worksLoading.value}
                    onClick={() => loadWorks(worksPage.value - 1)}
                  >
                    上一页
                  </button>
                  <span class="share-home__page-num share-home__page-num--active">
                    {worksPage.value} / {worksTotalPages.value}
                  </span>
                  <button
                    class="share-home__page-btn share-home__page-btn--primary"
                    disabled={worksLoading.value || worksPage.value >= worksTotalPages.value}
                    onClick={() => loadWorks(worksPage.value + 1)}
                  >
                    下一页
                  </button>
                </nav>
              </>
            )}
          </Spin>
        ) : (
        <Spin spinning={store.loading}>
          {store.list.length === 0 ? (
            <Empty description="暂无资源" />
          ) : (
            <>
              <div class="share-home__grid">
                {store.list.map((item) => (
                  <ResourceCard
                    key={item.id}
                    item={item}
                    to={`/share/detail/${item.id}`}
                    seen={isSeen(item.id)}
                  />
                ))}
              </div>
              {totalPages.value > 1 && (
                <>
                  {/* P0：桌面页码条（省略号折叠，点击直达） */}
                  <nav
                    class={{
                      "share-home__pagination": true,
                      "share-home__pagination--loading": store.loading,
                    }}
                    aria-label="分页导航"
                  >
                    <button
                      class="share-home__page-btn"
                      disabled={displayPage.value <= 1 || store.loading}
                      onClick={handlePrev}
                    >
                      上一页
                    </button>
                    <div class="share-home__page-numbers">
                      {pageItems.value.map((item) =>
                        item.type === "ellipsis" ? (
                          <span key={item.key} class="share-home__page-ellipsis">
                            …
                          </span>
                        ) : item.page === displayPage.value ? (
                          <span
                            key={item.key}
                            class="share-home__page-num share-home__page-num--active"
                            aria-current="page"
                          >
                            {item.page}
                          </span>
                        ) : (
                          <button
                            key={item.key}
                            class="share-home__page-num"
                            disabled={store.loading}
                            onClick={() => handleJumpPage(item.page!)}
                          >
                            {item.page}
                          </button>
                        ),
                      )}
                    </div>
                    <button
                      class="share-home__page-btn share-home__page-btn--primary"
                      disabled={store.loading || !hasMore.value}
                      onClick={handleNext}
                    >
                      {store.loading && displayPage.value > 1
                        ? "加载中..."
                        : "下一页"}
                    </button>
                  </nav>
                  {/* P1：移动端跳页（页码条在窄屏隐藏） */}
                  <div class="share-home__page-jump">
                    <button
                      class="share-home__page-btn"
                      disabled={displayPage.value <= 1 || store.loading}
                      onClick={handlePrev}
                    >
                      上一页
                    </button>
                    <span class="share-home__page-jump-label">
                      第
                      <input
                        class="share-home__page-jump-input"
                        type="number"
                        min={1}
                        max={totalPages.value}
                        value={jumpInput.value}
                        placeholder={String(displayPage.value)}
                        onInput={(e: Event) => {
                          jumpInput.value = (e.target as HTMLInputElement).value;
                        }}
                        onKeydown={(e: KeyboardEvent) => {
                          if (e.key === "Enter") handleJumpInput();
                        }}
                      />
                      / {totalPages.value} 页
                    </span>
                    <button
                      class="share-home__page-btn share-home__page-btn--primary"
                      disabled={store.loading || !hasMore.value}
                      onClick={handleNext}
                    >
                      下一页
                    </button>
                  </div>
                </>
              )}
            </>
          )}
        </Spin>
        )}
      </div>
    );
  },
});
