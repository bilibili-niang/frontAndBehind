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
import { onBeforeRouteLeave } from "vue-router";
import { Empty, Spin, Select, Input } from "@pkg/ui";
import { useShareStore } from "@/store/share";
import { ResourceCard } from "@pkg/ui";
import LandingHeader from "@/components/landing/LandingHeader";
import type { RouteMeta } from "@/router/routeMeta";
import { PLATFORM_OPTIONS } from "@/constants/share";
import "./index.scss";

// 从详情页返回时恢复列表上下文（页码/搜索词/平台/滚动位置）。
// 仅在去往详情页时写入快照，其他离开目标清除，保证从导航重新进入时回到第一页。
const LIST_SNAPSHOT_KEY = "share-home:list-snapshot";
const LIST_SNAPSHOT_TTL = 10 * 60 * 1000;

interface ListSnapshot {
  page: number;
  keyword: string;
  platform: string;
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
    const keyword = ref("");
    const selectedPlatform = ref("");
    const displayPage = ref(1);

    console.log('[ShareHome] setup, PLATFORM_OPTIONS:', PLATFORM_OPTIONS)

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
      console.log('[ShareHome] loadPage start, page:', page, 'restoreScrollTop:', restoreScrollTop)
      await store.fetchList({
        keyword: keyword.value || undefined,
        platform: selectedPlatform.value || undefined,
        current: page,
        size: 30,
      });
      console.log('[ShareHome] loadPage done, store.list.length:', store.list.length, 'store.total:', store.total)
      displayPage.value = store.current;
      if (restoreScrollTop === undefined) {
        scrollToTop();
        return;
      }
      // 恢复型加载：数据收缩导致该页已不存在时，兜底回第一页
      if (page > 1 && store.list.length === 0) {
        console.log('[ShareHome] page empty, fallback to page 1')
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
      console.log('[ShareHome] onMounted start')
      const snapshot = readListSnapshot()
      console.log('[ShareHome] snapshot:', snapshot)
      if (!snapshot) {
        console.log('[ShareHome] no snapshot, load page 1')
        await loadPage(1)
        return
      }
      keyword.value = snapshot.keyword
      selectedPlatform.value = snapshot.platform
      clearListSnapshot()
      console.log('[ShareHome] restore snapshot, load page:', snapshot.page)
      await loadPage(snapshot.page, snapshot.scrollTop)
    });

    const handleSearch = async () => {
      await loadData();
    };

    const handlePlatformChange = async (platform: string) => {
      selectedPlatform.value = platform;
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
            <button class="share-home__search-btn" onClick={handleSearch}>
              搜索
            </button>
          </div>
        </section>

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
      </div>
    );
  },
});
