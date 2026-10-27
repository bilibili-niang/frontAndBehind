/**
 * Admin Share List - 表格列配置工厂
 *
 * 自 index.tsx 拆出（纯移动）：12 列 customRender 原样迁移，BEM 类名与注释随行。
 * 4 个响应源（isMobileViewport/resourceTagOptions/resourceTagIds/platformColumnFilterOptions）
 * 与行内 handler 全部经 deps 注入，本文件不直接 import 页面级 ref。
 * 调用方在 table: () => ({...}) 函数式配置内每渲染求值调用本工厂，
 * 保持原「每次渲染生成纯对象」的响应性语义（列宽/filters/选中态随 ref 与 reactive 数组实时更新）。
 */
import type { Ref } from "vue";
import { Button, Tag } from "@pkg/ui";
import { formatDate } from "@pkg/core";
import { copyText } from "@pkg/utils";
import ShareResourceActions from "@/components/ShareResourceActions";
import {
  PLATFORM_TAG_LABEL,
  SOURCE_TYPE_TAG_LABEL,
  SOURCE_TYPE_TAG_OPTIONS,
  SHARE_STATUS_TAG_LABEL,
  SHARE_STATUS_TAG_OPTIONS,
  LINK_STATUS_TAG_LABEL,
  LINK_STATUS_TAG_OPTIONS,
  AI_REVIEW_STATUS_TAG_OPTIONS,
  AI_REVIEW_STATUS_TAG_LABEL,
  META_MATCH_STATUS_TAG_OPTIONS,
  META_MATCH_STATUS_TAG_LABEL,
} from "@/constants/share";
import type { ShareItem } from "@/api/share";
import {
  CODE_STATUS_FILTER_OPTIONS,
  deriveCodeStatus,
  toColumnFilters,
} from "./constants";

interface TableColumnsDeps {
  /** 移动端视口（matchMedia 同步；标题列固定左侧/宽度收窄） */
  isMobileViewport: Ref<boolean>;
  /** 「类型」列头筛选选项（reactive 数组，异步拉取后 push 动态更新） */
  resourceTagOptions: any[];
  /** 资源分类标签 id 集合（tags 列只展示"资源分类"类型下的标签） */
  resourceTagIds: Ref<Set<string>>;
  /** 「平台」列头筛选选项（reactive 数组，接口拉取成功后重置 push） */
  platformColumnFilterOptions: any[];
  /** 列表刷新（useSearchTable 产出） */
  refresh: () => void;
  /** 行内：详情 */
  handleViewDetail: (record: ShareItem) => Promise<void>;
  /** 行内：还原（软删行） */
  handleRestore: (record: any) => Promise<void>;
  /** 行内：硬删除（软删行） */
  handleHardDelete: (record: any) => void;
}

