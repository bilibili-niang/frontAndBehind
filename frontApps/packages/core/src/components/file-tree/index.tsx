import { defineComponent, PropType, ref } from "vue";
import { Icon } from "@pkg/ui";
import "./index.scss";

/** 资源文件树节点（后端 fileTree.tree 结构） */
export interface FileTreeNode {
  name: string;
  type: "dir" | "file";
  size?: number;
  children?: FileTreeNode[];
}

/** 字节数 → 人类可读大小 */
const formatBytes = (value: number | null | undefined) => {
  if (!value || value < 0) return "大小未知";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  const size = value / 1024 ** index;
  return `${size.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
};

// 单组件递归渲染：展开状态收敛为一个 Set，支持展开全部/收起全部（expose）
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

    // 单选选中态：点击行选中（高亮），再点同行取消；目录行选中同时展开/收起
    const selectedKey = ref<string | null>(null);
    const select = (key: string) => {
      selectedKey.value = selectedKey.value === key ? null : key;
    };

    const renderNode = (node: FileTreeNode, key: string) => {
      const children = node.children || [];
      const isDirectory = node.type === "dir";
      const canExpand = isDirectory && children.length > 0;
      const expanded = expandedKeys.value.has(key);
      const selected = selectedKey.value === key;

      return (
        <div class="file-tree__branch" key={key}>
          <button
            type="button"
            class={[
              "file-tree__row",
              {
                "file-tree__row--leaf": !canExpand,
                "file-tree__row--selected": selected,
              },
            ]}
            onClick={() => {
              select(key);
              if (canExpand) toggle(key);
            }}
            aria-expanded={canExpand ? expanded : undefined}
            aria-selected={selected}
            title={node.name}
          >
            <span
              class={[
                "file-tree__caret",
                {
                  "file-tree__caret--open": expanded,
                  "file-tree__caret--leaf": !canExpand,
                },
              ]}
              aria-hidden="true"
            >
              <Icon name="down-solid" />
            </span>
            <Icon name={isDirectory ? "folder-arrow" : "notebook-and-pen"} />
            <span class="file-tree__name">{node.name}</span>
            <span class="file-tree__count">
              {isDirectory ? `${children.length} 项` : formatBytes(node.size)}
            </span>
          </button>
          {canExpand && (
            <div class={{ 'file-tree__children-wrap': true, 'file-tree__children-wrap--open': expanded }}>
              <div class="file-tree__children">
                {children.map((child, index) =>
                  renderNode(child, `${key}-${index}`),
                )}
              </div>
            </div>
          )}
        </div>
      );
    };

    return () => (
      <div class="file-tree">{renderNode(props.node, ROOT_KEY)}</div>
    );
  },
});

export default FileTree;
