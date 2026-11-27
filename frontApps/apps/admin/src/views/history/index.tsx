/**
 * 播放历史页（/history，2026-10-15 建，2026-11-27 交互增强）
 * 时间线分组（今天/昨天/更早）+ 条目点击新标签打开作品详情（保留本页上下文）；
 * 进度改"还剩 X%"驱动力视角；骨架屏加载态；单条删除 / 清空。
 * 竞品对标：B 站/YouTube 日期分组、爱奇艺剩余时长文案、腾讯视频未完成区分。
 * 路由 meta 走默认登录守卫（未登录自动弹登录框）。
 */
import { computed, defineComponent, onMounted, ref } from "vue";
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

/** 北京墙钟日历日差（同一口径供分组与条目时间共用）——按 §8.1 UTC+8 偏移实现，
 *  不依赖浏览器时区（非 +8 用户今天/昨天不偏移） */
const dayDiff = (iso: string) => {
  const toUtcDay = (ymd: string) =>
    Date.UTC(Number(ymd.slice(0, 4)), Number(ymd.slice(5, 7)) - 1, Number(ymd.slice(8, 10)));
  return Math.round(
    (toUtcDay(formatDate(new Date(), "YYYY-MM-DD")) - toUtcDay(formatDate(iso, "YYYY-MM-DD"))) / 86400_000
  );
};

type GroupKey = "today" | "yesterday" | "earlier";
interface HistoryGroup {
  key: GroupKey;
  /** earlier 组的具体日期标签（MM-DD），today/yesterday 为空 */
  date: string;
  rows: PlayHistoryRow[];
}

/** 纯函数：ISO 时间 → 时间线分组键（today / yesterday / earlier）。
 *  后端已按 updatedAt 倒序，相邻同组聚合即可，跨分页追加也天然有序。 */
export const historyGroupKey = (iso: string): GroupKey => {
  const diff = dayDiff(iso);
  if (diff <= 0) return "today";
  if (diff === 1) return "yesterday";
  return "earlier";
};

/** 把平铺记录按分组键聚合成时间线分组（顺序保持入参顺序） */
export const groupHistory = (rows: PlayHistoryRow[]): HistoryGroup[] => {
  const groups: HistoryGroup[] = [];
  for (const row of rows) {
    const key = historyGroupKey(row.updatedAt);
    const last = groups[groups.length - 1];
    if (last && last.key === key) {
      last.rows.push(row);
    } else {
      groups.push({ key, date: key === "earlier" ? formatDate(row.updatedAt, "MM-DD") : "", rows: [row] });
    }
  }
  return groups;
};

/** 条目时间：今天/昨天只显示 HH:mm，更早显示 MM-DD HH:mm（组头已有日期，避免重复） */
const fmtItemTime = (iso: string) => {
  const hm = formatDate(iso, "HH:mm");
  return dayDiff(iso) >= 2 ? `${formatDate(iso, "MM-DD")} ${hm}` : hm;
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
    /** 时间线分组（由列表派生，追加分页后自动重算，不改接口排序） */
    const groups = computed(() => groupHistory(list.value));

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

    /** 新标签打开作品详情：文件树高亮当前集（fid）+ 顶部「继续播放」横幅（进度随 query 带过去）。
     *  用 router.resolve 取 href 而非手写路径——base 部署下手写会丢 base 前缀（useGithubCallback 同类踩坑）。
     *  新开页保留历史页上下文，用户可连续比对多条记录（竞品一致口径）。 */
    const goDetail = (row: PlayHistoryRow) => {
      const href = router.resolve({
        path: `/share/detail/${row.shareId}`,
        query: {
          fid: row.fid,
          t: String(row.position || 0),
          ...(row.fileName ? { fn: encodeURIComponent(row.fileName) } : {}),
        },
      }).href;
      window.open(href, "_blank", "noopener,noreferrer");
    };

    const handleRemove = (row: PlayHistoryRow) => {
      // useConfirmAction：删除不可恢复，补二次确认（与全站危险操作防线对齐）
      useConfirmAction({
        title: t("sharePublic.history.removeTitle"),
        content: () => t("sharePublic.history.removeContent", { name: row.videoTitle || row.fileName }),
        confirmText: t("sharePublic.history.remove"),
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
        title: t("sharePublic.history.clearTitle"),
        content: () => t("sharePublic.history.clearContent", { n: total.value }),
        confirmText: t("sharePublic.history.clear"),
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
          ) : !inited.value && loading.value ? (
            /* 骨架屏优于孤零零 Spin（page-design §6）：首屏加载用与真实卡片同构的占位 */
            <div class="play-history__skeleton" aria-busy="true">
              {[0, 1, 2].map((i) => (
                <div key={i} class="play-history__skeleton-card">
                  <div class="play-history__skeleton-poster" />
                  <div class="play-history__skeleton-lines">
                    <div class="play-history__skeleton-line is-title" />
                    <div class="play-history__skeleton-line" />
                    <div class="play-history__skeleton-line is-short" />
                  </div>
                </div>
              ))}
            </div>
          ) : inited.value && list.value.length === 0 ? (
            <Empty description={t("sharePublic.history.empty")} />
          ) : (
            <div class="play-history__timeline">
              {groups.value.map((group) => (
                <section key={group.key} class="play-history__group">
                  <div class="play-history__group-head">
                    <span class="play-history__group-dot" aria-hidden="true" />
                    <span class="play-history__group-label">
                      {group.key === "today"
                        ? t("sharePublic.history.groupToday")
                        : group.key === "yesterday"
                          ? t("sharePublic.history.groupYesterday")
                          : group.date}
                    </span>
                    <span class="play-history__group-count">{t("sharePublic.history.groupCount", { n: group.rows.length })}</span>
                  </div>
                  <div class="play-history__list">
                    {group.rows.map((row) => {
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
                              <span class="play-history__open-new" aria-hidden="true">↗</span>
                            </div>
                            <div class="play-history__file">
                              <span class="play-history__file-name" title={row.fileName}>{row.fileName || "-"}</span>
                              <span class="play-history__platform">{platformText(row.platform, t)}</span>
                            </div>
                            <div class="play-history__progress-wrap">
                              <div class="play-history__progress">
                                <div
                                  class={finished ? "play-history__progress-bar is-finished" : "play-history__progress-bar"}
                                  style={{ '--progress-width': `${pct}%` }}
                                />
                              </div>
                              <span class="play-history__progress-text">
                                {finished
                                  ? t("sharePublic.history.finished")
                                  : row.duration
                                    ? t("sharePublic.history.remaining", { pct, time: fmtTime(row.duration - row.position) })
                                    : t("sharePublic.history.remainingUnknown")}
                              </span>
                            </div>
                            <div class="play-history__foot">
                              <span class="play-history__time">{fmtItemTime(row.updatedAt)}</span>
                              <Button type="text" danger size="small" onClick={() => handleRemove(row)}>
                                {t("sharePublic.history.remove")}
                              </Button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}

          {loading.value && inited.value && <Spin />}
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
