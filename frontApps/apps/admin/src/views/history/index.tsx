/**
 * 播放历史页（/history，2026-10-15，B 站式继续观看）
 * 列表（updatedAt 倒序）：封面 + 标题/文件名 + 进度条 + 继续播放（原地拉起播放器恢复进度）；
 * 单条删除 / 清空。路由 meta 走默认登录守卫（未登录自动弹登录框）。
 */
import { defineComponent, onMounted, ref } from "vue";
import { useI18n } from "vue-i18n";
import { useRouter } from "vue-router";
import { Button, Empty, Spin } from "@pkg/ui";
import type { RouteMeta } from "@/router/routeMeta";
import LandingHeader from "@/components/landing/LandingHeader";
import {
  clearPlayHistory,
  listPlayHistory,
  removePlayHistory,
  type PlayHistoryRow,
} from "@/api/playHistory";
import { tmdbImageUrl } from "@pkg/utils";
import { formatDate } from "@pkg/core";
import { useConfirmAction } from "@/composables/useConfirmAction";
import { PLATFORM_LABELS, platformText } from "@/constants/share";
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

/** 相对时间（B 站式：今天/昨天/x 天前）——按 §8.1 北京墙钟口径算日差，
 *  统一走 @pkg/core formatDate（UTC+8 偏移实现），不依赖浏览器时区（非 +8 用户今天/昨天不偏移） */
const fmtRelative = (iso: string) => {
  const hm = formatDate(iso, "HH:mm");
  // 两个北京墙钟日期字符串按 UTC 天数轴相减，得到纯日历日差
  const toUtcDay = (ymd: string) =>
    Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  const diffDays = Math.round(
    (toUtcDay(formatDate(new Date(), "YYYY-MM-DD")) - toUtcDay(formatDate(iso, "YYYY-MM-DD"))) / 86400_000
  );
  if (diffDays <= 0) return `今天 ${hm}`;
  if (diffDays === 1) return `昨天 ${hm}`;
  if (diffDays < 30) return `${diffDays} 天前 ${hm}`;
  return formatDate(iso, "MM-DD");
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
    const { t } = useI18n();
    const router = useRouter();
    const list = ref<PlayHistoryRow[]>([]);
    const total = ref(0);
    const page = ref(1);
    const loading = ref(false);
    const inited = ref(false);
    const loadError = ref(false);

    const load = async (reset: boolean) => {
      if (loading.value) return;
      loading.value = true;
      try {
        const next = reset ? 1 : page.value + 1;
        const res = await listPlayHistory({ current: next, size: 20 });
        // 失败已由 api 层 reqToast 提示，这里只流程退出（首屏失败进错误态可重试）
        if (!res?.isSuccess()) {
          if (reset) loadError.value = true;
          return;
        }
        const data = res.getData();
        if (!data) {
          if (reset) loadError.value = true;
          return;
        }
        list.value = reset ? data.records : [...list.value, ...data.records];
        total.value = data.total;
        page.value = data.current;
        inited.value = true;
        loadError.value = false;
      } finally {
        loading.value = false;
      }
    };
    onMounted(() => load(true));

    /** 跳详情页：文件树高亮当前集（fid）+ 顶部独立「继续播放」横幅（进度随 query 带过去） */
    const goDetail = (row: PlayHistoryRow) => {
      void router.push({
        path: `/share/detail/${row.shareId}`,
        query: {
          fid: row.fid,
          t: String(row.position || 0),
          ...(row.fileName ? { fn: encodeURIComponent(row.fileName) } : {}),
        },
      });
    };

    const handleRemove = (row: PlayHistoryRow) => {
      // useConfirmAction：删除不可恢复，补二次确认（与全站危险操作防线对齐）
      useConfirmAction({
        title: "删除观看记录",
        content: () => `确定删除「${row.videoTitle || row.fileName}」的观看记录吗？`,
        confirmText: "删除",
        danger: true,
        onConfirm: async () => {
          const res = await removePlayHistory(row.id);
          if (res?.isSuccess()) {
            list.value = list.value.filter((r) => r.id !== row.id);
            total.value = Math.max(0, total.value - 1);
          }
        },
      });
    };

    const clearing = ref(false);
    const handleClear = () => {
      if (!list.value.length || clearing.value) return;
      // useConfirmAction：清空不可恢复，补二次确认（与全站危险操作防线对齐）
      useConfirmAction({
        title: "清空播放历史",
        content: () => `确定清空全部 ${total.value} 条观看记录吗？清空后不可恢复。`,
        confirmText: "清空",
        danger: true,
        onConfirm: async () => {
          clearing.value = true;
          try {
            const res = await clearPlayHistory();
            if (res?.isSuccess()) {
              list.value = [];
              total.value = 0;
            }
          } finally {
            clearing.value = false;
          }
        },
      });
    };

    return () => (
      <div class="play-history-page">
        <LandingHeader />
        <div class="play-history">
          <div class="play-history__head">
            <span class="play-history__title">{t("sharePublic.history.title")}</span>
            {total.value > 0 && (
              <Button type="text" danger size="small" loading={clearing.value} onClick={handleClear}>
                {t("sharePublic.history.clear")}
              </Button>
            )}
          </div>

          {loadError.value && !loading.value ? (
            <div class="play-history__error">
              <p class="play-history__error-text">{t("sharePublic.history.loadFail")}</p>
              <Button size="small" onClick={() => load(true)}>
                {t("sharePublic.history.retry")}
              </Button>
            </div>
          ) : inited.value && list.value.length === 0 ? (
            <Empty description="还没有观看记录，去看点什么吧" />
          ) : (
            <div class="play-history__list">
              {list.value.map((row) => {
                const pct = row.duration ? Math.min(100, Math.round((row.position / row.duration) * 100)) : 0;
                const finished = row.duration ? row.position / row.duration >= 0.9 : false;
                return (
                  <div key={row.id} class="play-history__card">
                    <div class="play-history__poster-wrap" onClick={() => goDetail(row)}>
                      {/* lazyLoad 非标准属性无任何懒加载效果，改用 HTML 标准 loading="lazy" 使意图真正生效 */}
                      <img class="play-history__poster" src={tmdbImageUrl(row.posterPath, "w300") || ""} loading="lazy" />
                      <div class="play-history__resume-badge">{t("sharePublic.history.resume")}</div>
                    </div>
                    <div class="play-history__body">
                      <div class="play-history__video-title" title={row.videoTitle} onClick={() => goDetail(row)}>
                        {row.videoTitle || row.fileName}
                      </div>
                      <div class="play-history__file">
                        <span class="play-history__file-name" title={row.fileName}>{row.fileName || "-"}</span>
                        <span class="play-history__platform">{platformText(row.platform, t)}</span>
                      </div>
                      <div class="play-history__progress-wrap">
                        <div class="play-history__progress">
                          <div
                            class="play-history__progress-bar"
                            style={{ '--progress-width': `${pct}%` }}
                          />
                        </div>
                        <span class="play-history__progress-text">
                          {finished ? "已看完" : `看到 ${fmtTime(row.position)} / ${fmtTime(row.duration)}`}
                        </span>
                      </div>
                      <div class="play-history__foot">
                        <span class="play-history__time">{fmtRelative(row.updatedAt)}</span>
                        <Button type="text" danger size="small" onClick={() => handleRemove(row)}>
                          {t("sharePublic.history.remove")}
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
              <Button onClick={() => load(false)}>{t("sharePublic.history.loadMore", { n: total.value - list.value.length })}</Button>
            </div>
          )}
        </div>
      </div>
    );
  },
});
