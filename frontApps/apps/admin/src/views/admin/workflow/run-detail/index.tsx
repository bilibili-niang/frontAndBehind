/**
 * 运行详情页（/workflow/run/:runId，2026-10-19 S5）
 * 历史 run 全量回看：定义快照名 + 状态/耗时/错误 + 步骤时间线（落库 steps）。
 * running 状态的 run 打开时订阅 WS 续播（复用 useWorkflowRun）。
 */
import { defineComponent, computed, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Spin, Tag, Button, Empty } from "@pkg/ui";
import { useWorkflowRun } from "../composables/useWorkflowRun";
import RunStepTimeline from "../components/RunStepTimeline";
import { RUN_STATUS_META } from "@/constants/workflow";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "运行详情",
  order: 8,
  requiresAuth: true,
  role: "admin",
  hideInMenu: true
};

const fmtMs = (ms: number | null | undefined) =>
  ms === null || ms === undefined ? "-" : ms < 1000 ? `${ms}ms` : `${(ms / 1000).toFixed(1)}s`;

export default defineComponent({
  name: "WorkflowRunDetail",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const runId = computed(() => Number(route.query.runId || 0));

    const { run, loading, liveDelta, cancelRunning, dispose } = useWorkflowRun(runId);
    onBeforeUnmount(dispose);

    const goBack = () => {
      const definitionId = run.value?.definitionId;
      void router.push(definitionId ? { path: "/admin/workflow/runs", query: { definitionId: String(definitionId) } } : { path: "/admin/workflow/runs" });
    };

    return () => (
      <div class="workflow-run-detail">
        {loading.value && !run.value ? (
          <div class="workflow-run-detail__loading">
            <Spin />
          </div>
        ) : !run.value ? (
          <Empty description="运行不存在" />
        ) : (
          <>
            <header class="workflow-run-detail__header">
              <Button type="text" onClick={goBack}>← 返回</Button>
              <h2 class="workflow-run-detail__title">
                {run.value.definitionName} · 运行 #{run.value.id}
              </h2>
              {(() => {
                const meta = RUN_STATUS_META[run.value!.status] || { label: run.value!.status, color: "default" };
                return <Tag color={meta.color}>{meta.label}</Tag>;
              })()}
              <span class="workflow-run-detail__meta">耗时 {fmtMs(run.value.totalDurationMs)}</span>
              {run.value.status === "running" && (
                <Button size="small" danger onClick={cancelRunning}>取消运行</Button>
              )}
            </header>
            {run.value.error && (
              <div class="workflow-run-detail__error">{run.value.error}</div>
            )}
            <RunStepTimeline steps={run.value.steps} liveDelta={liveDelta.value} />
          </>
        )}
      </div>
    );
  }
});
