/**
 * Share Home - C 端首页（搜索 + 筛选 + 作品聚合列表）
 *
 * 仅作品聚合视图（同 tmdbId 聚合为作品卡，WorkCardItem 卡片视觉）；
 * 筛选/排序/搜索直接刷新作品列表
 */

import {
  computed,
  defineComponent,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
} from "vue";
import { onBeforeRouteLeave, useRoute } from "vue-router";
import { Button, Empty, Spin, Select, Input, Pagination } from "@pkg/ui";
import LandingHeader from "@/components/landing/LandingHeader";
import type { RouteMeta } from "@/router/routeMeta";
import { PLATFORM_LABELS, TMDB_GENRE_OPTIONS, YEAR_RANGE_OPTIONS } from "@/constants/share";
import { getShareTagTypes, listSharePlatforms, listItems, type ShareTagItem, type ShareItemCard } from "@/api/share";
import WorkCardItem from "./components/WorkCardItem";
import "./index.scss";

// 每页条数默认值：列表请求与分页器共用（0924 用户需求：分页器支持改条数）
const PAGE_SIZE = 20;

// 从作品页返回时恢复列表上下文（页码/全部筛选/滚动位置）。
// 仅在去往作品页时写入快照，其他离开目标清除，保证从导航重新进入时回到首屏。
const LIST_SNAPSHOT_KEY = "share-home:list-snapshot";
const LIST_SNAPSHOT_TTL = 10 * 60 * 1000;

interface ListSnapshot {
  page: number;
  keyword: string;
  platform: string;
  sort: string;
  genre: string;
  yearRange: string;
  tagId: string;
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
      page: snapshot.page,
      keyword: asString(snapshot.keyword),
      platform: asString(snapshot.platform),
      sort: asString(snapshot.sort),
      genre: asString(snapshot.genre),
      yearRange: asString(snapshot.yearRange),
      tagId: asString(snapshot.tagId),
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
    const route = useRoute();
    const keyword = ref("");
    const selectedPlatform = ref("");
    // 平台筛选项动态化（2026-09-19）：按库内实际有资源的平台生成，避免「选中即空结果」的死选项；
    // 加载失败回落全平台常量（PLATFORM_OPTIONS 语义）
    const platformOptions = ref([{ value: "", label: "全部平台" }]);
    const loadPlatformOptions = async () => {
      try {
        const res = await listSharePlatforms();
        const list = res?.isSuccess() ? (res.getData() ?? []) : [];
        if (list.length) {
          platformOptions.value = [
            { value: "", label: "全部平台" },
            ...list.map((p) => ({ value: p.platform, label: PLATFORM_LABELS[p.platform] ?? p.platform })),
          ];
        }
      } catch {
        // 保持回落选项
      }
    };
    // 默认评分最高（2026-09-19 用户定档）；无评分的组由后端垫底
    const selectedSort = ref("rating");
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

