/**
 * Admin Share List - 多选批量操作组合函数
 *
 * 自 index.tsx 拆出（纯移动）：批量软删 / 硬删 / 恢复 / 上下架四个同构 handler
 * （assertBatchLimit → useConfirmAction → API → message → refresh + clearSelection）。
 */
import type { Ref } from "vue";
import { message } from "@pkg/ui";
import {
  useConfirmAction,
  assertBatchLimit,
} from "@/composables/useConfirmAction";
import {
  adminBatchShareStatus,
  adminBatchDeleteShare,
  adminBatchHardDeleteShare,
  adminBatchRestoreShare,
} from "@/api/share";
import { SHARE_STATUS } from "@/constants/share";

interface BatchActionsDeps {
  /** 列表刷新（useSearchTable 产出；本组合函数装配先于其声明，调用方透传晚绑定包装） */
  refresh: () => void;
  /** 清空多选（useRowSelection 产出，引用透传） */
  clearSelection: () => void;
  /** 多选主键 ref（useRowSelection 产出，引用透传不克隆；四个 handler 以 ids 入参消费，工具条按钮直接读 .value） */
  selectedRowKeys: Ref<string[]>;
}

export const useBatchActions = (deps: BatchActionsDeps) => {
  const { refresh, clearSelection } = deps;

  // ========== 批量软删（0925 P1-4：批量清理空壳/引流资源；软删可恢复） ==========
  const handleBatchDelete = (ids: string[]) => {
    if (!ids.length || !assertBatchLimit(ids, 500, "操作")) return;
    useConfirmAction({
      title: "批量删除",
      contentClassName: "admin-share-enrich-confirm",
      confirmText: "确定删除",
      danger: true,
      content: () => (
        <>
          将对选中的 <b>{ids.length}</b> 条资源执行<b>删除</b>（软删）。
          <br />
          <span class="admin-share-enrich-confirm__warn">
            软删记录可在「已删除」筛选下单条恢复；已在删除中的记录自动跳过，实际生效条数以结果提示为准。
          </span>
        </>
      ),
      onConfirm: async () => {
        const res = await adminBatchDeleteShare(ids);
        if (res?.isSuccess()) {
          message.success(
            `批量删除完成：删除 ${res.getData()?.deleted ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
          );
        }
        refresh();
        clearSelection();
      },
    });
  };

  // ========== 批量硬删除（2026-09-30：回收站彻底清除，物理删除不可恢复） ==========
  // 仅已软删行生效（后端同口径兜底跳过活行）；与批量软删分开两个按钮，避免误触不可逆操作
  const handleBatchHardDelete = (ids: string[]) => {
    if (!ids.length || !assertBatchLimit(ids, 500, "操作")) return;
    useConfirmAction({
      title: "批量硬删除",
      contentClassName: "admin-share-enrich-confirm",
      confirmText: "确认硬删除",
      danger: true,
      content: () => (
        <>
          将对选中的 <b>{ids.length}</b> 条资源执行<b>硬删除（物理删除）</b>
          ，此操作不可恢复。
          <br />
          <span class="admin-share-enrich-confirm__warn">
            仅「已删除」记录会被彻底清除，未删除记录自动跳过；彻底删除后无法再还原，请谨慎操作。
          </span>
        </>
      ),
      onConfirm: async () => {
        const res = await adminBatchHardDeleteShare(ids);
        if (res?.isSuccess()) {
          message.success(
            `彻底删除完成：删除 ${res.getData()?.deleted ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
          );
        }
        refresh();
        clearSelection();
      },
    });
  };

  // ========== 批量恢复软删行（回收站找回，与批量删除成对；此前只能逐条点「还原」） ==========
  // 仅已软删行生效（后端同口径跳过活行）；恢复后与单条还原同语义复位上架
  const handleBatchRestore = (ids: string[]) => {
    if (!ids.length || !assertBatchLimit(ids, 500, "操作")) return;
    useConfirmAction({
      title: "批量恢复",
      contentClassName: "admin-share-enrich-confirm",
      confirmText: "确定恢复",
      content: () => (
        <>
          将对选中的 <b>{ids.length}</b> 条资源执行<b>恢复</b>
          （清除删除标记并复位上架）。
          <br />
          <span class="admin-share-enrich-confirm__warn">
            仅「已删除」记录会被恢复，未删除记录自动跳过；实际生效条数以结果提示为准。
          </span>
        </>
      ),
      onConfirm: async () => {
        const res = await adminBatchRestoreShare(ids);
        if (res?.isSuccess()) {
          message.success(
            `批量恢复完成：恢复 ${res.getData()?.restored ?? 0} 条，跳过 ${res.getData()?.skipped ?? 0} 条`,
          );
        }
        refresh();
        clearSelection();
      },
    });
  };

  // ========== 批量上架/下架（多选操作；删除不提供批量） ==========
  const handleBatchSetStatus = (ids: string[], status: number) => {
    if (!ids.length || !assertBatchLimit(ids, 500, "操作")) return;
    const isOffline = status === SHARE_STATUS.OFFLINE;
    const actionLabel = isOffline ? "下架" : "上架";
    useConfirmAction({
      title: `批量${actionLabel}`,
      contentClassName: "admin-share-enrich-confirm",
      confirmText: `确定${actionLabel}`,
      content: () => (
        <>
          将对选中的 <b>{ids.length}</b> 条资源执行{actionLabel}操作。
          <br />
          <span class="admin-share-enrich-confirm__warn">
            已删除（软删）记录不会被操作；实际生效条数以结果提示为准。
          </span>
        </>
      ),
      onConfirm: async () => {
        const res = await adminBatchShareStatus({ ids, status });
        if (res?.isSuccess()) {
          message.success(
            `已${actionLabel} ${res.getData()?.affected ?? 0} 条`,
          );
        }
        refresh();
        clearSelection();
      },
    });
  };

  return {
    handleBatchDelete,
    handleBatchHardDelete,
    handleBatchRestore,
    handleBatchSetStatus,
  };
};
