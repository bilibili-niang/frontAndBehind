/**
 * RunPanel - 运行入参表单 + 触发（2026-10-19）
 * 按 start 节点 inputDefs 动态生成输入项；提交调 runWorkflow 秒回 runId。
 */
import { defineComponent, ref, computed } from "vue";
import { Button, message } from "@pkg/ui";
import { runWorkflow } from "@/api/workflow";
import "./index.scss";

export default defineComponent({
  name: "WorkflowRunPanel",
  props: {
    definitionId: { type: Number, required: true },
    inputDefs: { type: Array as PropType<string[]>, required: true }
  },
  emits: ["close", "started"],
  setup(props, { emit }) {
    const values = ref<Record<string, string>>({});
    const running = ref(false);

    const canSubmit = computed(() => props.inputDefs.every(name => (values.value[name] || "").trim() !== ""));

    const submit = async () => {
      if (running.value) return;
      running.value = true;
      try {
        const res = await runWorkflow(props.definitionId, { ...values.value });
        if (res?.isSuccess()) {
          emit("started", res.getData().runId);
        } else {
          message.error(res?.getData() || "触发失败");
        }
      } finally {
        running.value = false;
      }
    };

    return () => (
      <div class="workflow-run-panel">
        {props.inputDefs.length === 0 ? (
          <p class="workflow-run-panel__hint">该工作流无入参，直接运行。</p>
        ) : (
          props.inputDefs.map(name => (
            <label key={name} class="workflow-run-panel__field">
              <span class="workflow-run-panel__label">{name}</span>
              <textarea
                class="workflow-run-panel__input"
                rows={2}
                value={values.value[name] || ""}
                onInput={(e: Event) => {
                  values.value[name] = (e.target as HTMLTextAreaElement).value;
                }}
              />
            </label>
          ))
        )}
        <div class="workflow-run-panel__footer">
          <Button onClick={() => emit("close")}>取消</Button>
          <Button type="primary" loading={running.value} disabled={props.inputDefs.length > 0 && !canSubmit.value} onClick={submit}>
            运行
          </Button>
        </div>
      </div>
    );
  }
});
