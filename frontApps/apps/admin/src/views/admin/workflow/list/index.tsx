/**
 * 工作流列表页（/workflow，2026-10-19）
 * useSearchTable 列表 + 操作列（编辑/运行/历史/删除）；运行弹窗按 start 节点 inputDefs 动态出参表单。
 */
import { defineComponent, ref } from "vue";
import { useRouter } from "vue-router";
import { Button, Tag, message, Modal } from "@pkg/ui";
import { useSearchTable, useTableAction, useModal } from "@pkg/core";
import {
  listWorkflowDefinitions,
  deleteWorkflow,
  runWorkflow,
  getWorkflowDetail,
  type WorkflowDefinitionRow
} from "@/api/workflow";
import { RUN_STATUS_META } from "@/constants/workflow";
import type { RouteMeta } from "@/router/routeMeta";
import RunPanel from "../components/RunPanel";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "工作流编排",
  order: 6,
  icon: "Workflow",
  requiresAuth: true,
  role: "admin"
};

export default defineComponent({
  name: "WorkflowList",
  setup() {
    const router = useRouter();
    let tableRefresh: (() => void) | null = null;

    const goEdit = (row: { id?: number }) => {
      void router.push(row.id ? { path: "/admin/workflow/edit", query: { id: String(row.id) } } : { path: "/admin/workflow/edit" });
    };

    const goRuns = (row: WorkflowDefinitionRow) => {
      void router.push({ path: "/admin/workflow/runs", query: { definitionId: String(row.id) } });
    };

    const handleDelete = (row: WorkflowDefinitionRow) => {
      Modal.confirm({
        title: `删除工作流「${row.name}」？`,
        content: "运行历史会保留（快照可读），定义本身不可恢复。",
        onOk: async () => {
          const res = await deleteWorkflow(row.id);
          if (res?.success) {
            message.success("已删除");
            tableRefresh?.();
          }
        }
      });
    };

    // 运行弹窗：按 start 节点 inputDefs 动态生成入参表单
    let runModal: { close?: () => void } | null = null;
    const handleRun = async (row: WorkflowDefinitionRow) => {
      const res = await getWorkflowDetail(row.id);
      if (!res?.isSuccess()) {
        message.error("获取工作流详情失败");
        return;
      }
      const definition = res.getData();
      const startNode = definition.nodes.find(n => n.type === "start");
      const inputDefs = String(startNode?.config?.inputDefs || "")
        .split("\n")
        .map((s: string) => s.trim())
        .filter(Boolean);
      runModal = useModal({
        title: `运行「${row.name}」`,
        width: 480,
        rootClassName: "workflow-run-modal",
        content: () => (
          <RunPanel
            inputDefs={inputDefs}
            onClose={() => runModal?.close?.()}
            onStarted={async (runId: number) => {
              runModal?.close?.();
              message.success(`已开始运行 #${runId}`);
              void router.push({ path: "/admin/workflow/run-detail", query: { runId: String(runId) } });
            }}
            definitionId={row.id}
          />
        )
      });
    };

    const { Table, refresh } = useSearchTable({
      key: "workflow-definition-list",
      title: "工作流编排",
      className: "workflow-list",
      requestURL: "/api/workflow/list",
      toolbar: (
        <Button type="primary" onClick={() => goEdit({})}>
          新建工作流
        </Button>
      ),
      filter: {
        list: [{ key: "keyword", label: "名称", type: "input", fixed: false, flex: 3 }]
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword || undefined
      }),
      table: () => ({
        columns: [
          { dataIndex: "name", title: "名称", minWidth: 180 },
          { dataIndex: "description", title: "描述", minWidth: 200, ellipsis: true },
          {
            dataIndex: "nodes",
            title: "节点数",
            width: 90,
            customRender: ({ record }: any) => record.nodes?.length ?? 0
          },
          {
            dataIndex: "enabled",
            title: "状态",
            width: 90,
            customRender: ({ text }: any) => (
              <Tag color={text ? "success" : "default"}>{text ? "启用" : "停用"}</Tag>
            )
          },
          { dataIndex: "updatedAt", title: "更新时间", width: 170 },
          {
            dataIndex: "actions",
            title: "操作",
            width: 240,
            fixed: "right" as const,
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: "编辑", type: "default", onClick: () => goEdit(record) },
                  { title: "运行", type: "default", onClick: () => handleRun(record) },
                  { title: "历史", type: "default", onClick: () => goRuns(record) },
                  { title: "删除", type: "danger", onClick: () => handleDelete(record) }
                ]
              })
          }
        ]
      })
    });
    tableRefresh = refresh;

    return () => <Table />;
  }
});
