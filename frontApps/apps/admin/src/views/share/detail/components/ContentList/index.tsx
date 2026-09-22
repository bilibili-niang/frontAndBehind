import { computed, defineComponent, PropType, ref } from "vue";
import { tmdbImageUrl } from "@pkg/utils";
import { FileTree } from "@pkg/core";
import { comparePartItems, formatBytes, parsePartLabel } from "../../utils";
import "./index.scss";

/** evidence 命中的影片信息（详情接口 worksFilms 元素的相关字段） */
export interface ContentWork {
  title: string;
  posterPath: string | null;
  overview?: string | null;
  year?: number | null;
  voteAverage?: number | null;
  /** share_film_map.evidence.paths 原样（相对分享根的路径，"/" 连接）；主绑定边为 [] */
  itemPaths?: string[];
}

interface ContentItem {
  /** 唯一键（相对路径） */
  key: string;
  name: string;
  isDir: boolean;
  depth: number;
  /** 文件自身大小 / 文件夹子树聚合大小 */
  size: number;
  /** 文件夹内含文件数（文件项为 1） */
  fileCount: number;
  partLabel: string | null;
  /** 同部号多项时的版本后缀（"版本2" / ""） */
  versionSuffix: string;
  work: ContentWork | null;
  children: ContentItem[];
}

/** 递归聚合文件夹体积与文件数 */
function aggregate(node: { children?: any[] }): { size: number; fileCount: number } {
  let size = 0;
  let fileCount = 0;
  for (const child of node.children ?? []) {
    if (child.type === "dir") {
      const sub = aggregate(child);
      size += sub.size;
      fileCount += sub.fileCount;
    } else {
      size += Number(child.size) || 0;
      fileCount += 1;
    }
  }
  return { size, fileCount };
}

/**
 * 文件树 → 内容清单项（T1.3）：
 * 文件夹与文件各一项；path 为相对分享根的路径（不含根名），与 evidence.paths 同规则，
 * 用于把条目与 works 边对应（电锯惊魂实测："电锯惊魂 1-10部/第6部：万罚朝中...mp4"）。
 */
function buildItems(root: any, works: ContentWork[]): ContentItem[] {
  const workByPath = new Map<string, ContentWork>();
  for (const w of works) {
    for (const p of w.itemPaths ?? []) {
      if (typeof p === "string" && p && !workByPath.has(p)) workByPath.set(p, w);
    }
  }
  const build = (node: any, ancestors: string[], depth: number): ContentItem[] => {
    const items: ContentItem[] = (node.children ?? []).map((child: any) => {
      const path = [...ancestors, child.name].join("/");
      const isDir = child.type === "dir";
      const children = isDir ? build(child, [...ancestors, child.name], depth + 1) : [];
      // 文件夹取子树聚合；文件取自身 size（文件无 children，聚合会得 0）
      const agg = isDir ? aggregate(child) : { size: Number(child.size) || 0, fileCount: 1 };
      return {
        key: path,
        name: String(child.name ?? ""),
        isDir,
        depth,
        size: agg.size,
        fileCount: agg.fileCount,
        partLabel: parsePartLabel(String(child.name ?? "")),
        versionSuffix: "",
        work: workByPath.get(path) ?? null,
        children,
      } satisfies ContentItem;
    });
    items.sort((a, b) =>
      comparePartItems({ name: a.name, partLabel: a.partLabel }, { name: b.name, partLabel: b.partLabel }),
    );
    // 同一父级内号重复（同部多版本）：按排序后出现次序追加 版本N 后缀
    const labelCount = new Map<string, number>();
    for (const item of items) {
      if (!item.partLabel) continue;
      const seen = (labelCount.get(item.partLabel) ?? 0) + 1;
      labelCount.set(item.partLabel, seen);
      if (seen > 1) item.versionSuffix = `版本${seen}`;
    }
    return items;
  };
  return build(root, [], 0);
}

function countAll(items: ContentItem[]): { total: number; files: number; size: number } {
  let total = 0;
  let files = 0;
  let size = 0;
  for (const item of items) {
    total += 1;
    if (item.isDir) {
      const sub = countAll(item.children);
      total += sub.total;
      files += sub.files;
      size += sub.size;
    } else {
      files += 1;
      size += item.size;
    }
  }
  return { total, files, size };
}

