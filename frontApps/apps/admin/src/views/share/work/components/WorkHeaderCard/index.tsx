/**
 * WorkHeaderCard - 作品页头部卡（返回按钮 + 海报 + 标题/元信息/简介）
 *
 * 拆分自 index.tsx（纯移动不改逻辑）：展示子组件，作品数据经 props 注入，
 * 返回动作 emit("back") 上抛由页面处理。posterUrl/kindLabel/versionCount/validCount
 * 四个纯派生 computed 随区块迁移（仅本区块消费）。
 * 类名沿用页面 share-work__* 完整前缀（样式来自页面 index.scss，本组件不建 scss）。
 */
import { computed, defineComponent, type PropType } from "vue";
import { Button, Icon } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import { KIND_TAG_LABEL, LINK_STATUS } from "@/constants/share";
import { useI18n } from "vue-i18n";

/** 头部卡所需的最小结构（兼容 WorkVersions / ItemVersions / ItemVersionsAdmin 三口径并集） */
interface WorkHeaderData {
  title?: string | null;
  tmdbTitle?: string | null;
  overview?: string | null;
  year?: number | null;
  rating?: number | null;
  kind?: string;
  posterPath?: string | null;
  versions?: Array<{ linkStatus?: number }> | null;
}

export default defineComponent({
  name: "WorkHeaderCard",
  props: {
    work: { type: Object as PropType<WorkHeaderData>, required: true },
  },
  emits: ["back"],
  setup(props, { emit }) {
    const { t } = useI18n();
    // 头部海报地址（作品接口无 TMDB 全量元数据，不强行套 MediaPosterCard）。
    // posterPath 是 TMDB 相对路径，必须经 tmdbImageUrl 走后端代理拼接（直拼相对路径会 404 裂图）
    const posterUrl = computed(() => tmdbImageUrl(props.work.posterPath) ?? "");

    // 作品类型文案（0926）：作品页此前无类型标识，游戏/影视/书籍无法分辨；
    // 复用管理端 KIND_TAG_LABEL 文案（movie/tv/game/book/...），legacy works 接口无 kind 时不渲染
    const kindLabel = computed(() => {
      const kind = (props.work as { kind?: string } | null)?.kind;
      return kind ? (KIND_TAG_LABEL[kind]?.label ?? null) : null;
    });

    const versionCount = computed(() => props.work.versions?.length ?? 0);
    const validCount = computed(
      () =>
        props.work.versions?.filter((v) => v.linkStatus === LINK_STATUS.VALID)
          .length ?? 0,
    );

    return () => (
      <header class="share-work__header">
        <Button class="share-work__back" onClick={() => emit("back")}>
          <Icon name="back" />
          {t("sharePublic.detail.backHome")}
        </Button>
        <div class="share-work__head-row">
          <aside class="share-work__poster">
            {posterUrl.value ? (
              <img
                src={posterUrl.value}
                alt={t("sharePublic.card.res.posterAlt", { title: props.work.title ?? props.work.tmdbTitle ?? t("sharePublic.card.work.workTag") })}
                loading="lazy"
              />
            ) : (
              <span class="share-work__poster-empty" aria-hidden="true">
                {t("sharePublic.card.list.noPoster")}
              </span>
            )}
          </aside>
          <div class="share-work__head-info">
            <h1 class="share-work__title">{props.work.title ?? props.work.tmdbTitle ?? t("sharePublic.work.unknownWork")}</h1>
            <p class="share-work__meta-row">
              {kindLabel.value && (
                <span class="share-work__kind-chip">{kindLabel.value}</span>
              )}
              {props.work.year ? <span>{t("sharePublic.card.work.yearN", { y: props.work.year })}</span> : null}
              {props.work.rating != null && (
                <span class="share-work__rating">{t("sharePublic.card.work.scoreN", { v: props.work.rating.toFixed(1) })}</span>
              )}
              <span>{t("sharePublic.card.work.versionN", { n: versionCount.value })}</span>
              <span>{t("sharePublic.card.work.validLinks", { n: validCount.value })}</span>
            </p>
            {/* 影片详情（0924）：TMDB 简介直接展示在头部 */}
            {props.work.overview && <p class="share-work__overview">{props.work.overview}</p>}
          </div>
        </div>
      </header>
    );
  },
});
