import { computed, defineComponent, type PropType } from "vue";
import { useRouter } from "vue-router";
import { useContextMenu } from "@pkg/core";
import { PosterCard } from "@pkg/ui";
import { PLATFORM_LABELS } from "@pkg/config";
import { tmdbImageUrl } from "@pkg/utils";
import { formatBytes } from "../../../detail/utils";
import type { ShareItemCard } from "@/api/share";
import { FALLBACK_PLATFORM_ICON, PLATFORM_ICONS } from "./platformIcons";
import "./index.scss";
import { useI18n } from "vue-i18n";

// 影片聚合卡（0924 首页聚合粒度=影片）：PosterCard 壳 + 影片信息层，
// 点击进影片详情页（包含该影片的全部网盘资源）；旧数据防御链：组键 → 条目 id → 资源详情
export default defineComponent({
  name: "WorkCardItem",
  props: {
    work: { type: Object as PropType<ShareItemCard>, required: true },
    /** 管理员可重匹配 TMDB：由页面按 share:manage 权限注入 */
    canRematch: { type: Boolean, default: false },
    onRematch: { type: Function as PropType<(work: ShareItemCard) => void>, default: undefined },
  },
  setup(props) {
    const { t } = useI18n();
    const router = useRouter();

    const posterUrl = computed(() =>
      // tmdbImageUrl 标注返回 string | null，入参非空时恒返回串；?? "" 收窄为 PosterCard image 的 string 形
      (props.work.posterPath ? tmdbImageUrl(props.work.posterPath) : "") ?? "",
    );

    const open = () => {
      // groupKey 即影片键（去季；新 e: 4 段 e:tmdb:tv:1396 / 旧 e: 3 段 / t: 3 段）；
      // 组键含冒号需编码；缺组键回退条目 id；双缺兜底资源详情
      if (props.work.groupKey) void router.push(`/share/work/${encodeURIComponent(props.work.groupKey)}`);
      else if (props.work.id) void router.push(`/share/work/${props.work.id}`);
      else void router.push(`/share/detail/${props.work.id}`);
    };

    return () => (
      <PosterCard
        rootClass="work-card-item"
        image={posterUrl.value}
        ariaLabel={t("sharePublic.card.work.workAria", { title: props.work.title, n: props.work.versionCount })}
        role="link"
        tabindex={0}
        onClick={open}
        onContextmenu={(e: MouseEvent) => {
          // 权限在最外层守卫：无 share:manage 权限时不拦截，浏览器原生菜单照常出现
          if (!props.canRematch || !props.onRematch) return;
          // 右键只弹菜单；真正打开弹窗由菜单项 handler 触发
          useContextMenu(e, {
            list: [
              {
                key: "rematch-tmdb",
                title: t("shareAdmin.actions.rematchTmdb"),
                iconfont: "link",
                handler: () => props.onRematch?.(props.work),
              },
            ],
          });
        }}
        onKeydown={(e: KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
          }
        }}
      >
        {{
          info: () => (
            <>
              <div class="card-info-head">
                <span class="resource-card__tag resource-card__status resource-card__status--valid">
                  {t("sharePublic.card.work.versionN", { n: props.work.versionCount })}
                </span>
                <span class="resource-card__tag resource-card__platform card-info-platform">
                  {props.work.seasonNumber > 0 ? t("sharePublic.card.work.seasonN", { n: props.work.seasonNumber }) : props.work.year ? t("sharePublic.card.work.yearN", { y: props.work.year }) : t("sharePublic.card.work.workTag")}
                </span>
              </div>
              <h3 class="card-info-title">{props.work.title}</h3>
              {/* 0922 T2.2：评分与大小常显（hover 不再是唯一获知途径）；年份/版本数已在海报角标 */}
              <div class="card-info-meta-line">
                <span>
                  {props.work.rating ? t("sharePublic.card.work.scoreN", { v: Number(props.work.rating).toFixed(1) }) : t("sharePublic.card.work.noScore")}
                </span>
                {props.work.totalSize != null && <span>{formatBytes(props.work.totalSize)}</span>}
              </div>
              <div class="card-info-secondary">
                <div class="card-info-meta">
                  <span>{t("sharePublic.card.work.viewN", { n: props.work.viewCount })}</span>
                </div>
              <div class="card-info-footer">
                {/* 右键在触屏无等价操作，管理员保留一个显式按钮兜底 */}
                {props.canRematch && (
                  <button
                    class="work-card-rematch"
                    type="button"
                    onClick={(e: MouseEvent) => {
                      e.stopPropagation();
                      props.onRematch?.(props.work);
                    }}
                  >
                    {t("shareAdmin.actions.rematchTmdb")}
                  </button>
                )}
                {/* 2026-10-24 用户需求：hover 层「查看全部版本」文字 → 该作品收录的网盘平台 icon 组 */}
                  <span class="card-info-platform-icons">
                    {props.work.platforms.map((p) => {
                      const label = PLATFORM_LABELS[p] ?? p;
                      return (
                        <img
                          key={p}
                          class="card-info-platform-icon"
                          src={PLATFORM_ICONS[p] ?? FALLBACK_PLATFORM_ICON}
                          alt={label}
                          title={label}
                        />
                      );
                    })}
                  </span>
                </div>
              </div>
            </>
          ),
        }}
      </PosterCard>
    );
  },
});