/** 单行（文件夹可折叠；文件带部号徽章与 evidence 命中的影视信息行） */
const ContentRow = defineComponent({
  name: "ShareContentRow",
  props: {
    item: { type: Object as PropType<ContentItem>, required: true },
    collapsed: { type: Object as PropType<Set<string>>, required: true },
  },
  emits: ["toggle"],
  setup(props, { emit }) {
    return () => {
      const item = props.item;
      const isCollapsed = props.collapsed.has(item.key);
      const work = item.work;
      return (
        <li class="share-detail__content-node">
          {item.isDir ? (
            <button
              type="button"
              class="share-detail__content-row share-detail__content-row--dir"
              aria-expanded={!isCollapsed}
              onClick={() => emit("toggle", item.key)}
            >
              <span class="share-detail__content-chevron" aria-hidden="true">
                {isCollapsed ? "▸" : "▾"}
              </span>
              <span class="share-detail__content-name">{item.name}</span>
              {item.partLabel && <span class="share-detail__content-badge">{item.partLabel}</span>}
              <span class="share-detail__content-meta">
                {item.fileCount} 个文件 · {formatBytes(item.size)}
              </span>
            </button>
          ) : (
            <div class="share-detail__content-row share-detail__content-row--file">
              <span class="share-detail__content-name">{item.name}</span>
              {item.partLabel && <span class="share-detail__content-badge">{item.partLabel}</span>}
              {item.versionSuffix && <span class="share-detail__content-version">{item.versionSuffix}</span>}
              <span class="share-detail__content-meta">{formatBytes(item.size)}</span>
            </div>
          )}
          {work && (
            <div class="share-detail__content-work">
              {work.posterPath ? (
                <img
                  class="share-detail__content-work-poster"
                  src={tmdbImageUrl(work.posterPath) ?? ""}
                  alt={`${work.title} 海报`}
                  loading="lazy"
                />
              ) : (
                <span class="share-detail__content-work-poster share-detail__content-work-poster--empty" aria-hidden="true">
                  暂无海报
                </span>
              )}
              <span class="share-detail__content-work-body">
                <span class="share-detail__content-work-title">{work.title}</span>
                {(work.year != null || work.voteAverage != null) && (
                  <span class="share-detail__content-work-meta">
                    {work.year != null ? <span>{work.year}</span> : null}
                    {work.voteAverage != null ? <span>{Number(work.voteAverage).toFixed(1)} 分</span> : null}
                  </span>
                )}
                {work.overview && <span class="share-detail__content-work-overview">{work.overview}</span>}
              </span>
            </div>
          )}
          {item.isDir && !isCollapsed && item.children.length > 0 && (
            <ul class="share-detail__content-children">
              {item.children.map((child) => (
                <ContentRow key={child.key} item={child} collapsed={props.collapsed} onToggle={(key: string) => emit("toggle", key)} />
              ))}
            </ul>
          )}
        </li>
      );
    };
  },
});

/**
 * 内容清单（0922 T1.3）：替代原「包含作品」works 聚合卡——
 * 按文件树条目平铺展示，部号/集号从名称解析，evidence 命中的条目带影视信息行；
 * 底部保留「原始树视图」折叠入口（复用 FileTree）。
 */
export default defineComponent({
  name: "ShareContentList",
  components: { FileTree, ContentRow },
  props: {
    tree: { type: Object as PropType<any>, default: null },
    works: { type: Array as PropType<ContentWork[]>, default: () => [] },
    truncated: { type: Boolean, default: false },
  },
  setup(props) {
    const collapsed = ref<Set<string>>(new Set());
    const showRawTree = ref(false);

    const items = computed(() => (props.tree ? buildItems(props.tree, props.works ?? []) : []));
    const stats = computed(() => countAll(items.value));

    const toggleFolder = (key: string) => {
      const next = new Set(collapsed.value);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      collapsed.value = next;
    };

    return () => (
      <section class="share-detail__content-list">
        <div class="share-detail__section-heading">
          <span>内容清单</span>
          <button type="button" class="share-detail__content-raw-toggle" onClick={() => (showRawTree.value = !showRawTree.value)}>
            {showRawTree.value ? "收起原始树视图" : "原始树视图"}
          </button>
        </div>
        {!props.tree ? (
          <div class="share-detail__tree-empty">暂未获取目录结构，资源链接仍可正常访问。</div>
        ) : (
          <>
            <div class="share-detail__tree-summary">
              <span>
                {stats.value.total} 项 · {stats.value.files} 个文件
              </span>
              <span>{formatBytes(stats.value.size)}</span>
            </div>
            {props.truncated && <p class="share-detail__tree-notice">目录过深或条目过多，当前仅展示部分内容。</p>}
            {items.value.length > 0 ? (
              <ul class="share-detail__content-nodes">
                {items.value.map((item) => (
                  <ContentRow key={item.key} item={item} collapsed={collapsed.value} onToggle={toggleFolder} />
                ))}
              </ul>
            ) : (
              <div class="share-detail__tree-empty">目录暂时为空。</div>
            )}
            {showRawTree.value && (
              <div class="share-detail__tree-scroll">
                <FileTree node={props.tree} />
              </div>
            )}
          </>
        )}
      </section>
    );
  },
});
