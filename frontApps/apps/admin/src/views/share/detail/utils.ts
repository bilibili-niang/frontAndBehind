export interface FileTreeNode {
  name: string;
  type: "dir" | "file";
  size?: number;
  children?: FileTreeNode[];
}

export interface LinkFreshness {
  label: "最近检测" | "检测较早" | "建议复检" | "尚未检测";
  level: "recent" | "aging" | "stale" | "unknown";
}

export function getLinkFreshness(
  value: string | null | undefined,
  now = new Date(),
): LinkFreshness {
  if (!value) return { label: "尚未检测", level: "unknown" };

  const checkedAt = new Date(value);
  if (Number.isNaN(checkedAt.getTime()))
    return { label: "尚未检测", level: "unknown" };

  const elapsedDays = Math.max(
    0,
    Math.floor((now.getTime() - checkedAt.getTime()) / 86400000),
  );
  if (elapsedDays <= 7) return { label: "最近检测", level: "recent" };
  if (elapsedDays <= 30) return { label: "检测较早", level: "aging" };
  return { label: "建议复检", level: "stale" };
}

export function getTreeStats(node: FileTreeNode | null | undefined) {
  if (!node) return { directoryCount: 0, fileCount: 0 };

  return (node.children || []).reduce(
    (stats, child) => {
      const childStats = getTreeStats(child);
      return {
        directoryCount: stats.directoryCount + childStats.directoryCount,
        fileCount: stats.fileCount + childStats.fileCount,
      };
    },
    {
      directoryCount: node.type === "dir" ? 1 : 0,
      fileCount: node.type === "file" ? 1 : 0,
    },
  );
}

export function formatBytes(value: number | null | undefined) {
  if (!value || value < 0) return "大小未知";

  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(
    Math.floor(Math.log(value) / Math.log(1024)),
    units.length - 1,
  );
  const size = value / 1024 ** index;
  return `${size.toFixed(index === 0 ? 0 : 2)} ${units[index]}`;
}

export function formatDateTime(value: string | null | undefined) {
  if (!value) return "暂无记录";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "暂无记录";

  return date.toLocaleString("zh-CN", { hour12: false });
}
