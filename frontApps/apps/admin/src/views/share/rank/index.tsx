/**
 * Share Rank - C 端榜单页（R7）
 *
 * 热度榜（全量按浏览量）/ 近一周上新（7 天内收录按浏览量）。
 * 行点击跳详情页；海报经 tmdbImageUrl 代理拼接。
 * 来源：.docs/09-10/攒点工具需求开发文档.md §9.4
 */
import { defineComponent, onMounted, ref } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Empty, Spin } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import LandingHeader from "@/components/landing/LandingHeader";
import { getShareRank, type ShareRankItem } from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "榜单",
  icon: "trend-two",
  order: 9,
  requiresAuth: false,
  hideInMenu: true,
  purePage: true,
};

type RankType = "hot" | "weekly";

const TABS: Array<{ key: RankType; label: string }> = [
  { key: "hot", label: "热度榜" },
  { key: "weekly", label: "近一周上新" },
];

export default defineComponent({
  name: "ShareRank",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const active = ref<RankType>(
      route.query.type === "weekly" ? "weekly" : "hot"
    );
    const loading = ref(false);
    const items = ref<ShareRankItem[]>([]);

    const load = async () => {
      loading.value = true;
      try {
        const res = await getShareRank(active.value, 20);
        if (res?.isSuccess()) items.value = res.getData() ?? [];
      } finally {
        loading.value = false;
      }
    };

    const switchTab = (key: RankType) => {
      if (active.value === key) return;
      active.value = key;
      items.value = [];
      void load();
    };

    const goDetail = (id: string) => {
      void router.push(`/share/detail/${id}`);
    };

    onMounted(load);

    return () => (
      <div class="share-rank-page">
        <LandingHeader />
        <div class="rank-body">
          <h1 class="rank-title">榜单</h1>
          <div class="rank-tabs" role="tablist">
            {TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                class={["rank-tab", { "is-active": active.value === tab.key }]}
                onClick={() => switchTab(tab.key)}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loading.value ? (
            <div class="rank-loading">
              <Spin />
            </div>
          ) : items.value.length ? (
            <ol class="rank-list">
              {items.value.map((item) => (
                <li
                  key={item.id}
                  class="rank-row"
                  onClick={() => goDetail(item.id)}
                >
                  <span class={["rank-no", { "is-top": item.rank <= 3 }]}>
                    {item.rank}
                  </span>
                  {item.posterPath ? (
                    <img
                      class="rank-poster"
                      src={tmdbImageUrl(item.posterPath)}
                      alt={item.title}
                      loading="lazy"
                    />
                  ) : (
                    <span class="rank-poster is-empty" aria-hidden />
                  )}
                  <span class="rank-info">
                    <span class="rank-name">{item.title}</span>
                    <span class="rank-meta">
                      {item.year ? `${item.year} 年 · ` : ""}
                      {item.viewCount} 次浏览
                      {item.rating ? ` · ${Number(item.rating).toFixed(1)} 分` : ""}
                    </span>
                  </span>
                </li>
              ))}
            </ol>
          ) : (
            <Empty description={active.value === "weekly" ? "近一周还没有上新资源" : "暂无数据"} />
          )}
        </div>
      </div>
    );
  },
});
