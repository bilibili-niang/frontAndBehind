/**
 * Share Home - C 端首页（搜索 + 筛选 + 资源列表/作品聚合双视图）
 *
 * 默认展示作品聚合视图（同 tmdbId 聚合为作品卡，复用 ResourceCard 卡片视觉），
 * 可切换回资源列表视图；筛选/排序/搜索按当前激活视图分发刷新
 */

import {
  defineComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
} from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { Empty, Pagination, Spin, Select, Input, ResourceCard } from "@pkg/ui";
import { useShareStore } from "@/store/share";
import LandingHeader from "@/components/landing/LandingHeader";
import type { RouteMeta } from "@/router/routeMeta";
import { PLATFORM_OPTIONS, TMDB_GENRE_OPTIONS, YEAR_RANGE_OPTIONS } from "@/constants/share";
import { getShareTagTypes, listWorks, type ShareTagItem, type WorkCard } from "@/api/share";
import { useSeenResources } from "@/composables/useSeenResources";
import WorkCardItem from "./components/WorkCardItem";
import "./index.scss";

// 从详情/作品页返回时恢复列表上下文（视图/页码/全部筛选/滚动位置）。
// 仅在去往详情类页面时写入快照，其他离开目标清除，保证从导航重新进入时回到首屏。
const LIST_SNAPSHOT_KEY = "share-home:list-snapshot";
const LIST_SNAPSHOT_TTL = 10 * 60 * 1000;

interface ListSnapshot {
  viewMode: "list" | "work";
  page: number;
  worksPage: number;
  keyword: string;
  platform: string;
  sort: string;
  genre: string;
  yearRange: string;
  tagIds: string[];
  // 离开时列表请求的筛选指纹：返回时比对，防止 store 里的旧筛选数据被误复用
  listFilterKey: string;
  scrollTop: number;
  savedAt: number;
}

const asString = (value: unknown) => (typeof value === "string" ? value : "");