    // 标签筛选下拉（单选；空值=不过滤）。首项空值选项承载「全部标签」文案：
    // Select 初始值为 ""，没有匹配选项时显示空白而非 placeholder，与其他筛选下拉同模式
    const TAG_OPTIONS = computed(() => [
      { label: "全部标签", value: "" },
      ...tagList.value.map((tag) => ({ label: tag.name, value: tag.id })),
    ]);
    const selectedTagId = ref("");
    const handleTagChange = async (tagId?: string) => {
      selectedTagId.value = tagId ?? "";
      await loadWorks(1);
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

    const scrollToTop = () => {
      // 即时回顶（不用 smooth）：部分嵌入式/降级动效环境会丢弃平滑滚动动画，
      // 导致翻页后停留在原位（0924 自测踩中）；列表翻页即时跳顶也是电商列表惯例
      document.querySelector(".main-layout__page-only")?.scrollTo({
        top: 0,
      });
    };

    const getScrollContainer = () =>
      document.querySelector<HTMLElement>(".main-layout__page-only");

    // 作品聚合列表（唯一视图）
    const works = ref<ShareItemCard[]>([]);
    const worksTotal = ref(0);
    const worksPage = ref(1);
    const worksLoading = ref(false);
    // 首查完成标记：进入页面时列表为空 + loading=false 会闪「暂无」空态，
    // 首查出结果前必须渲染加载骨架，而不是空态
    const worksLoaded = ref(false);

    const loadWorks = async (page = 1, restoreScrollTop?: number) => {
      worksLoading.value = true;
      try {
        const res = await listItems({
          keyword: keyword.value || undefined,
          sort: selectedSort.value || undefined,
          platform: selectedPlatform.value || undefined,
          genre: selectedGenre.value || undefined,
          ...yearRangeToParams(selectedYearRange.value),
          // listWorks 契约是数组（内部 join 逗号串）；单选 id 必须包成数组，
          // 否则字符串没有 .join，选中标签后所有筛选请求同步抛错、列表静默不动
          tagIds: selectedTagId.value ? [selectedTagId.value] : undefined,
          current: page,
          size: pageSize.value,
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

    // 快照筛选 → refs（页码/滚动由恢复链路处理）
    const applySnapshotFilters = (snapshot: ListSnapshot) => {
      keyword.value = snapshot.keyword;
      selectedPlatform.value = snapshot.platform;
      selectedSort.value = snapshot.sort || "createdAt";
      selectedGenre.value = snapshot.genre;
      selectedYearRange.value = snapshot.yearRange;
      selectedTagId.value = snapshot.tagId;
    };

    const saveListSnapshot = () => {
      const snapshot: ListSnapshot = {
        page: worksPage.value,
        keyword: keyword.value,
        platform: selectedPlatform.value,
        sort: selectedSort.value,
        genre: selectedGenre.value,
        yearRange: selectedYearRange.value,
        tagId: selectedTagId.value,
        scrollTop: getScrollContainer()?.scrollTop ?? 0,
        savedAt: Date.now(),
      };
      sessionStorage.setItem(LIST_SNAPSHOT_KEY, JSON.stringify(snapshot));
    };

    const clearListSnapshot = () =>
      sessionStorage.removeItem(LIST_SNAPSHOT_KEY);

    onBeforeRouteLeave((to) => {
      // 作品卡进 /share/work/:tmdbId 保留现场；其他离开目标清除
      if (to.path.startsWith("/share/work/")) {
        saveListSnapshot();
      } else {
        clearListSnapshot();
      }
    });

    onMounted(async () => {
      // 标签条加载失败不阻断首查(搜索与列表比标签条更重要)
      await loadTags().catch(() => {});
      // 平台筛选项动态化：失败静默回落全平台常量
      await loadPlatformOptions().catch(() => {});
      // 落地页搜索带词进入：显式用户意图，直接按词检索作品，且不让旧快照覆盖关键词
      const queryKeyword =
        typeof route.query.keyword === "string" ? route.query.keyword.trim() : "";
      if (queryKeyword) {
        keyword.value = queryKeyword;
        clearListSnapshot();
        await loadWorks(1);
        return;
      }
      // 作品页返回：恢复快照筛选；分页模式下按快照页码直达该页再恢复滚动
      const snapshot = readListSnapshot();
      if (snapshot) {
        applySnapshotFilters(snapshot);
        clearListSnapshot();
        await loadWorks(snapshot.page, snapshot.scrollTop);
        return;
      }
      await loadWorks(1);
    });

    const handleSearch = async () => {
      await loadWorks(1);
    };

    const handlePlatformChange = async (platform: string) => {
      selectedPlatform.value = platform;
      await loadWorks(1);
    };

    // FR-4 排序切换：回第一页重拉，排序状态随快照保存（返回时保持用户选的排序）
    // 注意：UiSelect 的 v-model 生效后 update:modelValue 先于 change 更新 selectedSort，
    // 这里不能再做 sort === selectedSort 同值守卫（会吞掉真实切换），同值点击由 rc-select 不派发 change 保证
    const handleSortChange = async (sort: string) => {
      selectedSort.value = sort;
      await loadWorks(1);
    };

    const handleGenreChange = async (genre: string) => {
      selectedGenre.value = genre;
      await loadWorks(1);
    };

    const handleYearRangeChange = async (range: string) => {
      selectedYearRange.value = range;
      await loadWorks(1);
    };

    // 每页条数（分页器条/页下拉可选 10/20/50/100）
    const pageSize = ref(PAGE_SIZE);

    // 0924 用户需求：标准分页器 + 支持修改每页条数。
    // antd-vue 改条数时会重算 current 并 emit change(current, size)——单入口同时拿新页码/新条数，
    // 不另挂 onShowSizeChange（避免双重请求）；sizeChanged 时同页也要重载
    const handlePageChange = async (page: number, size: number) => {
      const newSize = Number(size) || pageSize.value;
      const sizeChanged = newSize !== pageSize.value;
      pageSize.value = newSize;
      if (worksLoading.value) return;
      if (!sizeChanged && page === worksPage.value) return;
      await loadWorks(page);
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
            {/* 输入框 + 搜索按钮编组：按钮永远同行贴着输入框，不被下拉挤到下一行 */}
            <div class="share-home__search-group">
              <Input
                class="share-home__search-input"
                v-model={keyword.value}
                placeholder="搜索资源标题、描述..."
                size={isNarrowViewport.value ? "middle" : "large"}
                onPressEnter={handleSearch}
              />
              <Button
                class="share-home__search-btn"
                type="primary"
                size={isNarrowViewport.value ? "middle" : "large"}
                onClick={handleSearch}
              >
                搜索
              </Button>
            </div>
            {/* 筛选下拉独立一行（flex-wrap：过窄时自动换行） */}
            <div class="share-home__filters">
              <Select
                class="share-home__platform-select"
                v-model={selectedPlatform.value}
                options={platformOptions.value}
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
              {/* 标签筛选（单选） */}
              {TAG_OPTIONS.value.length > 0 && (
                <Select
                  class="share-home__tag-select"
                  v-model={selectedTagId.value}
                  options={TAG_OPTIONS.value}
                  size={isNarrowViewport.value ? "middle" : "large"}
                  placeholder="全部标签"
                  allowClear
                  onChange={handleTagChange}
                />
              )}
            </div>
          </div>
        </section>

        {/* 作品聚合视图（唯一列表）：点卡片进入作品详情页 */}
        <Spin spinning={worksLoading.value}>
          {!worksLoaded.value ? (
            <div class="share-home__grid" aria-busy="true">
              {renderSkeletons()}
            </div>
          ) : works.value.length === 0 ? (
            <Empty description="暂无作品" />
          ) : (
            <>
              {worksTotal.value > 0 && (
                <div class="share-home__count">共 {worksTotal.value} 部作品</div>
              )}
              <div class="share-home__grid">
                {works.value.map((work) => (
              <WorkCardItem key={work.groupKey || work.id} work={work} />
                ))}
              </div>
              {/* 0924：标准分页器（@pkg/ui 二次封装，主题色联动），支持页码跳转与条/页切换 */}
              {worksTotal.value > pageSize.value && (
                <div class="share-home__pagination">
                  <Pagination
                    current={worksPage.value}
                    total={worksTotal.value}
                    pageSize={pageSize.value}
                    pageSizeOptions={["10", "20", "50", "100"]}
                    showSizeChanger
                    showQuickJumper
                    showLessItems
                    onChange={handlePageChange}
                  />
                </div>
              )}
            </>
          )}
        </Spin>
      </div>
    );
  },
});
