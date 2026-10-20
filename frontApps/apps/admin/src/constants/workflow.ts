/**
 * Workflow 常量（2026-10-19 LLM 编排工作流平台）
 * 与后端 config/workflowEnums.ts 人工保持一致（对齐 shareEnums 双端惯例）
 */

export const RUN_STATUS_META: Record<string, { label: string; color: string }> = {
  running: { label: "运行中", color: "processing" },
  success: { label: "成功", color: "success" },
  failed: { label: "失败", color: "error" },
  cancelled: { label: "已取消", color: "default" }
};

export const STEP_STATUS_META: Record<string, { label: string; color: string }> = {
  running: { label: "执行中", color: "processing" },
  success: { label: "成功", color: "success" },
  error: { label: "错误", color: "error" },
  skipped: { label: "跳过", color: "default" }
};

/** WS 事件（workflow:run:<runId>） */
export interface WorkflowWsEvent {
  type: "run_start" | "node_start" | "llm_delta" | "node_end" | "run_end";
  runId?: number;
  nodeId?: string;
  nodeType?: string;
  nodeName?: string;
  delta?: string;
  status?: "success" | "error" | "skipped" | "success" | "failed" | "cancelled";
  output?: Record<string, any>;
  usage?: Record<string, any> | null;
  error?: string;
  durationMs?: number | null;
  totalDurationMs?: number | null;
  ts?: number;
}
