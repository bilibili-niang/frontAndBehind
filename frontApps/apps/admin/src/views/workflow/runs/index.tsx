/**
 * 运行历史页（/workflow/runs，2026-10-19）
 * 可带 ?definitionId= 过滤；行点击进运行详情。
 */
import { defineComponent } from "vue";
import { useRouter, useRoute } from "vue-router";
import { Tag } from "@pkg/ui";
import { useSearchTable, formatDate } from "@pkg/core";
import { RUN_STATUS_META } from "@/constants/workflow";
import { fmtMs } from "../utils";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "工作流运行历史",
  order: 2,
  requiresAuth: true,
  role: "admin",
};

export default defineComponent({
  name: "WorkflowRuns",
  setup() {
    const router = useRouter();
    const route = useRoute();
    const presetDefinitionId = route.query.definitionId
      ? Number(route.query.definitionId)
      : undefined;

    const { Table } = useSearchTable({
      key: "workflow-run-list",
      className: "workflow-runs",
      requestURL: "/api/workflow/run/list",
      filter: {
        list: [
          {
            key: "definitionId",
            label: "工作流 id",
            type: "input",
            fixed: true,
            flex: 4,
          },
          {
            key: "status",
            label: "状态",
            type: "select",
            fixed: true,
            flex: 4,
            config: {
              options: [
                { value: "", label: "全部" },
                { value: "running", label: "运行中" },
                { value: "success", label: "成功" },
                { value: "failed", label: "失败" },
                { value: "cancelled", label: "已取消" },
              ],
            },
          },
        ],
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        definitionId: params.definitionId || presetDefinitionId,
        status: params.status || undefined,
      }),
      table: () => ({
        rowClassName: (record: any) =>
          record.status === "failed" ? "workflow-runs__row-failed" : "",
        columns: [
          { dataIndex: "id", title: "运行 id", width: 90 },
          { dataIndex: "definitionName", title: "工作流", minWidth: 180 },
          {
            dataIndex: "status",
            title: "状态",
            width: 100,
            customRender: ({ text }: any) => {
              const meta = RUN_STATUS_META[text] || {
                label: text,
                color: "default",
              };
              return <Tag color={meta.color}>{meta.label}</Tag>;
            },
          },
          {
            dataIndex: "totalDurationMs",
            title: "耗时",
            width: 100,
            customRender: ({ text }: any) => fmtMs(text),
          },
          {
            dataIndex: "error",
            title: "错误",
            minWidth: 220,
            ellipsis: true,
            customRender: ({ text }: any) => text || "-",
          },
          {
            dataIndex: "createdAt",
            title: "触发时间",
            width: 170,
            customRender: ({ text }: any) => formatDate(text) || "-",
          },
          {
            dataIndex: "actions",
            title: "操作",
            width: 100,
            customRender: ({ record }: any) => (
              <a
                class="workflow-runs__link"
                onClick={() =>
                  void router.push({
                    path: "/workflow/run-detail",
                    query: { runId: String(record.id) },
                  })
                }
              >
                查看详情
              </a>
            ),
          },
        ],
      }),
    });

    return () => (
      <div class="workflow-runs">
        <Table />
      </div>
    );
  },
});
