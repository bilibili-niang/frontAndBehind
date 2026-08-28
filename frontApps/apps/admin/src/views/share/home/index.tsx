/**
 * Share Home - C 端首页（搜索 + 瀑布流 + 来源类型 Tab + 平台筛选）
 *
 * 网盘搜索主页，核心交互为搜索框 + 来源类型切换 + 平台筛选
 */

import {
  defineComponent,
  onMounted,
  ref,
  computed,
  watch,
} from "vue";
import { Empty, Spin, Select, Input } from "@pkg/ui";
import { useRouter } from "vue-router";
import { useShareStore } from "@/store/share";
import ShareCard from "@/components/share-card";
import LandingHeader from "@/components/landing/LandingHeader";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "资源分享",
  icon: "Share",
  order: 8,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true,
};

const PLATFORM_OPTIONS = [
  { value: "", label: "全部平台" },
  { value: "ALIYUN", label: "阿里云盘" },
  { value: "QUARK", label: "夸克网盘" },
  { value: "BAIDU", label: "百度网盘" },
  { value: "XUNLEI", label: "迅雷网盘" },
  { value: "PAN_115", label: "115网盘" },
  { value: "PAN_123", label: "123网盘" },
  { value: "OTHER", label: "其他" },
];

export default defineComponent({
  name: "ShareHome",
  setup() {
    const store = useShareStore();
    const router = useRouter();
    const keyword = ref("");
    const selectedPlatform = ref("");
    const displayPage = ref(1);

    const totalPages = computed(() => {
      if (!store.total || !store.size) return 1;
      return Math.ceil(store.total / store.size);
    });
    const hasMore = computed(() => displayPage.value < totalPages.value);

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

    const loadPage = async (page: number) => {
      await store.fetchList({
        keyword: keyword.value || undefined,
        platform: selectedPlatform.value || undefined,
        current: page,
        size: 30,
      });
      displayPage.value = store.current;
      scrollToTop();
    };

    const loadData = async () => {
      await loadPage(1);
    };

    onMounted(async () => {
      await loadData();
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

    const handleCardClick = (id: string) => {
      router.push(`/share/detail/${id}`);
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
            {/*class="share-home__platform-select"*/}
            <Select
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
                  <ShareCard
                    key={item.id}
                    item={item}
                    onClick={handleCardClick}
                  />
                ))}
              </div>
              {totalPages.value > 1 && (
                <div class="share-home__pagination">
                  <button
                    class="share-home__page-btn"
                    disabled={displayPage.value <= 1 || store.loading}
                    onClick={handlePrev}
                  >
                    上一页
                  </button>
                  <span class="share-home__page-info">
                    {displayPage.value} / {totalPages.value}
                  </span>
                  <button
                    class="share-home__page-btn share-home__page-btn--primary"
                    disabled={store.loading || !hasMore.value}
                    onClick={handleNext}
                  >
                    {store.loading && displayPage.value > 1
                      ? "加载中..."
                      : "下一页"}
                  </button>
                </div>
              )}
            </>
          )}
        </Spin>
      </div>
    );
  },
});
