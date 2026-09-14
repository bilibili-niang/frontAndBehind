import { defineComponent, onBeforeUnmount, PropType, ref } from "vue";
import { Button } from "@pkg/ui";
import type { ShareItem } from "@/api/share";
import { PASSCODE_RECOVERY_PLATFORMS } from "@/constants/share";
import "./index.scss";

export default defineComponent({
  name: "ResourceAccessCard",
  props: {
    share: { type: Object as PropType<ShareItem>, required: true },
    onCopy: {
      type: Function as PropType<(value: string) => Promise<boolean>>,
      required: true,
    },
    onOpen: { type: Function as PropType<(url: string) => void>, required: true },
    onReport: {
      type: Function as PropType<() => void>,
      default: undefined,
    },
  },
  setup(props) {
    const copiedField = ref<"link" | "code" | null>(null);
    let resetTimer: number | undefined;

    onBeforeUnmount(() => window.clearTimeout(resetTimer));

    const copy = async (value: string, field: "link" | "code") => {
      const ok = await props.onCopy(value);
      if (!ok) return;
      copiedField.value = field;
      window.clearTimeout(resetTimer);
      resetTimer = window.setTimeout(() => {
        copiedField.value = null;
      }, 1600);
    };

    return () => (
      <section class="share-access-card">
        <div class="share-access-card__actions">
          <Button
            type="primary"
            size="large"
            class="share-access-card__open"
            onClick={() => props.onOpen(props.share.url)}
          >
            打开网盘链接
          </Button>
          <Button
            size="large"
            variant="outlined"
            class="share-access-card__copy"
            onClick={() => copy(props.share.url, "link")}
          >
            {copiedField.value === "link" ? "已复制 ✓" : "复制链接"}
          </Button>
          {props.onReport && (
            <Button
              size="large"
              variant="text"
              class="share-access-card__report"
              onClick={() => props.onReport?.()}
            >
              投诉侵权
            </Button>
          )}
        </div>
        {props.share.extractCode ? (
          <button
            type="button"
            class={[
              "share-access-card__code",
              {
                "share-access-card__code--copied":
                  copiedField.value === "code",
              },
            ]}
            onClick={() => copy(props.share.extractCode || "", "code")}
          >
            <span class="share-access-card__code-label">提取码</span>
            <code class="share-access-card__code-value">
              {props.share.extractCode}
            </code>
            <span class="share-access-card__code-hint">
              {copiedField.value === "code" ? "已复制 ✓" : "点击复制"}
            </span>
          </button>
        ) : (
          <div class="share-access-card__code-empty">
            {PASSCODE_RECOVERY_PLATFORMS.includes(props.share.platform)
              ? "暂无提取码，打开链接后以网盘页面提示为准"
              : "该平台分享免提取码，打开即可访问"}
          </div>
        )}
      </section>
    );
  },
});