export const useTableColumns = (deps: TableColumnsDeps) => {
  const {
    isMobileViewport,
    resourceTagOptions,
    resourceTagIds,
    platformColumnFilterOptions,
    refresh,
    handleViewDetail,
    handleRestore,
    handleHardDelete,
  } = deps;

  return [
    // 固定宽 + ellipsis：长标题截断悬停显示（tableLayout fixed 下等比缩放，不按内容拉伸）；
    // 移动端横滚时标题固定左侧保持行上下文，宽度同步收窄（2026-10-09 移动端展示优化）
    // 移动端横滚时标题固定左侧保持行上下文，宽度同步收窄（2026-10-09 移动端展示优化）
    {
      dataIndex: "title",
      title: "标题",
      width: isMobileViewport.value ? 150 : 260,
      fixed: isMobileViewport.value ? "left" : undefined,
      ellipsis: true,
    },
    {
      dataIndex: "platform",
      title: "平台",
      width: 100,
      filters: toColumnFilters(platformColumnFilterOptions),
      filterMultiple: false,
      customRender: ({ text }: any) => {
        const conf = PLATFORM_TAG_LABEL[text as string];
        return conf ? (
          <Tag color={conf.color} size="small">
            {conf.label}
          </Tag>
        ) : (
          text || "-"
        );
      },
    },
    {
      dataIndex: "extractCode",
      // 列头过滤走派生态 codeStatus（columnKey 决定过滤参数名）
      key: "codeStatus",
      title: "提取码",
      width: 130,
      filters: toColumnFilters(CODE_STATUS_FILTER_OPTIONS),
      filterMultiple: false,
      customRender: ({ record }: any) => {
        const status = deriveCodeStatus(record);
        if (record.extractCode) {
          return (
            <span class="admin-share-code-cell">
              <span class="admin-share-code-cell__code">
                {status.label}
              </span>
              <Button
                type="link"
                size="small"
                onClick={() => copyText(record.extractCode!, "提取码已复制")}
              >
                复制
              </Button>
            </span>
          );
        }
        return (
          <Tag color={status.color} size="small">
            {status.label}
          </Tag>
        );
      },
    },
    {
      dataIndex: "tags",
      title: "类型",
      width: 120,
      filters: toColumnFilters(resourceTagOptions),
      filterMultiple: false,
      customRender: ({ record }: any) => {
        // 只展示"资源分类"类型下的标签（tmdb 的科幻/动作等 genre 不在此列）
        const typeTags = (record.tags ?? []).filter((t: any) =>
          resourceTagIds.value.has(t.id),
        );
        if (!typeTags.length) return "-";
        return (
          <span>
            {typeTags.map((t: any) => (
              <Tag key={t.id} color="blue" size="small">
                {t.name}
              </Tag>
            ))}
          </span>
        );
      },
    },
    {
      dataIndex: "sourceType",
      title: "来源",
      width: 80,
      filters: toColumnFilters(
        SOURCE_TYPE_TAG_OPTIONS.filter((o) => o.value !== "all"),
      ),
      filterMultiple: false,
      customRender: ({ text }: any) => {
        const conf = SOURCE_TYPE_TAG_LABEL[text] || {
          label: text || "-",
          color: "default",
        };
        return (
          <Tag color={conf.color} size="small">
            {conf.label}
          </Tag>
        );
      },
    },
    { dataIndex: "viewCount", title: "浏览", width: 80, sorter: true },
    {
      dataIndex: "status",
      title: "状态",
      width: 100,
      filters: toColumnFilters(SHARE_STATUS_TAG_OPTIONS),
      filterMultiple: false,
      customRender: ({ record, text }: any) => {
        // 0929：软删行（deletedAt 非空）优先显示「已删除」徽章；还原走操作列
        if (record.deletedAt) return <Tag size="small">已删除</Tag>;
        const conf = SHARE_STATUS_TAG_LABEL[text as number];
        return conf ? (
          <Tag color={conf.color} size="small">
            {conf.label}
          </Tag>
        ) : (
          "-"
        );
      },
    },
    {
      dataIndex: "linkStatus",
      title: "链接状态",
      width: 100,
      filters: toColumnFilters(LINK_STATUS_TAG_OPTIONS),
      filterMultiple: false,
      customRender: ({ text }: any) => {
        const conf = LINK_STATUS_TAG_LABEL[text as number];
        return conf ? (
          <Tag color={conf.color} size="small">
            {conf.label}
          </Tag>
        ) : (
          "-"
        );
      },
    },
    {
      // 是否有文件树（hasTree 生成列布尔投影；与提取码「免码」判定同源口径）
      dataIndex: "hasTree",
      title: "文件树",
      width: 90,
      filters: toColumnFilters([
        { label: "有文件树", value: "true" },
        { label: "无文件树", value: "false" },
      ]),
      filterMultiple: false,
      customRender: ({ record }: any) =>
        record.hasTree ? (
          <Tag color="green" size="small">
            有树
          </Tag>
        ) : (
          <Tag size="small">无树</Tag>
        ),
    },
    {
      dataIndex: "aiReviewStatus",
      title: "AI 识别",
      width: 110,
      filters: toColumnFilters(
        AI_REVIEW_STATUS_TAG_OPTIONS.filter((o) => o.value !== ""),
      ),
      filterMultiple: false,
      customRender: ({ record }: any) => {
        const status = record.aiReviewStatus as
          string | null | undefined;
        if (!status) return <Tag size="small">未审查</Tag>;
        const conf = AI_REVIEW_STATUS_TAG_LABEL[status];
        if (!conf) return <Tag size="small">{status}</Tag>;
        const result = record.aiReviewResult as
          Record<string, any> | null | undefined;
        // hover 摘要：内容类型/误匹配作品数（2026-10-04 列表瘦载荷：后端只投影 kind +
        // rejectedWorksCount，完整审计 JSON 不再随列表下发）
        const parts: string[] = [];
        if (result?.kind) parts.push(`类型 ${result.kind}`);
        if (result?.rejectedWorksCount)
          parts.push(`未采纳作品 ${result.rejectedWorksCount}`);
        return (
          <Tag
            color={conf.color}
            size="small"
            title={parts.join(" · ")}
          >
            {conf.label}
          </Tag>
        );
      },
    },
    {
      dataIndex: "metaMatchStatus",
      title: "刮削状态",
      width: 100,
      filters: toColumnFilters(META_MATCH_STATUS_TAG_OPTIONS),
      filterMultiple: false,
      customRender: ({ text }: any) => {
        const conf = META_MATCH_STATUS_TAG_LABEL[text as string];
        return conf ? (
          <Tag color={conf.color} size="small">
            {conf.label}
          </Tag>
        ) : (
          "-"
        );
      },
    },
    {
      dataIndex: "createdAt",
      title: "发布时间",
      width: 160,
      sorter: true,
      customRender: ({ text }: any) => formatDate(text) || "-",
    },
    {
      dataIndex: "actions",
      title: "操作",
      width: 150,
      fixed: "right",
      customRender: ({ record }: any) => (
        <div class="share-list-row-actions">
          <Button size="small" onClick={() => handleViewDetail(record)}>
            详情
          </Button>
          {/* 2026-10-06 操作组与详情页同步：正常行内嵌 ShareResourceActions（检测/刷树/上下架/刮削/
            手动匹配/AI 识别/编辑标签/恢复/删除 全量，WS 进度内建）；软删行（deletedAt 非空）组件
            不覆盖软删态——维持原「还原+硬删除」（adminRestore 清 deletedAt 复位上架） */}
          {record.deletedAt ? (
            <span class="share-list-row-actions__purged">
              <Button
                size="small"
                type="primary"
                onClick={() => handleRestore(record)}
              >
                还原
              </Button>
              <Button
                size="small"
                danger
                onClick={() => handleHardDelete(record)}
              >
                硬删除
              </Button>
            </span>
          ) : (
            <ShareResourceActions
              record={record}
              onChanged={refresh}
              compact
              enableHardDelete
              mode="dropdown"
            />
          )}
        </div>
      ),
    },
  ];
};
