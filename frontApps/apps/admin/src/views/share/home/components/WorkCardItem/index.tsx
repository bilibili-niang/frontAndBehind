import { computed, defineComponent, type PropType } from "vue";
import { useCardTilt } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import type { WorkCard } from "@/api/share";
import "./index.scss";

// 作品聚合卡：复用 ResourceCard 的卡片视觉与 3D 倾斜交互（card-wrap/card-info 等全局 class），
// 仅交互不同——点击展开版本面板而非跳转（未匹配作品由父级兜底跳详情）
export default defineComponent({
  name: "WorkCardItem",
  props: {
    work: { type: Object as PropType<WorkCard>, required: true },
    active: { type: Boolean, default: false },
  },
  emits: ["toggle"],
  setup(props, { emit }) {
    const { cardRef, onHoverEnter, onHoverMove, onHoverLeave } = useCardTilt();

    const posterStyle = computed(() => {
      const url = props.work.posterPath ? tmdbImageUrl(props.work.posterPath) : "";
      return url ? { backgroundImage: `url(${url})` } : {};
    });

    return () => (
      <div
        class={[
          "card-wrap",
          "work-card-item",
          { "work-card-item--active": props.active },
        ]}
        role="button"
        tabindex={0}
        aria-label={`查看作品：${props.work.title}，共 ${props.work.versionCount} 个版本`}
        onClick={() => emit("toggle", props.work)}
        onKeydown={(e: KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            emit("toggle", props.work);
          }
        }}
        onMouseenter={onHoverEnter}
        onMousemove={onHoverMove}
        onMouseleave={onHoverLeave}
      >
        <div ref={cardRef} class="card">
          <div
            class={["card-bg", { "card-bg--no-image": !props.work.posterPath }]}
            style={posterStyle.value}
          />
          <div class="card-info">
            <div class="card-info-head">
              <span class="resource-card__tag resource-card__status resource-card__status--valid">
                {props.work.versionCount} 个版本
              </span>
              <span class="resource-card__tag resource-card__platform card-info-platform">
                {props.work.year ? `${props.work.year} 年` : "作品"}
              </span>
            </div>
            <h3 class="card-info-title">{props.work.title}</h3>
            <div class="card-info-secondary">
              <div class="card-info-meta">
                <span>
                  {props.work.rating ? `${Number(props.work.rating).toFixed(1)} 分` : "暂无评分"}
                </span>
                <span>{props.work.viewCount} 次浏览</span>
              </div>
              <div class="card-info-footer">
                <span class="card-info-action">
                  {props.work.tmdbId ? "查看全部版本" : "查看详情"}
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  },
});
