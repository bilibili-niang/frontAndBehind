import { computed, defineComponent, reactive, ref, type PropType } from "vue";
import { Button, Input, message } from "@pkg/ui";
import { submitShareReport } from "@/api/share";
import "./index.scss";

/**
 * 侵权投诉弹窗（C 端，免登录提交）
 * 从资源详情页发起：填写投诉说明（10~500 字）+ 选填联系方式 → POST /api/share/report
 * 提交成功展示确认态并自动关闭；重复投诉/限流由后端 429 拦截并提示
 */
export default defineComponent({
  name: "ShareReportModal",
  props: {
    shareId: { type: String, required: true },
    shareTitle: { type: String, default: "" },
    onClose: { type: Function as PropType<() => void>, required: true },
  },
  setup(props) {
    const form = reactive({ reason: "", contact: "" });
    const submitting = ref(false);
    const submitted = ref(false);

    const REASON_MIN = 10;
    const REASON_MAX = 500;

    const reasonLength = computed(() => form.reason.trim().length);
    const canSubmit = computed(
      () =>
        reasonLength.value >= REASON_MIN &&
        reasonLength.value <= REASON_MAX &&
        form.contact.trim().length <= 100 &&
        !submitting.value,
    );

    const submit = async () => {
      if (!canSubmit.value || submitting.value) return;
      submitting.value = true;
      try {
        const res = await submitShareReport({
          reportShareId: props.shareId,
          reportType: "infringement",
          reason: form.reason,
          contact: form.contact.trim() || null,
        });
        if (res?.isSuccess()) {
          submitted.value = true;
        } else {
          message.error("提交失败，请稍后再试");
        }
      } catch (e) {
        // submitShareReport 为裸 reqResolve：失败 reject 携带后端 msg，在此展示
        message.error((e as Error)?.message || "提交失败，请稍后再试");
      } finally {
        submitting.value = false;
      }
    };

    const close = () => props.onClose?.();

    return () => (
      <div class="share-report-modal">
        {submitted.value ? (
          <div class="share-report__done">
            <span class="share-report__done-icon" aria-hidden="true">
              ✓
            </span>
            <p class="share-report__done-title">投诉已提交</p>
            <p class="share-report__done-desc">我们会尽快核实处理，感谢你的反馈</p>
            <Button type="primary" onClick={close}>
              知道了
            </Button>
          </div>
        ) : (
          <div class="share-report__form">
            <div class="share-report__target">
              投诉对象：<strong>{props.shareTitle || "该网盘资源"}</strong>
            </div>
            <div class="share-report__field">
              <label class="share-report__label" for="share-report-reason">
                投诉说明 <span class="share-report__required">*</span>
              </label>
              {/* @pkg/ui 的 Input 封装无 TextArea 静态子组件，多行走 type="textarea"（封装层转 AntInput.TextArea） */}
              <Input
                type="textarea"
                id="share-report-reason"
                v-model:value={form.reason}
                rows={5}
                maxlength={REASON_MAX}
                placeholder="请说明侵权情况（10~500 字），例如：你是权利人、被侵犯的具体权益、相关证明材料说明等"
              />
              <span
                class={[
                  "share-report__count",
                  reasonLength.value < REASON_MIN && "share-report__count--lacking",
                ]}
              >
                {reasonLength.value}/{REASON_MAX}（至少 {REASON_MIN} 字）
              </span>
            </div>
            <div class="share-report__field">
              <label class="share-report__label" for="share-report-contact">
                联系方式（选填）
              </label>
              <Input
                id="share-report-contact"
                v-model:value={form.contact}
                maxlength={100}
                placeholder="手机号 / 邮箱 / 微信号，便于我们向你反馈处理结果"
              />
            </div>
            <p class="share-report__tip">恶意投诉可能需要承担相应法律责任，请如实填写</p>
            <div class="share-report__actions">
              <Button onClick={close}>取消</Button>
              <Button
                type="primary"
                loading={submitting.value}
                disabled={!canSubmit.value}
                onClick={submit}
              >
                提交投诉
              </Button>
            </div>
          </div>
        )}
      </div>
    );
  },
});
