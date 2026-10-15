/**
 * Admin Share List - 后台分享管理列表
 *
 * Story: 5.2-share-management-list（首次落地 useSearchTable）
 * 遵循 skill: use-search-table-modal/SKILL.md
 */

import { defineComponent, onMounted, reactive, ref } from "vue";
import { Button, Tag, message } from "@pkg/ui";
import { useModal, useSearchTable } from "@pkg/core";
import { useShareAsyncJob } from "@/composables/useShareAsyncJob";
import ShareResourceActions from "@/components/ShareResourceActions";
import { useShareStore } from "@/store/share";
import {
  adminGetShareDetail,
  adminListSharePlatforms,
  adminRestoreShare,
  adminBatchShareStatus,
  adminBatchDeleteShare,
  adminHardDeleteShare,
  adminBatchHardDeleteShare,
  adminBatchRestoreShare,
  adminRefreshFileTree,
  adminLinkCheck,
  adminTmdbEnrichByIds,
  adminImportExcel,
  getShareTagTypes,
  type LinkCheckParams,
  type LinkCheckProgress,
  type LinkCheckSummary,
  type TmdbEnrichProgress,
  type TmdbEnrichSummary,
  type ExcelImportProgress,
  type ExcelImportFinished,
  type ShareItem,
} from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";
import { useCopy } from "@/composables/useCopy";
import {
  SHARE_STATUS,
  SHARE_STATUS_TAG_LABEL,
  LINK_STATUS,
  LINK_STATUS_TAG_LABEL,
  SOURCE_TYPE_TAG_LABEL,
  PLATFORM_TAG_LABEL,
  PLATFORM_TAG_OPTIONS,
  SHARE_STATUS_TAG_OPTIONS,
  LINK_STATUS_TAG_OPTIONS,
  SOURCE_TYPE_TAG_OPTIONS,
  AI_REVIEW_STATUS_TAG_OPTIONS,
  AI_REVIEW_STATUS_TAG_LABEL,
  META_MATCH_STATUS_TAG_OPTIONS,
  META_MATCH_STATUS_TAG_LABEL,
  WS_TOPIC_PREFIX,
  ORIGIN_COUNTRY_OPTIONS } from "@/constants/share";
import { SHARE_MODAL_WIDTH } from "@/constants/share";
import ShareDetailModal from "./components/ShareDetailModal";
import ExcelImportModal from "./components/ExcelImportModal";
import "./index.scss";

/**
 * 提取码状态派生（提取码列展示与表头过滤同构）。
 * 决策树（按序判定，字段全部来自列表现有数据）：
 * 1. extractCode 有值 → 已有码，无需处理
 * 2. hasTree（fileTree.tree 非空，0929 列表瘦列后由后端投影布尔）→ 能拿到资源树 = 分享当前可直接访问（免码分享探测天然建树）→ 免码
 * 3. linkStatus=2 失效 → 链接已死
 * 4. linkStatus=1 且无树无码 → 缺码（活链但被锁：需码未解锁才拿不到树；提码找回功能已下线，仅作数据质量标记）
 * 5. 其余（0 未检测 / 3 检测异常）→ 待检测，先跑链接检测再判
 */
interface CodeStatusView {
  label: string;
  color: string;
}

const deriveCodeStatus = (record: ShareItem): CodeStatusView => {
  if (record.extractCode)
    return { label: record.extractCode, color: "success" };
  // 0929 瘦列：列表不返回 fileTree 全文，tree 存在性由后端 hasTree 布尔投影（详情仍带完整 fileTree）
  if (record.hasTree || record.fileTree?.tree)
    return { label: "免码", color: "default" };
  if (record.linkStatus === LINK_STATUS.INVALID)
    return { label: "失效", color: "default" };
  if (record.linkStatus === LINK_STATUS.VALID)
    return { label: "缺码", color: "warning" };
  return { label: "待检测", color: "default" };
};