function readListSnapshot(): ListSnapshot | null {
  try {
    const raw = sessionStorage.getItem(LIST_SNAPSHOT_KEY);
    if (!raw) return null;
    const snapshot = JSON.parse(raw) as ListSnapshot;
    if (Date.now() - snapshot.savedAt > LIST_SNAPSHOT_TTL) return null;
    if (!Number.isInteger(snapshot.page) || snapshot.page < 1) return null;
    return {
      viewMode: snapshot.viewMode === "list" ? "list" : "work",
      page: snapshot.page,
      worksPage:
        Number.isInteger(snapshot.worksPage) && snapshot.worksPage >= 1
          ? snapshot.worksPage
          : 1,
      keyword: asString(snapshot.keyword),
      platform: asString(snapshot.platform),
      sort: asString(snapshot.sort),
      genre: asString(snapshot.genre),
      yearRange: asString(snapshot.yearRange),
      tagIds: Array.isArray(snapshot.tagIds)
        ? snapshot.tagIds.filter((id) => typeof id === "string")
        : [],
      listFilterKey: asString(snapshot.listFilterKey),
      scrollTop: Number.isFinite(snapshot.scrollTop) ? snapshot.scrollTop : 0,
      savedAt: snapshot.savedAt,
    };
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

    // 窄屏（≤640，与 index.scss 断点一致）筛选控件降为 middle 规格，压缩筛选区高度
    const narrowQuery = window.matchMedia("(max-width: 640px)");
    const isNarrowViewport = ref(narrowQuery.matches);
    const syncNarrowViewport = () => {
      isNarrowViewport.value = narrowQuery.matches;
    };
    onMounted(() => {
      narrowQuery.addEventListener("change", syncNarrowViewport);
      window.addEventListener("resize", syncNarrowViewport);
    });
    onBeforeUnmount(() => {
      narrowQuery.removeEventListener("change", syncNarrowViewport);
      window.removeEventListener("resize", syncNarrowViewport);
    });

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
      await refreshActiveView();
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
      await refreshActiveView();
    };

    const handleYearRangeChange = async (range: string) => {
      selectedYearRange.value = range;
      await refreshActiveView();
    };

    // R3 作品视图（独立数据源，不进列表快照）；默认作品聚合，列表视图首次切换时才懒加载
    const viewMode = ref<"list" | "work">("work");
    const works = ref<WorkCard[]>([]);
    const worksTotal = ref(0);
    const worksPage = ref(1);
    const worksLoading = ref(false);
    // 首查完成标记：进入页面时列表为空 + loading=false 会闪「暂无」空态，
    // 首查出结果前必须渲染加载骨架，而不是空态
    const worksLoaded = ref(false);

    const loadWorks = async (page = 1, restoreScrollTop?: number) => {
      worksLoading.value = true;
      try {
        const res = await listWorks({
          keyword: keyword.value || undefined,
          sort: selectedSort.value || undefined,
          platform: selectedPlatform.value || undefined,
          genre: selectedGenre.value || undefined,
          ...yearRangeToParams(selectedYearRange.value),
          tagIds: selectedTagIds.value.length ? selectedTagIds.value : undefined,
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
        worksLoaded.value = true;
      }
      if (restoreScrollTop === undefined) {
        scrollToTop();
        return;
      }
      // 恢复型加载：数据收缩导致该页已不存在时，兜底回第一页
      if (page > 1 && works.value.length === 0) {
        await loadWorks(1);
        return;
      }
      await nextTick();
      getScrollContainer()?.scrollTo({ top: restoreScrollTop });
    };

    const switchView = async (mode: "list" | "work") => {
      if (viewMode.value === mode) return;
      viewMode.value = mode;
      if (mode === "work") {
        if (works.value.length === 0) await loadWorks(1);
      } else {
        await initListView();
      }
    };

    // 按当前激活视图分发刷新（两视图筛选参数同源，后端各自落地）
    const refreshActiveView = async () => {
      if (viewMode.value === "work") await loadWorks(1);
      else await loadData();
    };

    const scrollToTop = () => {
      document.querySelector(".main-layout__page-only")?.scrollTo({
        top: 0,
        behavior: "smooth",
      });
    };

    const getScrollContainer = () =>
      document.querySelector<HTMLElement>(".main-layout__page-only");

    // 当前全部筛选的指纹：快照里存一份，返回时与 store 数据比对防误复用
    const filterKey = () =>
      JSON.stringify([
        keyword.value,
        selectedPlatform.value,
        selectedSort.value,
        selectedGenre.value,
        selectedYearRange.value,
        selectedTagIds.value,
      ]);

    // 快照筛选 → refs（含视图模式；页码/滚动由各视图自己的恢复链路处理）
    const applySnapshotFilters = (snapshot: ListSnapshot) => {
      keyword.value = snapshot.keyword;
      selectedPlatform.value = snapshot.platform;
      selectedSort.value = snapshot.sort || "createdAt";
      selectedGenre.value = snapshot.genre;
      selectedYearRange.value = snapshot.yearRange;
      selectedTagIds.value = snapshot.tagIds;
      viewMode.value = snapshot.viewMode;
    };

    const saveListSnapshot = () => {
      const snapshot: ListSnapshot = {
        viewMode: viewMode.value,
        page: displayPage.value,
        worksPage: worksPage.value,
        keyword: keyword.value,
        platform: selectedPlatform.value,
        sort: selectedSort.value,
        genre: selectedGenre.value,
        yearRange: selectedYearRange.value,
        tagIds: [...selectedTagIds.value],
        listFilterKey: filterKey(),
        scrollTop: getScrollContainer()?.scrollTop ?? 0,
        savedAt: Date.now(),
      };
      sessionStorage.setItem(LIST_SNAPSHOT_KEY, JSON.stringify(snapshot));
    };

    const clearListSnapshot = () =>
      sessionStorage.removeItem(LIST_SNAPSHOT_KEY);

    onBeforeRouteLeave((to) => {
      // 作品卡进 /share/work/:tmdbId（未匹配作品直接进 /share/detail/:id），两条路都要保留现场
      if (
        to.path.startsWith("/share/detail/") ||
        to.path.startsWith("/share/work/")
      ) {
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

    // 列表视图懒初始化（默认展示作品聚合，首次切到列表才恢复快照/发请求）
    const listInitialized = ref(false);
    // 首查完成标记：出结果前渲染骨架而不是「暂无资源」空态（同作品视图）
    const listLoaded = ref(false);
    const initListView = async () => {
      if (listInitialized.value) {
        listLoaded.value = true;
        return;
      }
      listInitialized.value = true;
      try {
        const snapshot = readListSnapshot();
        if (!snapshot) {
          await loadPage(1);
          return;
        }
        applySnapshotFilters(snapshot);
        // FR-3a 返回不刷新：store 数据仍在（路由切换不销毁）且页码与筛选指纹一致 → 直接复用，
        // 不发请求（Network 无 /share/list）；store 为空（刷新/新标签）或页码/筛选错位 → 回退 fetch
        const storeMatches =
          store.list.length > 0 &&
          store.current === snapshot.page &&
          filterKey() === snapshot.listFilterKey;
        if (storeMatches) {
          // 复用 store 数据时页码指示也要回到快照页（displayPage 是新组件实例的 ref，默认 1）
          displayPage.value = snapshot.page;
          clearListSnapshot();
          await nextTick();
          getScrollContainer()?.scrollTo({ top: snapshot.scrollTop });
          return;
        }
        clearListSnapshot();
        await loadPage(snapshot.page, snapshot.scrollTop);
      } finally {
        listLoaded.value = true;
      }
    };

    onMounted(async () => {
      // 标签条加载失败不阻断首查(搜索与列表比标签条更重要)
      await loadTags().catch(() => {});
      // 落地页搜索带词进入：显式用户意图，直接按词检索作品，且不让旧快照覆盖关键词
      const queryKeyword =
        typeof route.query.keyword === "string" ? route.query.keyword.trim() : "";
      if (queryKeyword) {
        keyword.value = queryKeyword;
        clearListSnapshot();
        await loadWorks(1);
        return;
      }
      // 详情/作品页返回：恢复快照筛选与视图模式，再按视图走各自的数据+滚动恢复
      const snapshot = readListSnapshot();
      if (snapshot) applySnapshotFilters(snapshot);
      if (viewMode.value === "list") {
        // 列表视图：页码/滚动/防陈旧校验在 initListView 内消费快照
        await initListView();
        return;
      }
      if (snapshot) {
        // 作品视图：按快照页码与滚动位置恢复；快照到此消费完毕
        clearListSnapshot();
        await loadWorks(snapshot.worksPage, snapshot.scrollTop);
        return;
      }
      await loadWorks(1);
    });

    const handleSearch = async () => {
      await refreshActiveView();
    };

    const handlePlatformChange = async (platform: string) => {
      selectedPlatform.value = platform;
      await refreshActiveView();
    };

    // FR-4 排序切换：回第一页重拉，排序状态随快照保存（返回时保持用户选的排序）
    // 注意：UiSelect 的 v-model 生效后 update:modelValue 先于 change 更新 selectedSort，
    // 这里不能再做 sort === selectedSort 同值守卫（会吞掉真实切换），同值点击由 rc-select 不派发 change 保证
    const handleSortChange = async (sort: string) => {
      selectedSort.value = sort;
      await refreshActiveView();
    };

    // 分页统一走 @pkg/ui 的 Pagination（fork ant-design-vue 封装）：
    // 资源列表标准模式（页码折叠 + 快速跳页），作品聚合 simple 模式
    const handlePageChange = (page: number) => {
      if (store.loading || page === displayPage.value) return;
      void loadPage(page);
    };

    const handleWorksPageChange = (page: number) => {
      if (worksLoading.value || page === worksPage.value) return;
      void loadWorks(page);
    };

    // 首查加载骨架：与卡片网格同 3:4 比例的呼吸占位块
    const SKELETON_COUNT = 12;
    const renderSkeletons = () =>
      Array.from({ length: SKELETON_COUNT }, (_, i) => (
        <div key={i} class="share-home__skeleton" />
      ));

    return () => (
      <div class="share-home">
        <LandingHeader />
        <section class="share-home__hero">
          <div class="share-home__search">
            <Input
              class="share-home__search-input"
              v-model={keyword.value}
              placeholder="搜索资源标题、描述..."
              size={isNarrowViewport.value ? "middle" : "large"}
              onPressEnter={handleSearch}
            />
            <Select
              class="share-home__platform-select"
              v-model={selectedPlatform.value}
              options={PLATFORM_OPTIONS}
              size={isNarrowViewport.value ? "middle" : "large"}
              placeholder="全部平台"
              onChange={handlePlatformChange}
            />
            <Select
              class="share-home__sort-select"
              v-model={selectedSort.value}
              options={SORT_OPTIONS}
              size={isNarrowViewport.value ? "middle" : "large"}
              onChange={handleSortChange}
            />
            {/* R5 TMDB 元数据筛选：类型 + 年代 */}
            <Select
              class="share-home__genre-select"
              v-model={selectedGenre.value}
              options={TMDB_GENRE_OPTIONS}
              size={isNarrowViewport.value ? "middle" : "large"}
              placeholder="全部类型"
              onChange={handleGenreChange}
            />
            <Select
              class="share-home__year-select"
              v-model={selectedYearRange.value}
              options={YEAR_RANGE_OPTIONS}
              size={isNarrowViewport.value ? "middle" : "large"}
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
          /* R3 作品聚合视图：与资源列表同款卡片网格，点卡片进入作品详情页 */
          <Spin spinning={worksLoading.value}>
            {!worksLoaded.value ? (
              <div class="share-home__grid" aria-busy="true">
                {renderSkeletons()}
              </div>
            ) : works.value.length === 0 ? (
              <Empty description="暂无作品" />
            ) : (
              <>
                <div class="share-home__grid">
                  {works.value.map((work) => (
                    <WorkCardItem key={work.id} work={work} />
                  ))}
                </div>
                {worksTotal.value > 20 && (
                  <Pagination
                    class="share-home__pagination"
                    simple
                    current={worksPage.value}
                    pageSize={20}
                    total={worksTotal.value}
                    onChange={handleWorksPageChange}
                  />
                )}
              </>
            )}
          </Spin>
        ) : (
        <Spin spinning={store.loading}>
          {!listLoaded.value ? (
            <div class="share-home__grid" aria-busy="true">
              {renderSkeletons()}
            </div>
          ) : store.list.length === 0 ? (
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
              {store.total > store.size && (
                <Pagination
                  class="share-home__pagination"
                  current={displayPage.value}
                  pageSize={store.size}
                  total={store.total}
                  showSizeChanger={false}
                  showQuickJumper
                  onChange={handlePageChange}
                />
              )}
            </>
          )}
        </Spin>
        )}
      </div>
    );
  },
});
