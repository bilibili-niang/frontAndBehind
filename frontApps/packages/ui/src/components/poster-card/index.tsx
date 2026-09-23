import { computed, defineComponent, type PropType } from "vue";
import { RouterLink } from "vue-router";
import { useCardTilt } from "../../composables/use-card-tilt";
import EmptyImage from "../empty/Image";
import "../resource-card/index.scss";

/**
 * 海报卡片壳：资源列表卡（ResourceCard）/ 作品聚合卡（WorkCardItem）/
 * 详情海报卡（MediaPosterCard）共用的卡片视觉与交互基座。
 *
 * 结构 card-wrap > card > card-bg（+ 可选 card-info 信息层），样式由
 * resource-card 的全局样式提供（card-wrap/card/card-bg/card-info/空态 fallback）。
 * to 有值渲染 RouterLink，否则渲染非交互 div（onClick 等经 attrs 透传）；
 * 倾斜参数、空态插画文案、根节点附加 class 均可配。
 */
export default defineComponent({
  name: "PosterCard",
  props: {
    /** 海报图 URL；空渲染空态（默认小黑插画 + emptyText，可用 empty slot 覆盖） */
    image: { type: String, default: "" },
    imageAlt: { type: String, default: "" },
    /** 跳转目标；空渲染 div */
    to: { type: String, default: "" },
    /** 外部链接（网盘资源直跳等）：有值优先于 to，渲染 <a target="_blank">，不再内部路由下钻 */
    href: { type: String, default: "" },
    ariaLabel: { type: String, default: "" },
    /** 已读降权（列表场景，透明度弱化） */
    seen: { type: Boolean, default: false },
    /** 根节点附加 class（平台配色 / 页面私有钩子），支持数组与对象语法 */
    rootClass: {
      type: [String, Array, Object] as PropType<
        string | string[] | Record<string, boolean>
      >,
      default: "",
    },
    tilt: {
      type: Object as PropType<{ maxTilt?: number; maxShift?: number }>,
      default: () => ({}),
    },
    emptyText: { type: String, default: "暂无海报" },
  },
  setup(props, { slots, attrs }) {
    const { cardRef, onHoverEnter, onHoverMove, onHoverLeave } =
      useCardTilt(props.tilt);

    const bgStyle = computed(() =>
      props.image ? { backgroundImage: `url(${props.image})` } : {},
    );

    const renderBg = () => (
      <div class={["card-bg", { "card-bg--no-image": !props.image }]} style={bgStyle.value}>
        {!props.image &&
          (slots.empty ? (
            slots.empty()
          ) : (
            <div class="card-bg__fallback">
              <EmptyImage small />
              <span class="card-bg__fallback-text">{props.emptyText}</span>
            </div>
          ))}
      </div>
    );

    return () => {
      const rootProps = {
        class: ["card-wrap", props.rootClass, { "resource-card--seen": props.seen }],
        "aria-label": props.ariaLabel || undefined,
        onMouseenter: onHoverEnter,
        onMousemove: onHoverMove,
        onMouseleave: onHoverLeave,
        ...attrs,
      };
      const card = (
        <div ref={cardRef} class="card">
          {renderBg()}
          {slots.info && <div class="card-info">{slots.info()}</div>}
        </div>
      );
      if (props.href) {
        return (
          <a {...rootProps} href={props.href} target="_blank" rel="noopener noreferrer">
            {card}
          </a>
        );
      }
      return props.to ? (
        <RouterLink {...rootProps} to={props.to}>
          {card}
        </RouterLink>
      ) : (
        <div {...rootProps}>{card}</div>
      );
    };
  },
});