export const routeMeta: RouteMeta = {
  title: "分享管理",
  order: 1,
  requiresAuth: true,
  role: "admin",
};

export default defineComponent({
  name: "AdminShareList",
  setup() {
    const store = useShareStore();
    const { copy } = useCopy();

    // 「类型」= 标签管理"资源分类"类型下的标签（字典式，运营可维护）。
    // resourceTagOptions 用 reactive 数组传给 Select，异步拉取后 push 仍会触发下拉更新
    const resourceTagOptions = reactive<any[]>([]);
    const resourceTagIds = ref<Set<string>>(new Set());

    const loadResourceTags = async () => {
      const res = await getShareTagTypes();
      if (!res?.isSuccess()) return;
      const categoryType = (res.getData() ?? []).find(
        (t) => t.name === "资源分类",
      );
      if (!categoryType) return;
      resourceTagOptions.push(
        ...categoryType.tags.map((t) => ({ value: t.id, label: t.name })),
      );
      resourceTagIds.value = new Set(categoryType.tags.map((t) => t.id));
    };
    onMounted(loadResourceTags);

    const handleRestore = async (record: any) => {
      await adminRestoreShare(record.id);
      refresh();
    };

    // 硬删除（回收站彻底清除）：仅软删行展示入口；物理删除不可恢复，连带清掉作品/标签关联。
    // 后端同口径兜底：仅已软删行生效，活行 400 拒绝（防绕过前端误删）
    const handleHardDelete = (record: any) => {
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "硬删除确认",
        width: SHARE_MODAL_WIDTH.CONFIRM,
        rootClassName: "admin-share-remove-confirm",
        content: () => (
          <div class="admin-share-enrich-confirm">
            将<b>硬删除（物理删除）</b>资源 <b>{record.title}</b>（
            {record.platform}），此操作不可恢复。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              记录与其作品/标签关联将一并从数据库清除，无法再还原，请谨慎操作。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              danger
              type="primary"
              onClick={async () => {
                modal?.close?.();
                try {
                  await adminHardDeleteShare(record.id);
                  refresh();
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确认硬删除
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    const handleViewDetail = async (record: ShareItem) => {
      try {
        const res = await adminGetShareDetail(record.id);
        if (!res?.isSuccess()) {
          message.error("获取详情失败");
          return;
        }
        const detail = res.getData();
        if (!detail) {
          message.error("获取详情失败");
          return;
        }
        let modal: { close?: () => void } | null = null;
        modal = useModal({
          title: "资源详情",
          width: SHARE_MODAL_WIDTH.DETAIL,
          rootClassName: "admin-share-detail-modal",
          content: () => <ShareDetailModal detail={detail} />,
          actions: () => (
            <>
              {detail.url && (
                <Button
                  type="primary"
                  onClick={() => window.open(detail.url, "_blank", "noopener")}
                >
                  打开网盘链接
                </Button>
              )}
              {detail.url && (
                <Button onClick={() => copy(detail.url)}>复制链接</Button>
              )}
              <Button
                onClick={() => {
                  modal?.close?.();
                  handleLinkCheck(record);
                }}
              >
                检测此链接
              </Button>
              <Button onClick={() => modal?.close?.()}>关闭</Button>
            </>
          ),
        });
      } catch {
        message.error("获取详情失败");
      }
    };

    // ========== 链接检测（单条/批量共用）：useShareAsyncJob 统一「HTTP 秒回 jobId → WS 进度 → 超时转后台」 ==========
    let linkCheckParams: LinkCheckParams | null = null;
    const linkCheckJob = useShareAsyncJob<
      LinkCheckProgress["summary"],
      Omit<LinkCheckSummary, "total">
    >({
      msgKey: "admin-share-link-check",
      emptyMessage: "没有待检测的链接",
      runningLabel: "链接检测中",
      topicPrefix: WS_TOPIC_PREFIX.linkCheck,
      estimateMsPerItem: 15_000,
      bufferMs: 30_000,
      start: () => adminLinkCheck(linkCheckParams!),
      formatProgress: (summary, current, total) =>
        `链接检测中 ${current}/${total}（有效 ${summary.valid} / 失效 ${summary.invalid} / 异常 ${summary.error}）…`,
      formatDone: (summary, total) =>
        `检测完成：有效 ${summary.valid} / 失效 ${summary.invalid} / 异常 ${summary.error}，共 ${total} 条`,
      onFinished: () => refresh(),
    });

    const startLinkCheck = (params: LinkCheckParams) => {
      linkCheckParams = params;
      return linkCheckJob.run();
    };

    const handleLinkCheck = (record: any) =>
      startLinkCheck({ ids: [record.id] });

    const handleBatchLinkCheck = () =>
      startLinkCheck({ scope: "pending", limit: 20 });

    // ========== 批量更新文件树（2026-10-10：选中资源立即建树，不等后台队列；
    // 复用 /share/file-tree/refresh 的 ids 入口，单条「更新文件树」同源） ==========
    let treeRefreshIds: string[] = [];
    const fileTreeJob = useShareAsyncJob<
      { updated: number; unchanged: number; failed: number },
      { total: number; updated: number; unchanged: number; failed: number }
    >({
      msgKey: "admin-share-file-tree-refresh",
      emptyMessage: "没有可刷新的资源",
      runningLabel: "文件树刷新中",
      topicPrefix: WS_TOPIC_PREFIX.fileTreeRefresh,
      // 单条探测走网盘 API（风控限速 800ms+），估 20s/条 + 60s 缓冲（与单条动作同参）
      estimateMsPerItem: 20_000,
      bufferMs: 60_000,
      start: () => adminRefreshFileTree(treeRefreshIds),
      formatProgress: (s, c, t) =>
        `文件树刷新中 ${c}/${t}（更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}）…`,
      formatDone: (s, t) =>
        `文件树刷新完成：更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: () => refresh(),
    });

    const handleTreeSelected = () => {
      const ids = selectedRowKeys.value;
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多刷新 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      treeRefreshIds = ids;
      fileTreeJob.run();
    };

    // ========== 多选批量操作 ==========
    // SearchTable 把 config.table 展开成 nativeProps 直传 AntTable；
    // table 配置须为函数式（useComputedValue 支持 () => T），每次渲染生成纯对象，
    // rowSelection.selectedRowKeys 读取 ref.value，选中态/工具条计数随之响应更新
    const selectedRowKeys = ref<string[]>([]);
    // 移动端视口（标题列固定左侧 + 收窄用；matchMedia 监听横竖屏/拉窗切换）
    const mobileMq = window.matchMedia("(max-width: 768px)");
    const isMobileViewport = ref(mobileMq.matches);
    mobileMq.addEventListener("change", (e) => {
      isMobileViewport.value = e.matches;
    });
    const makeRowSelection = () => ({
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys: (string | number)[]) => {
        selectedRowKeys.value = keys.map(String);
      },
    });
    const clearSelection = () => {
      selectedRowKeys.value = [];
    };
    const handleCheckSelected = () => {
      const ids = selectedRowKeys.value;
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多检测 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      startLinkCheck({ ids, limit: ids.length });
    };

    // ========== 批量软删（0925 P1-4：批量清理空壳/引流资源；软删可恢复） ==========
    const handleBatchDelete = (ids: string[]) => {
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多操作 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "批量删除",
        width: SHARE_MODAL_WIDTH.CONFIRM,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源执行<b>删除</b>（软删）。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              软删记录可在「已删除」筛选下单条恢复；已在删除中的记录自动跳过，实际生效条数以结果提示为准。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              danger
              type="primary"
              onClick={async () => {
                modal?.close?.();
                try {
                  const res = await adminBatchDeleteShare(ids);
                  if (res?.isSuccess()) {
                    message.success(
                      `批量删除完成：删除 ${res.getData()?.deleted ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
                    );
                  }
                  refresh();
                  clearSelection();
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确定删除
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    // ========== 批量硬删除（2026-09-30：回收站彻底清除，物理删除不可恢复） ==========
    // 仅已软删行生效（后端同口径兜底跳过活行）；与批量软删分开两个按钮，避免误触不可逆操作
    const handleBatchHardDelete = (ids: string[]) => {
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多操作 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "批量硬删除",
        width: SHARE_MODAL_WIDTH.CONFIRM,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源执行<b>硬删除（物理删除）</b>
            ，此操作不可恢复。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              仅「已删除」记录会被彻底清除，未删除记录自动跳过；彻底删除后无法再还原，请谨慎操作。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              danger
              type="primary"
              onClick={async () => {
                modal?.close?.();
                try {
                  const res = await adminBatchHardDeleteShare(ids);
                  if (res?.isSuccess()) {
                    message.success(
                      `彻底删除完成：删除 ${res.getData()?.deleted ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
                    );
                  }
                  refresh();
                  clearSelection();
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确认硬删除
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    // ========== 批量恢复软删行（回收站找回，与批量删除成对；此前只能逐条点「还原」） ==========
    // 仅已软删行生效（后端同口径跳过活行）；恢复后与单条还原同语义复位上架
    const handleBatchRestore = (ids: string[]) => {
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多操作 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "批量恢复",
        width: SHARE_MODAL_WIDTH.CONFIRM,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源执行<b>恢复</b>
            （清除删除标记并复位上架）。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              仅「已删除」记录会被恢复，未删除记录自动跳过；实际生效条数以结果提示为准。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={async () => {
                modal?.close?.();
                try {
                  const res = await adminBatchRestoreShare(ids);
                  if (res?.isSuccess()) {
                    message.success(
                      `批量恢复完成：恢复 ${res.getData()?.restored ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
                    );
                  }
                  refresh();
                  clearSelection();
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确定恢复
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    // ========== 批量上架/下架（多选操作；删除不提供批量） ==========
    const handleBatchSetStatus = (ids: string[], status: number) => {
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多操作 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      const isOffline = status === SHARE_STATUS.OFFLINE;
      const actionLabel = isOffline ? "下架" : "上架";
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: `批量${actionLabel}`,
        width: SHARE_MODAL_WIDTH.CONFIRM,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源执行{actionLabel}操作。
            <br />
            <span class="admin-share-enrich-confirm__warn">
              已删除（软删）记录不会被操作；实际生效条数以结果提示为准。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={async () => {
                modal?.close?.();
                try {
                  const res = await adminBatchShareStatus({ ids, status });
                  if (res?.isSuccess()) {
                    message.success(
                      `已${actionLabel} ${res.getData()?.affected ?? 0} 条`,
                    );
                  }
                  refresh();
                  clearSelection();
                } catch {
                  // 失败提示由 reqToast 统一处理
                }
              }}
            >
              确定{actionLabel}
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    // ========== TMDB 批量匹配（异步任务 + WS 进度；确认后执行会覆盖现有元数据） ==========
    let tmdbEnrichIds: string[] = [];
    const tmdbEnrichJob = useShareAsyncJob<
      TmdbEnrichProgress["summary"],
      Omit<TmdbEnrichSummary, "total">
    >({
      msgKey: "admin-share-tmdb-enrich",
      emptyMessage: "没有可匹配的记录",
      runningLabel: "TMDB 匹配中",
      topicPrefix: WS_TOPIC_PREFIX.tmdbEnrich,
      estimateMsPerItem: 20_000,
      bufferMs: 60_000,
      start: () => adminTmdbEnrichByIds(tmdbEnrichIds),
      formatProgress: (summary, current, total, step) =>
        `TMDB 匹配中 ${current}/${total}${step?.stepLabel ? `：${step.stepLabel}` : ""}（成功 ${summary.enriched} / 未匹配 ${summary.notFound} / 失败 ${summary.failed}）…`,
      formatDone: (summary, total) =>
        `TMDB 匹配完成：成功 ${summary.enriched} / 未匹配 ${summary.notFound} / 失败 ${summary.failed}，共 ${total} 条`,
      onFinished: () => refresh(),
    });

    const handleBatchTmdbEnrich = (ids: string[]) => {
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "批量匹配 TMDB",
        width: SHARE_MODAL_WIDTH.CONFIRM,
        content: () => (
          <div class="admin-share-enrich-confirm">
            将对选中的 <b>{ids.length}</b> 条资源重新执行：
            <br />
            1. 探测网盘分享的真实标题/文件树
            <br />
            2. 用真实标题匹配 TMDB 官方条目并覆盖现有元数据
            <br />
            <span class="admin-share-enrich-confirm__warn">
              注意：已正确匹配的记录也会被重新匹配覆盖。
            </span>
          </div>
        ),
        actions: () => (
          <>
            <Button
              type="primary"
              onClick={() => {
                modal?.close?.();
                tmdbEnrichIds = ids;
                tmdbEnrichJob.run();
              }}
            >
              开始匹配
            </Button>
            <Button onClick={() => modal?.close?.()}>取消</Button>
          </>
        ),
      });
    };

    const handleEnrichSelected = () => {
      const ids = selectedRowKeys.value;
      if (!ids.length) return;
      if (ids.length > 500) {
        message.warning(
          `单次最多匹配 500 条，当前已选 ${ids.length} 条，请减少选中数量`,
        );
        return;
      }
      handleBatchTmdbEnrich(ids);
    };

    // Excel 资源清单导入（.docs/09-28/Excel导入资源功能需求.md）：
    // 弹窗只做文件选择+预览，确认后由本页持有的 job 执行（弹窗卸载不影响 WS 进度）
    let excelImportFile: File | null = null;
    const excelImportJob = useShareAsyncJob<
      ExcelImportProgress,
      ExcelImportFinished
    >({
      msgKey: "admin-share-excel-import",
      emptyMessage: "没有可导入的新记录（全部重复或为空）",
      runningLabel: "Excel 导入中",
      topicPrefix: "share:excel-import",
      // 远程库 bulkCreate 每 200 条约 1s，单条 50ms 已留足余量
      estimateMsPerItem: 50,
      bufferMs: 30_000,
      start: () => adminImportExcel(excelImportFile as File),
      formatProgress: (summary, current, total) =>
        `Excel 导入中 ${current}/${total}（新增 ${summary.inserted} / 重复 ${summary.duplicated} / 失败 ${summary.errors}）…`,
      formatDone: (summary, total) =>
        `Excel 导入完成：新增 ${summary.inserted} / 重复 ${summary.duplicated} / 失败 ${summary.errors}，共 ${total} 条`,
      onFinished: () => refresh(),
    });

    const handleExcelImport = () => {
      let modal: { close?: () => void } | null = null;
      modal = useModal({
        title: "Excel 导入资源",
        width: 560,
        rootClassName: "admin-share-excel-import-modal",
        content: () => (
          <ExcelImportModal
            onConfirm={(file: File) => {
              modal?.close?.();
              excelImportFile = file;
              excelImportJob.run();
            }}
          />
        ),
        actions: () => (
          <>
            <Button onClick={() => modal?.close?.()}>关闭</Button>
          </>
        ),
      });
    };

    // toolbar 用函数式插槽（渲染时才求值，选中计数随 ref 响应更新）；
    // rowSelection 传普通对象，selectedRowKeys 引用外部 ref（antd-vue 内部兼容 Ref 读取）
    const renderToolbar = () => (
      <div class="admin-share-batch-bar">
        <Button onClick={handleExcelImport}>Excel 导入</Button>
        <Button onClick={handleBatchLinkCheck}>批量检测链接</Button>
        {selectedRowKeys.value.length > 0 && (
          <span class="admin-share-batch-bar__selection">
            <span class="admin-share-batch-bar__count">
              已选 {selectedRowKeys.value.length} 条
            </span>
            <Button
              type="primary"
              disabled={linkCheckJob.active.value}
              onClick={handleCheckSelected}
            >
              检测链接
            </Button>
            <Button
              disabled={tmdbEnrichJob.active.value}
              onClick={() =>
                handleBatchSetStatus(
                  selectedRowKeys.value,
                  SHARE_STATUS.OFFLINE,
                )
              }
            >
              下架
            </Button>
            <Button
              type="primary"
              ghost
              onClick={() =>
                handleBatchSetStatus(selectedRowKeys.value, SHARE_STATUS.ONLINE)
              }
            >
              上架
            </Button>
            <Button
              type="primary"
              ghost
              disabled={tmdbEnrichJob.active.value}
              onClick={handleEnrichSelected}
            >
              匹配 TMDB
            </Button>
            <Button
              disabled={fileTreeJob.active.value}
              onClick={handleTreeSelected}
            >
              更新文件树
            </Button>
            <Button onClick={() => handleBatchRestore(selectedRowKeys.value)}>
              恢复
            </Button>
            <Button
              danger
              onClick={() => handleBatchDelete(selectedRowKeys.value)}
            >
              批量删除
            </Button>
            <Button
              danger
              type="primary"
              onClick={() => handleBatchHardDelete(selectedRowKeys.value)}
            >
              硬删除
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}
      </div>
    );

    // 平台筛选动态化（0925 用户需求：平台列表从接口获取）——静态 PLATFORM_TAG_OPTIONS
    // 在平台枚举扩容后会漏新平台（天翼/移动/磁力曾漏）。管理端走全量口径接口，
    // 拉取失败回落静态常量（筛选兜底可用性优先）。选项供表头列筛选消费（不带数量后缀；
    // 2026-10-02 顶部筛选条与表头重复的维度已按「表头筛选优先」移除）
    // select 组件按 Array.isArray 消费 options（Ref 会被丢弃），沿用 resourceTagOptions
    // 的 reactive 数组 + push 先例：初始静态兜底，拉取成功后 push 动态选项
    const platformColumnFilterOptions = reactive<any[]>([
      ...PLATFORM_TAG_OPTIONS,
    ]);
    onMounted(async () => {
      try {
        const res = await adminListSharePlatforms();
        if (res?.isSuccess()) {
          const list = res.getData() ?? [];
          if (list.length) {
            platformColumnFilterOptions.length = 0;
            for (const p of list) {
              platformColumnFilterOptions.push({
                value: p.platform,
                label: PLATFORM_TAG_LABEL[p.platform]?.label ?? p.platform,
              });
            }
          }
        }
      } catch {
        // 保持回落静态选项
      }
    });

    // 提取码列头过滤选项（派生态，与后端 codeStatus 白名单/前端 deriveCodeStatus 三方同构）
    const CODE_STATUS_FILTER_OPTIONS = [
      { value: "has_code", label: "有提取码" },
      { value: "free", label: "免码" },
      { value: "missing", label: "缺码" },
      { value: "invalid", label: "失效" },
      { value: "unchecked", label: "待检测" },
    ];
    const toColumnFilters = (
      options: { value: string | number; label: string }[],
    ) => options.map((o) => ({ text: o.label, value: o.value }));

    // toolbar 用渲染函数插槽（每次渲染求值 → 选中计数/按钮禁用态随 ref 响应更新）；
    // useSearchTable 只把第二参 slots 透传给 SearchTable，_Table 函数组件不吃 v-slots
    const { Table, refresh } = useSearchTable(
      {
        key: "admin-share-list",
        title: "分享管理",
        className: "admin-share-list",
        requestURL: "/api/admin/share/list",
        // 默认按发布时间降序（与后端默认排序一致，同时点亮发布时间列表头排序箭头）
        defaultDescs: "createdAt",
        // 分页回归常规档位（2026-10-13 性能优化：1000/页渲染上万 DOM 卡顿，管理端查全量数据改用导出/筛选）
        pageSizeOptions: [20, 50, 100],
        filter: {
          list: [
            // 仅保留标题输入：平台/类型/状态/链接状态/来源类型/AI 识别与表头列筛选重复，
            // 2026-10-02 用户拍板「表头筛选优先」，这些维度统一走表头漏斗（列头筛选写透
            // filter state 单一数据源，重置/图标受控投影不受筛选条配置影响）
            {
              key: "keyword",
              label: "标题",
              type: "input",
              fixed: true,
              flex: 4,
              minWidth: 220,
            },
            {
              key: "country",
              label: "国家/地区",
              type: "select",
              autoSearchOnChange: true,
              fixed: true,
              flex: 2,
              minWidth: 150,
              config: { options: ORIGIN_COUNTRY_OPTIONS, placeholder: "全部国家/地区" },
            },
          ],
        },
        onInterceptRequest: (params) => ({
          current: params.current,
          size: params.size,
          // 表头排序（SearchTable sorterRef 产出，snake_case 由后端白名单归一）
          ascs: params.ascs,
          descs: params.descs,
          keyword: params.keyword,
          platform: params.platform || undefined,
          // 字符串直传（axios 默认把数组序列化成 tagIds[]=x，后端 q.tagIds 取不到）
          tagIds: params.tagIds
            ? Array.isArray(params.tagIds)
              ? params.tagIds.join(",")
              : String(params.tagIds)
            : undefined,
          // 0929：「已删除」哨兵值 2 不透传给 status（库里恒无 status=2 行），由下方翻译成 deleted='true'（deletedAt 维度）
          status:
            params.status !== undefined &&
            params.status !== null &&
            params.status !== "" &&
            Number(params.status) !== SHARE_STATUS.DELETED
              ? Number(params.status)
              : undefined,
          deleted:
            Number(params.status) === SHARE_STATUS.DELETED ? "true" : undefined,
          linkStatus:
            params.linkStatus !== undefined &&
            params.linkStatus !== null &&
            params.linkStatus !== ""
              ? Number(params.linkStatus)
              : undefined,
          sourceType: params.sourceType || undefined,
          // 0922 T6.3：AI 识别状态（'' 表示不限；'__none__' 由后端译为 NULL）
          aiReviewStatus: params.aiReviewStatus || undefined,
          // 2026-10-10：刮削匹配状态（'' 表示不限）
          metaMatchStatus: params.metaMatchStatus || undefined,
          // 2026-10-15：出品国家/地区筛选（ISO 码，后端正则白名单）
          country: params.country || undefined,
          // 列头「提取码」派生态过滤（列头筛选写透进筛选条 state，经此处映射）
          codeStatus: params.codeStatus || undefined,
          // 列头「文件树」筛选（'true'/'false' 字符串直传，后端翻 boolean 走生成列 where）
          hasTree: params.hasTree || undefined,
        }),
        table: () => ({
          // fixed 布局：列严格按 width 渲染，长标题 ellipsis 截断——tableLayout auto 下
          // 浏览器按内容重排，切换筛选后最长标题会把标题列撑到半屏宽
          tableLayout: "fixed",
          rowSelection: makeRowSelection(),
          columns: [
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
                        onClick={() => copy(record.extractCode!)}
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
              customRender: ({ text }: any) => new Date(text).toLocaleString(),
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
          ],
        }),
      } as any,
      { toolbar: renderToolbar },
    );

    return () => <Table />;
  },
});
