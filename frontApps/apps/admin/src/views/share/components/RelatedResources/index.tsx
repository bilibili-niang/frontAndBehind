/**
 * 相关资源区块（2026-11-20 收录优化②）
 *
 * 目的：给详情页 / 作品页补内链。搜索引擎对「sitemap 里列出但没有任何内链指向」的
 * 长尾页信任度天然更低——内链是把 sitemap 条目变成可抓取图谱的关键。
 *
 * 数据链路：
 *   1. `getShareDetail(shareId)` 拿本资源的标签（`tags: {id,name,typeId,typeName}[]`）
 *   2. 取单个标签（优先「资源分类」类，区分度最高；否则第一个）
 *   3. `listShares({ tagIds: [tagId] })` 查同标签的其他资源，排除自身
 *
 * 传 `shareId` 而非 `tags` 的原因：作品页的版本行是精简集、不带 tags，
 * 统一由组件自拉详情可让两页共用同一份逻辑。
 *
 * 复用 `@pkg/ui` 的 ResourceCard（与 search / landing / VersionGrid 同构），
 * 卡片直接作为 grid item 被块化，aspect-ratio 才能生效。
 *
 * 三态：骨架屏（加载）/ 网格（有数据）/ 不渲染（无标签或查不到同标签资源）。
 */
import { defineComponent, onMounted, ref, watch } from "vue";
import { ResourceCard } from "@pkg/core";
import { getShareDetail, listShares, type ShareItem } from "@/api/share";
import { platformIconFor } from "@/constants/platformIcons";
import "./index.scss";
import { useI18n } from "vue-i18n";

/** 单次取多少条相关资源 */
const RELATED_SIZE = 8;

export default defineComponent({
  name: "RelatedResources",
  props: {
    /** 本资源 id：用于拉标签 + 从同标签结果里排除自己 */
    shareId: { type: String, required: true },
  },
  setup(props) {
    const { t } = useI18n();
    const list = ref<ShareItem[]>([]);
    const loading = ref(true);
    /** 标签名（区块标题旁的说明） */
    const tagName = ref("");
    /** 已用过的标签 id，避免同一标签重复请求 */
    let requestedTagId = "";

    const load = async () => {
      if (!props.shareId) {
        loading.value = false;
        return;
      }
      loading.value = true;

      // 1) 拿本资源标签
      const detailRes = await getShareDetail(props.shareId);
      const tags = detailRes?.isSuccess() ? (detailRes.getData()?.tags ?? []) : [];
      if (!tags.length) {
        list.value = [];
        tagName.value = "";
        loading.value = false;
        return;
      }

      // 2) 选单个标签：优先「资源分类」类（typeId/typeName 齐全），否则第一个
      const typed = tags.find((t) => t.typeName && t.typeId);
      const tag = typed ?? tags[0];
      if (!tag?.id || tag.id === requestedTagId) {
        loading.value = false;
        return;
      }
      requestedTagId = tag.id;
      tagName.value = tag.name ?? "";

      // 3) 查同标签的其他资源
      const res = await listShares({
        current: 1,
        size: RELATED_SIZE + 1,
        tagIds: [tag.id],
        sort: "viewCount",
      });
      if (res?.isSuccess()) {
        const records = res.getData()?.records ?? [];
        list.value = records
          .filter((r) => r.id !== props.shareId)
          .slice(0, RELATED_SIZE);
      }
      loading.value = false;
    };

    onMounted(load);
    // SPA 内跳到另一个资源（同组件复用）时重拉
    watch(
      () => props.shareId,
      () => {
        requestedTagId = "";
        void load();
      }
    );

    return () => {
      // 无标签 / 无同标签资源 → 整块不渲染（不占位、不出空态文案）
      if (!loading.value && list.value.length === 0) return null;

      return (
        <section class="related-resources" aria-label={t("sharePublic.card.related.title")}>
          <div class="related-resources__header">
            <h2 class="related-resources__title">{t("sharePublic.card.related.title")}</h2>
            {tagName.value && (
              <span class="related-resources__tag">{t("sharePublic.card.related.sameTag", { name: tagName.value })}</span>
            )}
          </div>

          {loading.value ? (
            <div class="related-resources__grid" aria-busy="true">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} class="related-resources__skeleton" />
              ))}
            </div>
          ) : (
            <div class="related-resources__grid">
              {/* 卡片直接作为 grid item（与 HotResourcesSection 同构）：
                  包一层 div 会停下 blockification，a.card-wrap 保持 inline 致 aspect-ratio 失效 */}
              {list.value.map((item) => (
                <ResourceCard
                  key={item.id}
                  item={item}
                  to={`/share/detail/${item.id}`}
                  platformIcon={platformIconFor(item.platform)}
                />
              ))}
            </div>
          )}
        </section>
      );
    };
  },
});
