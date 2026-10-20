/**
 * NodeConfigDrawer - 节点配置抽屉（2026-10-19 S6）
 * 表单按 node-types 的 configSchema 动态渲染（后端单源下发，复用 cron configSchema 机制）；
 * 底部展示「可引用上游变量」清单（outputHint 提示，{{引用}} 手输）。
 */
import { defineComponent, ref, watch, computed, type PropType } from "vue";
import { Button, message } from "@pkg/ui";
import type { ConfigField, NodeTypeDescriptor, WorkflowNodeConfig, WorkflowEdgeConfig } from "@/api/workflow";
import "./index.scss";

export default defineComponent({
  name: "NodeConfigDrawer",
  props: {
    open: { type: Boolean, required: true },
    node: { type: Object as PropType<WorkflowNodeConfig | null>, default: null },
    descriptors: { type: Array as PropType<NodeTypeDescriptor[]>, required: true },
    /** 上游节点（拓扑在前的连线邻居）：变量引用提示 */
    upstream: { type: Array as PropType<Array<{ id: string; outputHint: string }>>, default: () => [] },
    inLoop: { type: Boolean, default: false }
  },
  emits: ["close", "save"],
  setup(props, { emit }) {
    const draft = ref<Record<string, any>>({});
    const nodeName = ref("");

    watch(
      () => props.node,
      node => {
        if (!node) return;
        draft.value = { ...(node.config || {}) };
        nodeName.value = node.name || "";
      },
      { immediate: true }
    );

    const descriptor = computed(() => props.descriptors.find(d => d.type === props.node?.type) || null);

    /** showIf 过滤：条件字段显隐 */
    const visibleFields = computed(() =>
      (descriptor.value?.configSchema || []).filter(field => {
        if (!field.showIf) return true;
        return String(draft.value[field.showIf.key]) === String(field.showIf.value);
      })
    );

    const setField = (key: string, value: unknown) => {
      draft.value[key] = value;
    };

    const save = () => {
      if (!props.node) return;
      for (const field of visibleFields.value) {
        if (field.required && (draft.value[field.key] === undefined || draft.value[field.key] === "")) {
          message.warning(`「${field.label}」为必填`);
          return;
        }
      }
      emit("save", { ...props.node, name: nodeName.value, config: { ...draft.value } });
      emit("close");
    };

    return () => {
      if (!props.open || !props.node || !descriptor.value) return null;
      return (
        <aside class="node-config-drawer">
          <header class="node-config-drawer__header">
            <h3 class="node-config-drawer__title">配置 · {descriptor.value.name}</h3>
            <Button type="text" size="small" onClick={() => emit("close")}>✕</Button>
          </header>
          <div class="node-config-drawer__body">
            <label class="node-config-drawer__field">
              <span class="node-config-drawer__label">节点名称</span>
              <input
                class="node-config-drawer__input"
                value={nodeName.value}
                placeholder={descriptor.value.name}
                onInput={(e: Event) => { nodeName.value = (e.target as HTMLInputElement).value; }}
              />
            </label>
            {visibleFields.value.map(field => (
              <NodeField key={field.key} field={field} value={draft.value[field.key]} onChange={(v: unknown) => setField(field.key, v)} />
            ))}
            {(props.upstream.length > 0 || props.inLoop) && (
              <div class="node-config-drawer__vars">
                <div class="node-config-drawer__vars-title">可引用变量</div>
                {props.inLoop && (
                  <div class="node-config-drawer__var"><code>{"{{item}}"}</code> 循环当前项 / <code>{"{{index}}"}</code> 下标</div>
                )}
                {props.upstream.map(u => (
                  <div key={u.id} class="node-config-drawer__var">
                    <code>{`{{${u.id}.…}}`}</code> {u.outputHint}
                  </div>
                ))}
              </div>
            )}
          </div>
          <footer class="node-config-drawer__footer">
            <Button onClick={() => emit("close")}>取消</Button>
            <Button type="primary" onClick={save}>保存</Button>
          </footer>
        </aside>
      );
    };
  }
});

const NodeField = defineComponent({
  name: "NodeConfigField",
  props: {
    field: { type: Object as PropType<ConfigField>, required: true },
    value: { type: null as unknown as PropType<any>, default: undefined }
  },
  emits: ["change"],
  setup(props, { emit }) {
    return () => (
      <label class="node-config-drawer__field">
        <span class="node-config-drawer__label">
          {props.field.label}
          {props.field.required && <span class="node-config-drawer__required">*</span>}
        </span>
        {props.field.type === "select" ? (
          <select
            class="node-config-drawer__input"
            value={props.value ?? props.field.defaultValue ?? ""}
            onChange={(e: Event) => emit("change", (e.target as HTMLSelectElement).value)}
          >
            <option value="">请选择</option>
            {(props.field.options || []).map(opt => (
              <option key={opt.value} value={opt.value}>{opt.label}</option>
            ))}
          </select>
        ) : props.field.type === "number" ? (
          <input
            type="number"
            class="node-config-drawer__input"
            value={props.value ?? props.field.defaultValue ?? ""}
            placeholder={props.field.placeholder}
            onInput={(e: Event) => emit("change", (e.target as HTMLInputElement).value)}
          />
        ) : props.field.type === "boolean" ? (
          <input
            type="checkbox"
            checked={!!props.value}
            onChange={(e: Event) => emit("change", (e.target as HTMLInputElement).checked)}
          />
        ) : props.field.type === "textarea" || props.field.type === "code" ? (
          <textarea
            class="node-config-drawer__input"
            rows={props.field.type === "code" ? 6 : 3}
            value={props.value ?? ""}
            placeholder={props.field.placeholder}
            onInput={(e: Event) => emit("change", (e.target as HTMLTextAreaElement).value)}
          />
        ) : (
          <input
            class="node-config-drawer__input"
            value={props.value ?? ""}
            placeholder={props.field.placeholder}
            onInput={(e: Event) => emit("change", (e.target as HTMLInputElement).value)}
          />
        )}
        {props.field.help && <span class="node-config-drawer__help">{props.field.help}</span>}
      </label>
    );
  }
});
