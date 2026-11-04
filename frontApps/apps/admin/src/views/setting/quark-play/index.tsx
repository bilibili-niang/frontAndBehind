import { defineComponent, ref, onMounted } from "vue";
import { Button, message } from "@pkg/ui";
import { formatDate } from '@pkg/core';
import { adminGetQuarkPlayConfig, adminSaveQuarkPlayConfig } from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "夸克播放配置",
  description: "配置夸克网盘登录 cookie，启用资源详情页文件树在线播放。",
  keywords: ["夸克", "在线播放", "cookie"],
  order: 11,
  requiresAuth: true,
  role: "admin",
};

export default defineComponent({
  name: "QuarkPlaySetting",
  setup() {
    const configured = ref(false);
    const cookiePreview = ref("");
    const updatedAt = ref<string | null>(null);
    const loading = ref(true);
    const saving = ref(false);
    const cookieInput = ref("");

    const fetchConfig = async () => {
      loading.value = true;
      try {
        const res = await adminGetQuarkPlayConfig();
        if (res?.isSuccess()) {
          const data = res.getData();
          if (!data) return;
          configured.value = data.configured;
          cookiePreview.value = data.cookiePreview;
          updatedAt.value = data.updatedAt;
        }
      } finally {
        loading.value = false;
      }
    };
    onMounted(fetchConfig);

    const handleSave = async () => {
      if (!cookieInput.value.trim()) {
        message.warning("请先粘贴夸克整串 cookie");
        return;
      }
      saving.value = true;
      try {
        const res = await adminSaveQuarkPlayConfig(cookieInput.value);
        if (res?.isSuccess()) {
          cookieInput.value = "";
          await fetchConfig();
        }
      } finally {
        saving.value = false;
      }
    };

    return () => (
      <div class="quark-play-setting">
        <div class="quark-play-setting__header">
          <div>
            <h2>夸克播放配置</h2>
            <p>配置夸克网盘登录 cookie，启用资源详情页文件树在线播放。</p>
          </div>
        </div>

        <div class="quark-play-setting__panel">
          <div class="quark-play-setting__status">
            {loading.value ? (
              <span class="quark-play-setting__status-text">加载中…</span>
            ) : configured.value ? (
              <>
                <span class="quark-play-setting__badge quark-play-setting__badge--on">已配置</span>
                <span class="quark-play-setting__preview">{cookiePreview.value}</span>
                {updatedAt.value && (
                  <span class="quark-play-setting__time">更新于 {formatDate(updatedAt.value)}</span>
                )}
              </>
            ) : (
              <>
                <span class="quark-play-setting__badge quark-play-setting__badge--off">未配置</span>
                <span class="quark-play-setting__status-text">配置后详情页视频文件行才会出现播放按钮</span>
              </>
            )}
          </div>

          <div class="quark-play-setting__steps">
            <span>获取方式：浏览器登录 pan.quark.cn → F12 打开开发者工具 → Network（网络）面板 → 任选一个 drive 开头的请求 → 请求标头里复制整串 Cookie 粘贴到下方。</span>
          </div>

          <textarea
            class="quark-play-setting__input"
            v-model={cookieInput.value}
            rows={4}
            placeholder="粘贴夸克整串 cookie（__pus=…; __puus=…; …）"
            spellcheck={false}
          />

          <div class="quark-play-setting__actions">
            <Button type="primary" loading={saving.value} onClick={handleSave}>
              保存 cookie
            </Button>
          </div>

          <p class="quark-play-setting__hint">
            cookie 与你的夸克账号登录态等价，仅存于本系统数据库供服务端调用；夸克侧退出登录会使它失效，届时重新复制保存即可。
          </p>
        </div>
      </div>
    );
  },
});
