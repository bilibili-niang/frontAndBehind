import { defineComponent, PropType, ref } from "vue";
import { Icon } from "@pkg/ui";
import type { FileTreeNode } from "../../utils";
import { formatBytes } from "../../utils";
import "./index.scss";

// 单组件递归渲染：展开状态收敛为一个 Set，支持展开全部/收起全部
const FileTree = defineComponent({
  name: "FileTree",
  props: {
    node: {
      type: Object as PropType<FileTreeNode>,
      required: true,
    },
  },
  setup(props, { expose }) {
    const ROOT_KEY = "node-0";

    const dirKeys: string[] = [];
    const collectDirKeys = (node: FileTreeNode, key: string) => {
      if (node.type !== "dir") return;
      dirKeys.push(key);
      (node.children || []).forEach((child, index) =>
        collectDirKeys(child, `${key}-${index}`),
      );
    };
    collectDirKeys(props.node, ROOT_KEY);

    // 默认全展开：通栏卡片下直接呈现完整内容，用户可一键收起
    const expandedKeys = ref(new Set<string>(dirKeys));

    const expandAll = () => {
      expandedKeys.value = new Set(dirKeys);
    };

    const collapseAll = () => {
      expandedKeys.value = new Set();
    };

    expose({ expandAll, collapseAll });

    const toggle = (key: string) => {
      const next = new Set(expandedKeys.value);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      expandedKeys.value = next;
    };

    const renderNode = (node: FileTreeNode, key: string) => {
      const children = node.children || [];
      const isDirectory = node.type === "dir";
      const canExpand = isDirectory && children.length > 0;
      const expanded = expandedKeys.value.has(key);

      return (
        <div class="share-file-tree__branch" key={key}>
          <button
            type="button"
            class={[
              "share-file-tree__row",
              { "share-file-tree__row--leaf": !canExpand },
            ]}
            onClick={canExpand ? () => toggle(key) : undefined}
            aria-expanded={canExpand ? expanded : undefined}
            title={node.name}
          >
            <span
              class={[
                "share-file-tree__caret",
                {
                  "share-file-tree__caret--open": expanded,
                  "share-file-tree__caret--leaf": !canExpand,
                },
              ]}
              aria-hidden="true"
            >
              <Icon name="down-solid" />
            </span>
            <Icon name={isDirectory ? "folder-arrow" : "notebook-and-pen"} />
            <span class="share-file-tree__name">{node.name}</span>
            <span class="share-file-tree__count">
              {isDirectory ? `${children.length} 项` : formatBytes(node.size)}
            </span>
          </button>
          {canExpand && expanded && (
            <div class="share-file-tree__children">
              {children.map((child, index) =>
                renderNode(child, `${key}-${index}`),
              )}
            </div>
          )}
        </div>
      );
    };

    return () => (
      <div class="share-file-tree">{renderNode(props.node, ROOT_KEY)}</div>
    );
  },
});

export default FileTree;
