/**
 * RematchResultGrid - 重匹配弹窗结果网格（2026-12-09 布局与搜索交互改版）
 *
 * 紧凑卡片网格替代 MetaResultList 的高卡片内滚列表：
 * - 少（≤6 条）：一屏平铺，无折叠、无内部滚动；
 * - 多（>6 条）：默认 6 张 + 「展开其余 N 条」渐进披露，展开后由弹窗唯一滚动区承载；
 * - 三态：骨架屏（loading）/ 空态（resultsEmpty）/ 错误（error 优先于空态）。
 *
 * 交互：点卡即勾选（aria-pressed），海报角标显示选择顺序，1 号即主匹配。
 * 设计：.docs/12-09/重匹配弹窗布局与搜索交互改版方案.md
 */
import { computed, defineComponent, ref, watch, type PropType } from "vue";
import { Button } from "@pkg/ui";
import { bridgeT, tmdbImageUrl } from "@pkg/utils";
import { KIND_TAG_LABEL } from "@/constants/share";
import type { TmdbSearchItem } from "@/api/share";
import { metaResultKeyOf } from "@/components/TmdbManualMatchModal/components/MetaResultList";
import "./index.scss";

/** 折叠阈值：超过 6 条时先展示 6 张，其余渐进披露 */
const COLLAPSE_LIMIT = 6;

export default defineComponent({
  name: "RematchResultGrid",
  props: {
    results: { type: Array as PropType<TmdbSearchItem[]>, required: true },
    selected: { type: Array as PropType<TmdbSearchItem[]>, required: true },
    loading: { type: Boolean, default: false },
    /** 来源搜索失败时的错误提示（优先于空态展示） */
    error: { type: String as PropType<string | null>, default: null },
  },
  emits: ["toggle"],
  setup(props, { emit }) {
    const expanded = ref(false);
    // 新结果到达（新搜索/切换来源）时折叠态复位，少/多两态按新结果重新判定
    watch(
      () => props.results,
      () => {
        expanded.value = false;
      },
    );

    const orderOf = (item: TmdbSearchItem) =>
      props.selected.findIndex(
        (s) => metaResultKeyOf(s) === metaResultKeyOf(item),
      ) + 1;

    const hiddenCount = computed(() =>
      Math.max(props.results.length - COLLAPSE_LIMIT, 0),
    );
    const visibleResults = computed(() =>
      expanded.value ? props.results : props.results.slice(0, COLLAPSE_LIMIT),
    );

    return () => (
      <div class="rematch-result-grid">
        {props.loading && (
          <div class="rematch-result-grid__cards">
            {Array.from({ length: COLLAPSE_LIMIT }, (_, i) => (
              <div
                key={i}
                class="rematch-result-card--skeleton"
                aria-hidden="true"
              />
            ))}
          </div>
        )}
        {!props.loading && props.error && (
          <div class="rematch-result-grid__hint rematch-result-grid__hint--error">
            {props.error}
          </div>
        )}
        {!props.loading && !props.error && props.results.length === 0 && (
          <div class="rematch-result-grid__hint">
            {bridgeT(
              "shareAdmin.rematch.resultsEmpty",
              "未找到匹配结果，可修正搜索词后重试",
            )}
          </div>
        )}
        {!props.loading && !props.error && props.results.length > 0 && (
          <div class="rematch-result-grid__cards">
            {visibleResults.value.map((item) => {
              const order = orderOf(item);
              return (
                <button
                  key={metaResultKeyOf(item)}
                  type="button"
                  class={{
                    "rematch-result-card": true,
                    "rematch-result-card--selected": order > 0,
                  }}
                  aria-pressed={order > 0}
                  title={item.overview || undefined}
                  onClick={() => emit("toggle", item)}
                >
                  <span class="rematch-result-card__poster">
                    {item.posterPath ? (
                      <img
                        src={tmdbImageUrl(item.posterPath, "w200") || undefined}
                        alt=""
                      />
                    ) : (
                      <span class="rematch-result-card__poster-empty">
                        {bridgeT("shareAdmin.matchModal.noPoster", "暂无海报")}
                      </span>
                    )}
                    {order > 0 && (
                      <span class="rematch-result-card__order">{order}</span>
                    )}
                  </span>
                  <span class="rematch-result-card__info">
                    <span class="rematch-result-card__title">
                      {item.title}
                      {item.year ? (
                        <span class="rematch-result-card__year">
                          （{item.year}）
                        </span>
                      ) : null}
                    </span>
                    <span class="rematch-result-card__meta">
                      <span class="rematch-result-card__kind">
                        {KIND_TAG_LABEL[item.mediaType]?.label ??
                          item.mediaType}
                      </span>
                      {item.voteAverage != null && (
                        <span class="rematch-result-card__rating">
                          {bridgeT("shareAdmin.rematch.voteShort", "评分")}{" "}
                          {item.voteAverage.toFixed(1)}
                        </span>
                      )}
                      {item.originalTitle &&
                        item.originalTitle !== item.title && (
                          <span class="rematch-result-card__original">
                            {item.originalTitle}
                          </span>
                        )}
                    </span>
                    {order > 0 && (
                      <span class="rematch-result-card__state">
                        {order === 1
                          ? bridgeT(
                              "shareAdmin.rematch.selectedPrimary",
                              "主匹配",
                            )
                          : bridgeT(
                              "shareAdmin.rematch.selectedNth",
                              "第 {n} 项",
                              { n: order },
                            )}
                      </span>
                    )}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        {!props.loading && !props.error && hiddenCount.value > 0 && (
          <Button
            size="small"
            type="link"
            class="rematch-result-grid__more"
            onClick={() => (expanded.value = true)}
          >
            {bridgeT("shareAdmin.rematch.expandMore", "展开其余 {n} 条", {
              n: hiddenCount.value,
            })}
          </Button>
        )}
        {!props.loading &&
          !props.error &&
          expanded.value &&
          hiddenCount.value > 0 && (
            <Button
              size="small"
              type="link"
              class="rematch-result-grid__more"
              onClick={() => (expanded.value = false)}
            >
              {bridgeT("shareAdmin.rematch.collapseResults", "收起")}
            </Button>
          )}
      </div>
    );
  },
});
