import { computed, defineComponent, type PropType } from "vue";
import { useRouter } from "vue-router";
import { useCardTilt } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import type { WorkCard } from "@/api/share";
import "./index.scss";

// 作品聚合卡：复用 ResourceCard 的卡片视觉与 3D 倾斜交互（card-wrap/card-info 等全局 class），
// 点击进入作品详情页（同 TMDB 作品的全部版本聚合）；未匹配作品本身即唯一版本，直接进资源详情
export default defineComponent({
  name: "WorkCardItem",
  props: {
    work: { type: Object as PropType<WorkCard>, required: true },
  },
  setup(props) {
    const router = useRouter();
    const { cardRef, onHoverEnter, onHoverMove, onHoverLeave } = useCardTilt();

    const posterStyle = computed(() => {
      const url = props.work.posterPath ? tmdbImageUrl(props.work.posterPath) : "";
      return url ? { backgroundImage: `url(${url})` } : {};
    });

    const open = () => {
      if (props.work.tmdbId) void router.push(`/share/work/${props.work.tmdbId}`);
      else void router.push(`/share/detail/${props.work.id}`);
    };

    return () => (
      <div
        class={["card-wrap", "work-card-item"]}
        role="link"
        tabindex={0}
        aria-label={`查看作品：${props.work.title}，共 ${props.work.versionCount} 个版本`}
        onClick={open}
        onKeydown={(e: KeyboardEvent) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            open();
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
