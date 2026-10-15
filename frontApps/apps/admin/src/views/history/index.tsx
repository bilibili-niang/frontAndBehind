/**
 * 播放历史页（/history，2026-10-15，B 站式继续观看）
 * 列表（updatedAt 倒序）：封面 + 标题/文件名 + 进度条 + 继续播放（原地拉起播放器恢复进度）；
 * 单条删除 / 清空。路由 meta 走默认登录守卫（未登录自动弹登录框）。
 */
import { defineComponent, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Button, Empty, Spin } from "@pkg/ui";
import type { RouteMeta } from "@/router/routeMeta";
import LandingHeader from "@/components/landing/LandingHeader";
import { useQuarkPlay } from "@/views/share/useQuarkPlay";
import {
  clearPlayHistory,
  listPlayHistory,
  removePlayHistory,
  type PlayHistoryRow,
} from "@/api/playHistory";
import { tmdbImageUrl } from "@pkg/utils";
import { PLATFORM_LABELS } from "@/constants/share";
import "./index.scss";

/** 秒 → mm:ss / hh:mm:ss */
const fmtTime = (sec: number | null | undefined) => {
  if (!sec || sec <= 0) return "--:--";
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`
    : `${m}:${String(s).padStart(2, "0")}`;
};

/** 相对时间（B 站式：今天/昨天/x 天前） */
const fmtRelative = (iso: string) => {
  const d = new Date(iso);
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const diffDays = Math.floor((startOfToday - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86400_000);
  const hm = `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  if (diffDays <= 0) return `今天 ${hm}`;
  if (diffDays === 1) return `昨天 ${hm}`;
  if (diffDays < 30) return `${diffDays} 天前 ${hm}`;
  return `${d.getMonth() + 1}-${d.getDate()}`;
};

export const routeMeta: RouteMeta = {
  title: "播放历史",
  hideInMenu: true,
  requiresAuth: true,
  purePage: true,
};

export default defineComponent({
  name: "PlayHistoryPage",
  setup() {
    const router = useRouter();
    const { openPlayModal } = useQuarkPlay();
    const list = ref<PlayHistoryRow[]>([]);
    const total = ref(0);
    const page = ref(1);
    const loading = ref(false);
    const inited = ref(false);

    const load = async (reset: boolean) => {
      if (loading.value) return;
      loading.value = true;
      try {
        const next = reset ? 1 : page.value + 1;
        const res = await listPlayHistory({ current: next, size: 20 });
        if (res?.success) {
          list.value = reset ? res.data.records : [...list.value, ...res.data.records];
          total.value = res.data.total;
          page.value = res.data.current;
          inited.value = true;
        }
      } finally {
        loading.value = false;
      }
    };
    onMounted(() => load(true));

    /** 继续播放：原地拉起播放器（打开时自动查进度 seek 恢复） */
    const resume = (row: PlayHistoryRow) => {
      void openPlayModal(row.shareId, { fid: row.fid, name: row.fileName || row.videoTitle }, {
        videoTitle: row.videoTitle,
        posterPath: row.posterPath,
        platform: row.platform,
      });
    };

    const goWork = (row: PlayHistoryRow) => {
      // 作品页需要 groupKey，历史行没有——退而求其次：按标题搜索
      void router.push({ path: "/share/home", query: { keyword: row.videoTitle } });
    };

    const handleRemove = async (row: PlayHistoryRow) => {
      const res = await removePlayHistory(row.id);
      if (res?.success) {
        list.value = list.value.filter((r) => r.id !== row.id);
        total.value = Math.max(0, total.value - 1);
      }
    };

    const clearing = ref(false);
    const handleClear = async () => {
      if (!list.value.length || clearing.value) return;
      clearing.value = true;
      try {
        const res = await clearPlayHistory();
        if (res?.success) {
          list.value = [];
          total.value = 0;
        }
      } finally {
        clearing.value = false;
      }
    };

    return () => (
      <div class="play-history-page">
        <LandingHeader />
        <div class="play-history">
          <div class="play-history__head">
            <span class="play-history__title">播放历史</span>
            {total.value > 0 && (
              <Button type="text" danger size="small" loading={clearing.value} onClick={handleClear}>
                清空
              </Button>
            )}
          </div>

          {inited.value && list.value.length === 0 ? (
            <Empty description="还没有观看记录，去看点什么吧" />
          ) : (
            <div class="play-history__list">
              {list.value.map((row) => {
                const pct = row.duration ? Math.min(100, Math.round((row.position / row.duration) * 100)) : 0;
                const finished = row.duration ? row.position / row.duration >= 0.9 : false;
                return (
                  <div key={row.id} class="play-history__card">
                    <div class="play-history__poster-wrap" onClick={() => resume(row)}>
                      <img class="play-history__poster" src={tmdbImageUrl(row.posterPath, "w300") || ""} lazyLoad />
                      <div class="play-history__resume-badge">▶ 继续观看</div>
                    </div>
                    <div class="play-history__body">
                      <div class="play-history__video-title" title={row.videoTitle} onClick={() => goWork(row)}>
                        {row.videoTitle || row.fileName}
                      </div>
                      <div class="play-history__file">
                        <span class="play-history__file-name" title={row.fileName}>{row.fileName || "-"}</span>
                        <span class="play-history__platform">{PLATFORM_LABELS[row.platform] ?? row.platform}</span>
                      </div>
                      <div class="play-history__progress-wrap">
                        <div class="play-history__progress">
                          <div class="play-history__progress-bar" style={{ width: `${pct}%` }} />
                        </div>
                        <span class="play-history__progress-text">
                          {finished ? "已看完" : `看到 ${fmtTime(row.position)} / ${fmtTime(row.duration)}`}
                        </span>
                      </div>
                      <div class="play-history__foot">
                        <span class="play-history__time">{fmtRelative(row.updatedAt)}</span>
                        <Button type="text" danger size="small" onClick={() => handleRemove(row)}>
                          删除
                        </Button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {loading.value && <Spin />}
          {!loading.value && list.value.length < total.value && (
            <div class="play-history__more">
              <Button onClick={() => load(false)}>加载更多（{total.value - list.value.length}）</Button>
            </div>
          )}
        </div>
      </div>
    );
  },
});
