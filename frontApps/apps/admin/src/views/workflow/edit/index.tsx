/**
 * 画布编辑器（/workflow/edit/:id，2026-10-19 S6/S7）
 * 左物料栏（拖入）+ 中 VueFlow 画布 + 右配置抽屉；顶部：保存/运行/入参。
 * 运行后画布留在编辑器，右侧滑出实时控制台（useWorkflowRun WS 续播 + 节点状态灯跳变）。
 */
import { defineComponent, ref, computed, watch, onMounted, onBeforeUnmount } from "vue";
import { useRoute, useRouter } from "vue-router";
import { VueFlow, useVueFlow, type Node, type Edge, type Connection } from "@vue-flow/core";
import "@vue-flow/core/dist/style.css";
import "@vue-flow/core/dist/theme-default.css";
import { Button, Input, message, CollapseCard, Icon } from "@pkg/ui";
import {
  getWorkflowNodeTypes,
  getWorkflowDetail,
  createWorkflow,
  updateWorkflow,
  type NodeTypeDescriptor,
  type WorkflowNodeConfig,
  type WorkflowEdgeConfig
} from "@/api/workflow";
import FlowNode from "./components/FlowNode";
import NodeConfigDrawer from "./components/NodeConfigDrawer";
import RunPanel from "../components/RunPanel";
import RunStepTimeline from "../components/RunStepTimeline";
import { useWorkflowRun } from "../composables/useWorkflowRun";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "画布编辑",
  requiresAuth: true,
  role: "admin",
  hideInMenu: true,
  purePage: true
};

/** 画布节点 data 最小契约（与 WorkflowNodeConfig 的业务字段对齐），约束 kind 取值路径免拼错 */
interface FlowNodeData {
  /** 节点类型标识（对齐 NodeTypeDescriptor.type / WorkflowNodeConfig.type） */
  kind: string;
  name: string;
  config: Record<string, any>;
}

