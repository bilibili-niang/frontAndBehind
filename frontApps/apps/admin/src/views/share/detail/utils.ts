import type { FileTreeNode } from "@pkg/core";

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

// ========== 资源类型识别（详情页类型视觉区分用） ==========

/** 可做视觉区分的资源类型；null 表示无明确类型（页面保持中性主色） */
export type ResourceKind =
  | "game"
  | "film"
  | "tv"
  | "anime"
  | "book"
  | "course"
  | "software";

export interface ResourceKindInfo {
  kind: ResourceKind | null;
  /** 命中的「资源分类」标签（徽章展示后从标签 chips 里剔除，避免重复） */
  tag: { id: string; name: string } | null;
}

/** 「资源分类」类型下的标签名 → 资源类型（新增类型时在此登记即可获得专属配色） */
const KIND_TAG_NAMES: Record<string, ResourceKind> = {
  游戏: "game",
  影片: "film",
  电影: "film",
  剧集: "tv",
  电视剧: "tv",
  动漫: "anime",
  动画: "anime",
  电子书: "book",
  小说: "book",
  漫画: "book",
  网课: "course",
  课程: "course",
  教程: "course",
  软件: "software",
  工具: "software",
};

/** 无类型标签时按刮削元数据兜底 */
const MEDIA_TYPE_KIND: Record<string, ResourceKind> = {
  game: "game",
  movie: "film",
  tv: "tv",
};

/** 资源类型判定：资源分类标签优先（人工标注意图）→ 刮削 mediaType 兜底 */
export function resolveResourceKind(share: {
  tags?: Array<{ id: string; name: string; typeName?: string }>;
  tmdbMeta?: { mediaType?: string } | null;
}): ResourceKindInfo {
  for (const tag of share.tags ?? []) {
    if (tag.typeName && tag.typeName !== "资源分类") continue;
    const kind = KIND_TAG_NAMES[tag.name];
    if (kind) return { kind, tag: { id: tag.id, name: tag.name } };
  }
  const mediaKind = share.tmdbMeta?.mediaType
    ? MEDIA_TYPE_KIND[share.tmdbMeta.mediaType]
    : undefined;
  return { kind: mediaKind ?? null, tag: null };
}

/** 影片信息卡的类型 Tag（游戏/电影/剧集）是否与页面类型徽章语义重复 */
export function mediaTypeMatchesKind(
  kind: ResourceKind | null,
  mediaType?: string,
): boolean {
  if (!kind || !mediaType) return false;
  return MEDIA_TYPE_KIND[mediaType] === kind;
}
