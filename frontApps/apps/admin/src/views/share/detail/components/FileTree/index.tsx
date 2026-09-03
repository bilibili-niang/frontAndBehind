import { computed, defineComponent, PropType, ref } from "vue";
import { Icon } from "@pkg/ui";
import type { FileTreeNode } from "../../utils";
import { formatBytes } from "../../utils";
import "./index.scss";

const FileTree = defineComponent({
  name: "FileTree",
  props: {
    node: {
      type: Object as PropType<FileTreeNode>,
      required: true,
    },
    depth: {
      type: Number,
      default: 0,
    },
    initiallyExpanded: {
      type: Boolean,
      default: false,
    },
  },
  setup(props) {
    const expanded = ref(props.initiallyExpanded);
    const children = computed(() => props.node.children || []);
    const isDirectory = computed(() => props.node.type === "dir");
    const canExpand = computed(
      () => isDirectory.value && children.value.length > 0,
    );

    const toggle = () => {
      if (canExpand.value) expanded.value = !expanded.value;
    };

    return () => (
      <div
        class={[
          "share-file-tree",
          `share-file-tree--depth-${Math.min(props.depth, 5)}`,
        ]}
      >
        <button
          type="button"
          class={[
            "share-file-tree__row",
            {
              "share-file-tree__row--directory": isDirectory.value,
              "share-file-tree__row--expanded": expanded.value,
              "share-file-tree__row--static": !canExpand.value,
            },
          ]}
          onClick={toggle}
          aria-expanded={canExpand.value ? expanded.value : undefined}
          title={props.node.name}
        >
          <span class="share-file-tree__toggle" aria-hidden="true">
            {canExpand.value ? (expanded.value ? "−" : "+") : "·"}
          </span>
          <Icon
            name={isDirectory.value ? "folder-arrow" : "notebook-and-pen"}
          />
          <span class="share-file-tree__name">{props.node.name}</span>
          {isDirectory.value ? (
            <span class="share-file-tree__count">
              {children.value.length} 项
            </span>
          ) : (
            <span class="share-file-tree__size">
              {formatBytes(props.node.size)}
            </span>
          )}
        </button>
        {canExpand.value && expanded.value && (
          <div class="share-file-tree__children">
            {children.value.map((child, index) => (
              <FileTree
                key={`${child.type}-${child.name}-${index}`}
                node={child}
                depth={props.depth + 1}
              />
            ))}
          </div>
        )}
      </div>
    );
  },
});

export default FileTree;
