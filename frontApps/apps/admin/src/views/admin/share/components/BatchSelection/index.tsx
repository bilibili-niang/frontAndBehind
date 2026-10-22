/**
 * BatchSelection — 多选批量操作条统一组件
 *
 * 收敛 share 管理四页（list/items/report/review）镜像的
 * 「已选 N 条 + 操作按钮（插槽）+ 取消选择」工具条。
 * 样式以资源列表版为准（主色底、可换行、移动端按钮均分）。
 */
import { defineComponent } from "vue";
import { Button } from "@pkg/ui";
import "./index.scss";

export default defineComponent({
  name: "ShareBatchSelection",
  props: {
    count: { type: Number, required: true },
  },
  emits: ["clear"],
  setup(props, { slots, emit }) {
    return () => (
      <span class="admin-share-batch-selection">
        <span class="admin-share-batch-selection__count">
          已选 {props.count} 条
        </span>
        {slots.default?.()}
        <Button type="text" onClick={() => emit("clear")}>
          取消选择
        </Button>
      </span>
    );
  },
});
