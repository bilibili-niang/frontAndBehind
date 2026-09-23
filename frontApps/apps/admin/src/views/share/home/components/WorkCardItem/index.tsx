import { computed, defineComponent, type PropType } from "vue";
import { useRouter } from "vue-router";
import { PosterCard } from "@pkg/ui";
import { tmdbImageUrl } from "@pkg/utils";
import { formatBytes } from "../../../detail/utils";
import type { ShareItemCard } from "@/api/share";
import "./index.scss";

// 作品聚合卡：PosterCard 壳 + 作品信息层（版本数/年份/评分/浏览），
// 点击进入条目详情页（该条目所属的全部网盘资源版本）；id 缺省的旧数据回退组键或资源详情
export default defineComponent({
  name: "WorkCardItem",
  props: {
    work: { type: Object as PropType<ShareItemCard>, required: true },
  },
  setup(props) {
    const router = useRouter();

    const posterUrl = computed(() =>
      props.work.posterPath ? tmdbImageUrl(props.work.posterPath) : "",
    );

    const open = () => {
      // item 化规范化后卡 id 即条目 id（32 位十六进制，URL 安全免编码），直接进条目版本页；
      // 组键含冒号需编码；双缺的脏数据兜底资源详情页
      if (props.work.id) void router.push(`/share/work/${props.work.id}`);
      else if (props.work.groupKey) void router.push(`/share/work/${encodeURIComponent(props.work.groupKey)}`);
      else void router.push(`/share/detail/${props.work.id}`);
    };

    return () => (
      <PosterCard
        rootClass="work-card-item"
        image={posterUrl.value}
        ariaLabel={`查看作品：${props.work.title}，共 ${props.work.versionCount} 个版本`}
        role="link"
        tabindex={0}
        onClick={open}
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
                  {props.work.versionCount} 个版本
                </span>
                <span class="resource-card__tag resource-card__platform card-info-platform">
                  {props.work.seasonNumber > 0 ? `第 ${props.work.seasonNumber} 季` : props.work.year ? `${props.work.year} 年` : "作品"}
                </span>
              </div>
              <h3 class="card-info-title">{props.work.title}</h3>
              {/* 0922 T2.2：评分与大小常显（hover 不再是唯一获知途径）；年份/版本数已在海报角标 */}
              <div class="card-info-meta-line">
                <span>
                  {props.work.rating ? `${Number(props.work.rating).toFixed(1)} 分` : "暂无评分"}
                </span>
                {props.work.totalSize != null && <span>{formatBytes(props.work.totalSize)}</span>}
              </div>
              <div class="card-info-secondary">
                <div class="card-info-meta">
                  <span>{props.work.viewCount} 次浏览</span>
                </div>
                <div class="card-info-footer">
                  <span class="card-info-action">
                    {(props.work.externalId || props.work.versionCount > 1) ? "查看全部版本" : "查看详情"}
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
