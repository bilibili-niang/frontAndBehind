/**
 * Workflow 编排 API 客户端（2026-10-19 LLM 编排工作流平台）
 * 后端契约：.docs/10-19/LLM编排工作流低代码平台需求.md §6
 */
import request from "@/api/request";
import { reqResolve } from "@pkg/utils";
import type { ReqResolveResult } from "@pkg/utils";
import type { PaginationData } from "@/api/request";

// ============ 类型定义 ============

export interface WorkflowNodeConfig {
  id: string;
  type: string;
  name?: string;
  position: { x: number; y: number };
  config: Record<string, any>;
}

export interface WorkflowEdgeConfig {
  id: string;
  source: string;
  target: string;
  /** 条件节点双出口：'true' | 'false' */
  sourceHandle?: string | null;
}

export interface WorkflowDefinitionRow {
  id: number;
  name: string;
  description: string;
  nodes: WorkflowNodeConfig[];
  edges: WorkflowEdgeConfig[];
  enabled: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface WorkflowRunRow {
  id: number;
  definitionId: number;
  definitionName: string;
  input: Record<string, any> | null;
  status: "running" | "success" | "failed" | "cancelled";
  error: string | null;
  totalDurationMs: number | null;
  triggeredBy: string;
  createdAt: string;
  endedAt: string | null;
}

export interface WorkflowRunStepRow {
  id: number;
  runId: number;
  nodeId: string;
  nodeType: string;
  nodeName: string;
  status: "running" | "success" | "error" | "skipped";
  input: Record<string, any> | null;
  output: Record<string, any> | null;
  error: string | null;
  usage: Record<string, any> | null;
  durationMs: number | null;
  startedAt: string;
  endedAt: string | null;
}

export interface WorkflowRunDetail extends WorkflowRunRow {
  definitionSnapshot: { nodes: WorkflowNodeConfig[]; edges: WorkflowEdgeConfig[] };
  steps: WorkflowRunStepRow[];
}

export interface ConfigField {
  key: string;
  label: string;
  type: "text" | "textarea" | "select" | "number" | "boolean" | "code";
  required?: boolean;
  defaultValue?: string | number | boolean;
  placeholder?: string;
  help?: string;
  options?: Array<{ label: string; value: string }>;
  showIf?: { key: string; value: string | number | boolean };
}

export interface NodeTypeDescriptor {
  type: string;
  name: string;
  icon: string;
  group: "flow" | "data" | "business";
  outputHint: string;
  configSchema: ConfigField[];
}

export interface EmailTemplateRow {
  id: number;
  name: string;
  subjectTpl: string;
  bodyTpl: string;
  variables: Array<{ name: string; description?: string }>;
  source: "ai" | "manual";
  sourceRunId: number | null;
  createdAt: string;
  updatedAt: string;
}

// ============ 接口 ============

export const getWorkflowNodeTypes = (): ReqResolveResult<NodeTypeDescriptor[]> =>
  reqResolve(request.get("/api/workflow/node-types"))

export const listWorkflowDefinitions = (params: {
  current: number;
  size: number;
  keyword?: string;
}): ReqResolveResult<PaginationData<WorkflowDefinitionRow>> =>
  reqResolve(request.get("/api/workflow/list", { params }))

export const createWorkflow = (payload: {
  name: string;
  description?: string;
  nodes: WorkflowNodeConfig[];
  edges: WorkflowEdgeConfig[];
}): ReqResolveResult<WorkflowDefinitionRow> => reqResolve(request.post("/api/workflow/create", payload));

export const updateWorkflow = (payload: {
  id: number;
  name: string;
  description?: string;
  nodes: WorkflowNodeConfig[];
  edges: WorkflowEdgeConfig[];
}): ReqResolveResult<WorkflowDefinitionRow> => reqResolve(request.post("/api/workflow/update", payload));

export const deleteWorkflow = (id: number): ReqResolveResult<null> =>
  reqResolve(request.post("/api/workflow/delete", { id }))

export const getWorkflowDetail = (id: number): ReqResolveResult<WorkflowDefinitionRow> =>
  reqResolve(request.get("/api/workflow/detail", { params: { id } }))

export const runWorkflow = (
  definitionId: number,
  input: Record<string, any>
): ReqResolveResult<{ runId: number }> => reqResolve(request.post("/api/workflow/run", { definitionId, input }));

export const listWorkflowRuns = (params: {
  current: number;
  size: number;
  definitionId?: number;
  status?: string;
}): ReqResolveResult<PaginationData<WorkflowRunRow>> =>
  reqResolve(request.get("/api/workflow/run/list", { params }))

export const getWorkflowRunDetail = (runId: number): ReqResolveResult<WorkflowRunDetail> =>
  reqResolve(request.get("/api/workflow/run/detail", { params: { runId } }))

export const cancelWorkflowRun = (id: number): ReqResolveResult<{ cancelled: boolean }> =>
  reqResolve(request.post("/api/workflow/run/cancel", { id }))

// ============ 邮件模板（S8） ============

export const listEmailTemplates = (params: {
  current: number;
  size: number;
}): ReqResolveResult<PaginationData<EmailTemplateRow>> =>
  reqResolve(request.get("/api/workflow/template/list", { params }))

export const createEmailTemplate = (payload: {
  name: string;
  subjectTpl: string;
  bodyTpl: string;
  variables: Array<{ name: string; description?: string }>;
  source?: "ai" | "manual";
}): ReqResolveResult<EmailTemplateRow> => reqResolve(request.post("/api/workflow/template/create", payload));

export const updateEmailTemplate = (payload: {
  id: number;
  name: string;
  subjectTpl: string;
  bodyTpl: string;
  variables: Array<{ name: string; description?: string }>;
}): ReqResolveResult<EmailTemplateRow> => reqResolve(request.post("/api/workflow/template/update", payload));

export const deleteEmailTemplate = (id: number): ReqResolveResult<null> =>
  reqResolve(request.post("/api/workflow/template/delete", { id }))