export default defineComponent({
  name: "WorkflowEditor",
  setup() {
    const route = useRoute();
    const router = useRouter();
    const definitionId = computed(() => (route.query.id ? Number(route.query.id) : null));

    const name = ref("");
    const description = ref("");
    const flowNodes = ref<Node<FlowNodeData>[]>([]);
    const flowEdges = ref<Edge[]>([]);
    const descriptors = ref<NodeTypeDescriptor[]>([]);
    const descriptorMeta = ref<Record<string, NodeTypeDescriptor>>({});
    const loading = ref(false);
    const saving = ref(false);

    const { screenToFlowCoordinate, onConnect, onNodeDragStop, fitView } = useVueFlow();

    // ---- 加载 ----
    onMounted(async () => {
      try {
        const typesRes = await getWorkflowNodeTypes();
        if (typesRes?.isSuccess()) {
          descriptors.value = typesRes.getData();
          descriptorMeta.value = Object.fromEntries(descriptors.value.map(d => [d.type, d]));
        }
      } catch {
        // reqResolve 失败 reject：节点类型挂了物料栏为空、无法出 payload，必须给用户可见提示
        message.error("节点类型加载失败");
      }
      if (definitionId.value) {
        loading.value = true;
        try {
          const res = await getWorkflowDetail(definitionId.value);
          if (res?.isSuccess()) {
            const d = res.getData();
            name.value = d.name;
            description.value = d.description || "";
            flowNodes.value = (d.nodes || []).map(n => toFlowNode(n));
            flowEdges.value = (d.edges || []).map(e => toFlowEdge(e));
          } else {
            message.error("加载工作流失败");
          }
        } finally {
          loading.value = false;
        }
      }
    });

    const toFlowNode = (n: WorkflowNodeConfig): Node<FlowNodeData> => ({
      id: n.id,
      type: "workflow",
      position: n.position,
      class: "workflow-flow-node--idle",
      data: { kind: n.type, name: n.name || "", config: n.config || {} }
    });

    const toFlowEdge = (e: WorkflowEdgeConfig): Edge => ({
      id: e.id,
      source: e.source,
      target: e.target,
      sourceHandle: e.sourceHandle || undefined,
      animated: false
    });

    /**
     * 画布节点 data 取值：data 仅在 toFlowNode / addNodeAt 两处构造，恒存在；
     * Node.data 在 @vue-flow 类型上为可选项（node.d.ts:98），此处为类型层非空断言，非业务兜底
     */
    const nodeData = (n: Node<FlowNodeData>): FlowNodeData => n.data!;

    const toPayloadNodes = (): WorkflowNodeConfig[] =>
      flowNodes.value.map(n => {
        const data = nodeData(n);
        return {
          id: n.id,
          type: data.kind,
          name: data.name || undefined,
          position: n.position,
          config: data.config
        };
      });

    const toPayloadEdges = (): WorkflowEdgeConfig[] =>
      flowEdges.value.map(e => ({
        id: e.id,
        source: e.source,
        target: e.target,
        sourceHandle: (e.sourceHandle as string) || null
      }));

    // ---- 画布交互 ----
    const draggedType = ref<string | null>(null);

    onConnect((params: Connection) => {
      flowEdges.value.push({
        id: `e-${params.source}-${params.target}-${Date.now()}`,
        source: params.source!,
        target: params.target!,
        sourceHandle: params.sourceHandle || undefined
      });
    });

    const selectedNodeId = ref<string | null>(null);

    // 单击节点即打开配置抽屉（原为双击才开，单击无反馈易困惑）；
    // nodeClick 在拖拽落点不触发，不会误开。点画布空白处收起抽屉。
    const handleNodeClick = ({ node }: any) => {
      selectedNodeId.value = node.id;
    };

    const handlePaneClick = () => {
      selectedNodeId.value = null;
    };

    /** 双击画布空白处新增节点（低代码快捷路径，物料栏点选等效） */
    const addNodeAt = (type: string, position: { x: number; y: number }) => {
      const id = `${type}-${Date.now().toString(36)}`;
      flowNodes.value.push({
        id,
        type: "workflow",
        position,
        class: "workflow-flow-node--idle",
        data: { kind: type, name: "", config: {} }
      });
      return id;
    };

    const onDrop = (event: DragEvent) => {
      const type = event.dataTransfer?.getData("application/workflow-node-type");
      if (!type) return;
      const position = screenToFlowCoordinate({ x: event.clientX, y: event.clientY });
      addNodeAt(type, position);
    };

    /** 物料栏点选直接落到画布中央偏移（拖拽的键盘可达替代） */
    let paletteOffset = 0;
    const addFromPalette = (type: string) => {
      paletteOffset = (paletteOffset + 60) % 240;
      addNodeAt(type, { x: 160 + paletteOffset, y: 120 + paletteOffset });
    };

    const deleteSelected = () => {
      if (!selectedNodeId.value) return;
      flowNodes.value = flowNodes.value.filter(n => n.id !== selectedNodeId.value);
      flowEdges.value = flowEdges.value.filter(e => e.source !== selectedNodeId.value && e.target !== selectedNodeId.value);
      selectedNodeId.value = null;
    };

    onNodeDragStop(() => {
      // 拖停即触发响应式保存（位置已在 flowNodes 内更新）
    });

    /** 配置抽屉的上游节点（按连线邻居近似：sources of selected） */
    const upstreamOfSelected = computed(() => {
      if (!selectedNodeId.value) return [];
      const sourceIds = flowEdges.value.filter(e => e.target === selectedNodeId.value).map(e => e.source);
      return sourceIds
        .map(id => {
          const node = flowNodes.value.find(n => n.id === id);
          const kind = node ? nodeData(node).kind : "";
          return { id, outputHint: descriptorMeta.value[kind]?.outputHint || "" };
        })
        .filter(u => u.outputHint);
    });

    const selectedNode = computed(() => flowNodes.value.find(n => n.id === selectedNodeId.value) || null);

    const inLoopOfSelected = computed(() => {
      if (!selectedNodeId.value) return false;
      // 循环体暂以独立节点序列表达前，任何节点都可能被 forEach 引用 item——恒展示 item/index 提示
      return flowEdges.value.some(e => e.source === selectedNodeId.value && descriptorMeta.value[kindOf(e.target)]?.type === "forEach")
        || flowNodes.value.some(n => n.id === selectedNodeId.value);
    });

    const kindOf = (id: string) => {
      const node = flowNodes.value.find(n => n.id === id);
      return node ? nodeData(node).kind : "";
    };

    // 节点异步灌入时 fitViewOnCreate 早已跑完：首次量到节点尺寸即收拢视口
    // （只 fit 一次，否则后续拖入新节点视口会被反复拉回）
    let hasFittedView = false;
    const fitViewOnce = () => {
      if (hasFittedView) return;
      hasFittedView = true;
      void fitView({ padding: 0.15, maxZoom: 1 });
    };

    const saveConfig = (patched: WorkflowNodeConfig) => {
      const node = flowNodes.value.find(n => n.id === patched.id);
      if (!node) return;
      // 显式构造完整 FlowNodeData（kind 从现值取，保持必填类型）
      node.data = { kind: nodeData(node).kind, name: patched.name || "", config: patched.config };
      message.success("节点配置已保存");
    };

    // ---- 保存 ----
    const handleSave = async () => {
      if (!name.value.trim()) {
        message.warning("请填写工作流名称");
        return;
      }
      if (!flowNodes.value.length) {
        message.warning("画布为空：请先拖入节点");
        return;
      }
      saving.value = true;
      try {
        const payload = {
          name: name.value.trim(),
          description: description.value,
          nodes: toPayloadNodes(),
          edges: toPayloadEdges()
        };
        // 成功/失败提示由 reqToast 统一处理（失败展示后端 msg 并返回 null，不再走 else 分支）
        const res = definitionId.value
          ? await updateWorkflow({ id: definitionId.value, ...payload }).reqToast({ successMsg: "已保存", errorMsg: "保存失败" })
          : await createWorkflow(payload).reqToast({ successMsg: "已保存", errorMsg: "保存失败" });
        if (res && !definitionId.value) {
          void router.replace(`/workflow/edit/${res.getData().id}`);
        }
      } finally {
        saving.value = false;
      }
    };

    // ---- 运行 + 实时 ----
    const showRunPanel = ref(false);
    const activeRunId = ref<number | null>(null);
    const activeRunIdRef = computed(() => activeRunId.value || 0);
    const { run: liveRun, liveDelta } = useWorkflowRun(activeRunIdRef);

    const handleStarted = (runId: number) => {
      showRunPanel.value = false;
      activeRunId.value = runId;
      message.success(`已开始运行 #${runId}`);
    };

    /** WS 步骤状态 → 画布节点状态灯（node.class 驱动 FlowNode 边框色） */
    watch(
      () => liveRun.value?.steps.map(s => `${s.nodeId}:${s.status}`).join("|"),
      () => {
        const steps = liveRun.value?.steps || [];
        const statusByNode = new Map<string, string>();
        for (const s of steps) statusByNode.set(s.nodeId, s.status);
        for (const node of flowNodes.value) {
          const status = statusByNode.get(node.id);
          const base = "workflow";
          node.class = `${base} wf-node--${status || "idle"}`;
        }
      }
    );

    const consoleOpen = computed(() => activeRunId.value !== null && liveRun.value !== null);
    const closeConsole = () => {
      activeRunId.value = null;
    };

    onBeforeUnmount(() => {
      // useWorkflowRun 内部 onScopeDispose 兜底
    });

    return () => (
      <div class="workflow-editor" onDragover={(e: DragEvent) => e.preventDefault()} onDrop={onDrop}>
        <div class="workflow-editor__main">
          <aside class="workflow-editor__palette">
            {(["flow", "data", "business"] as const).map(group => (
              <CollapseCard
                key={group}
                defaultExpanded
                class="workflow-editor__palette-group"
              >
                {{
                  default: () => (
                    <div class="workflow-editor__palette-group-title">
                      <span>{{ flow: "流程控制", data: "数据处理", business: "业务节点" }[group]}</span>
                      <Icon name="down" class="workflow-editor__palette-group-arrow" />
                    </div>
                  ),
                  expand: () => (
                    <div class="workflow-editor__palette-group-items">
                      {descriptors.value.filter(d => d.group === group).map(d => (
                        <button
                          key={d.type}
                          type="button"
                          class="workflow-editor__palette-item"
                          draggable
                          onDragstart={(e: DragEvent) => {
                            e.dataTransfer?.setData("application/workflow-node-type", d.type);
                          }}
                          onClick={() => addFromPalette(d.type)}
                          title={d.outputHint}
                        >
                          {d.name}
                        </button>
                      ))}
                    </div>
                  )
                }}
              </CollapseCard>
            ))}
          </aside>
          <div class="workflow-editor__canvas" >
            <header class="workflow-editor__topbar">
              <Button type="text" onClick={() => void router.push("/workflow/list")}>← 返回</Button>
              <Input v-model:value={name.value} placeholder="工作流名称" size="large" class="workflow-editor__name" />
              <Input v-model:value={description.value} placeholder="描述（可选）" size="large" class="workflow-editor__desc" />
              <div class="workflow-editor__actions">
                <Button size="large" class="workflow-editor__action" onClick={() => { showRunPanel.value = !showRunPanel.value; }}>运行…</Button>
                <Button type="primary" size="large" loading={saving.value} class="workflow-editor__action" onClick={handleSave}>保存</Button>
                <Button danger type="text" onClick={deleteSelected} disabled={!selectedNodeId.value}>删除节点</Button>
              </div>
            </header>
            <VueFlow
              v-model:nodes={flowNodes.value}
              v-model:edges={flowEdges.value}
              fitViewOnCreate
              deleteKeyCode={null}
              onNodesInitialized={fitViewOnce}
              onNodeClick={handleNodeClick}
              onPaneClick={handlePaneClick}
            >
              {{
                // slotProps: any 为 VueFlow 动态插槽的类型边界（无静态泛型可依），保留 any 并就地取值
                "node-workflow": (slotProps: any) => {
                  const kind = slotProps?.data?.kind || slotProps?.node?.data?.kind;
                  const node = slotProps.node || slotProps;
                  return (
                    <FlowNode
                      id={node.id}
                      type={node.type}
                      nodeKind={kind}
                      label={node.data?.name || ""}
                      selected={node.selected}
                      status={(node.class as string || "").includes("wf-node--") ? (node.class as string).split("wf-node--")[1] : "idle"}
                      descriptorMeta={descriptorMeta.value}
                    />
                  );
                }
              }}
            </VueFlow>
            {showRunPanel.value && (
              <div class="workflow-editor__run-panel">
                <RunPanel
                  definitionId={definitionId.value || 0}
                  inputDefs={(() => {
                    const start = flowNodes.value.find(n => nodeData(n).kind === "start");
                    const raw = start ? nodeData(start).config?.inputDefs : "";
                    return String(raw || "").split("\n").map((s: string) => s.trim()).filter(Boolean);
                  })()}
                  onClose={() => { showRunPanel.value = false; }}
                  onStarted={handleStarted}
                />
              </div>
            )}
            {consoleOpen.value && liveRun.value && (
              <div class="workflow-editor__console">
                <header class="workflow-editor__console-head">
                  <span>运行 #{liveRun.value.id} · {liveRun.value.status}</span>
                  <Button type="text" size="small" onClick={closeConsole}>收起</Button>
                </header>
                <RunStepTimeline steps={liveRun.value.steps} liveDelta={liveDelta.value} />
              </div>
            )}
            <NodeConfigDrawer
              open={selectedNodeId.value !== null}
              node={(() => {
                const selected = selectedNode.value;
                return selected
                  ? { id: selected.id, type: nodeData(selected).kind, name: nodeData(selected).name || "", position: selected.position, config: nodeData(selected).config }
                  : null;
              })()}
              descriptors={descriptors.value}
              upstream={upstreamOfSelected.value}
              inLoop={inLoopOfSelected.value}
              onClose={() => { selectedNodeId.value = null; }}
              onSave={saveConfig}
            />
          </div>
        </div>
      </div>
    );
  }
});
