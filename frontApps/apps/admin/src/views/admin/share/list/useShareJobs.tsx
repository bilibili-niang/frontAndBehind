/**
 * Admin Share List - 异步任务组合函数
 *
 * 自 index.tsx 拆出（纯移动）：链接检测 / 文件树刷新 / TMDB 匹配 / Excel 导入
 * 四个 useShareAsyncJob 实例与 start 包装；tmdb/excel 的入口 handler 因直写
 * job 内部 ids/file 闭包变量，一并随迁。
 */
import { Button } from "@pkg/ui";
import { useModal } from "@pkg/core";
import { useShareAsyncJob } from "@/composables/useShareAsyncJob";
import { useConfirmAction } from "@/composables/useConfirmAction";
import ExcelImportModal from "./components/ExcelImportModal";
import {
  adminLinkCheck,
  adminRefreshFileTree,
  adminTmdbEnrichByIds,
  adminImportExcel,
  type LinkCheckParams,
  type LinkCheckProgress,
  type LinkCheckSummary,
  type TmdbEnrichProgress,
  type TmdbEnrichSummary,
  type ExcelImportProgress,
  type ExcelImportFinished,
} from "@/api/share";
import { WS_TOPIC_PREFIX } from "@/constants/share";

interface ShareJobsDeps {
  /** 列表刷新（useSearchTable 产出；本组合函数装配先于其声明，调用方透传晚绑定包装） */
  refresh: () => void;
}

export const useShareJobs = (deps: ShareJobsDeps) => {
  const { refresh } = deps;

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

  // start 包装：写入本次 ids 后立即执行（原 handleTreeSelected 内联赋值同语义）
  const startTreeRefresh = (ids: string[]) => {
    treeRefreshIds = ids;
    return fileTreeJob.run();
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
    useConfirmAction({
      title: "批量匹配 TMDB",
      contentClassName: "admin-share-enrich-confirm",
      confirmText: "开始匹配",
      content: () => (
        <>
          将对选中的 <b>{ids.length}</b> 条资源重新执行：
          <br />
          1. 探测网盘分享的真实标题/文件树
          <br />
          2. 用真实标题匹配 TMDB 官方条目并覆盖现有元数据
          <br />
          <span class="admin-share-enrich-confirm__warn">
            注意：已正确匹配的记录也会被重新匹配覆盖。
          </span>
        </>
      ),
      onConfirm: () => {
        tmdbEnrichIds = ids;
        tmdbEnrichJob.run();
      },
    });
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

  return {
    linkCheckJob,
    fileTreeJob,
    tmdbEnrichJob,
    excelImportJob,
    startLinkCheck,
    handleLinkCheck,
    handleBatchLinkCheck,
    startTreeRefresh,
    handleBatchTmdbEnrich,
    handleExcelImport,
  };
};
