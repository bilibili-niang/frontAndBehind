/**
 * Admin Series - 后台系列（作品集合）管理列表
 * 三级模型 P3 入口（.docs/09-16/资源影片作品三级模型需求.md §8 P3）：
 * D6 默认自动建（爬取富化触发），管理员在管理端：查看 / 手工建 / 合并多合集。
 * 路由：/admin/share/series
 */
import { computed, defineComponent, onMounted, ref } from "vue";
import { useRouter } from "vue-router";
import { Button, Empty, Input, Modal, Tag, message } from "@pkg/ui";
import {
  adminCreateSeries,
  adminListSeries,
  adminMergeSeries,
  type SeriesCard
} from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";

export const routeMeta: RouteMeta = {
  title: "系列管理",
  icon: "Appstore",
  order: 6,
  requiresAuth: true,
  role: "admin"
};

export default defineComponent({
  name: "AdminSeries",
  setup() {
    const router = useRouter();
    const items = ref<SeriesCard[]>([]);
    const loading = ref(false);
    const keyword = ref("");

    const load = async () => {
      loading.value = true;
      try {
        const res = await adminListSeries({ size: 50, keyword: keyword.value || undefined });
        if (res?.isSuccess()) items.value = res.getData()?.records ?? [];
      } finally {
        loading.value = false;
      }
    };

    onMounted(load);

    // 新建系列弹窗状态
    const showCreate = ref(false);
    const newName = ref("");
    const creating = ref(false);

    const openCreate = () => {
      newName.value = "";
      showCreate.value = true;
    };
    const submitCreate = async () => {
      const name = newName.value.trim();
      if (!name) {
        message.error("请输入系列名");
        return;
      }
      creating.value = true;
      try {
        const res = await adminCreateSeries({ name });
        if (res?.isSuccess()) {
          const data = res.getData();
          message.success(data?.created ? "系列已创建" : "系列已存在")
          showCreate.value = false
          await load()
        }
      } finally {
        creating.value = false;
      }
    };

    // 合并弹窗状态
    const showMerge = ref(false);
    const mergeSourceId = ref<string | null>(null);
    const mergeTargetId = ref<string | null>(null);
    const merging = ref(false);

    const openMerge = (sourceId: string) => {
      mergeSourceId.value = sourceId;
      mergeTargetId.value = null;
      showMerge.value = true;
    };
    const submitMerge = async () => {
      if (!mergeSourceId.value || !mergeTargetId.value) {
        message.error("请选择目标系列");
        return;
      }
      if (mergeSourceId.value === mergeTargetId.value) {
        message.error("不能合并到自身");
        return;
      }
      merging.value = true;
      try {
        const res = await adminMergeSeries(mergeSourceId.value, mergeTargetId.value);
        if (res?.isSuccess()) {
          message.success("已合并");
          showMerge.value = false;
          await load();
        }
      } finally {
        merging.value = false;
      }
    };

    // 合并目标可选下拉：排除源本身
    const mergeTargets = computed(() => items.value.filter((s) => s.id !== mergeSourceId.value));

    const goDetail = (id: string) => router.push(`/share/series/${id}`);

    return () => (
      <div class="admin-series">
        <header class="admin-series__head">
          <div>
            <h2>系列管理</h2>
            <p class="admin-series__sub">三级模型作品集合；自动归组（爬取富化）+ 手工建 + 多合集合并</p>
          </div>
          <div class="admin-series__head-tools">
            <Input
              class="admin-series__search"
              value={keyword.value}
              placeholder="按系列名搜索"
              allowClear
              onChange={(e: { target: { value: string } }) => (keyword.value = e.target.value)}
              onPressEnter={load}
            />
            <Button onClick={load}>搜索</Button>
            <Button type="primary" onClick={openCreate}>+ 新建系列</Button>
          </div>
        </header>

        <table class="admin-series__table">
          <thead>
            <tr>
              <th>名称</th>
              <th>合集</th>
              <th>来源</th>
              <th>影片数</th>
              <th>版本数</th>
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {loading.value ? (
              <tr><td colSpan={6} class="admin-series__loading">加载中…</td></tr>
            ) : items.value.length === 0 ? (
              <tr><td colSpan={6} class="admin-series__empty">
                <Empty description="暂无系列（爬取富化后自动生成）" />
              </td></tr>
            ) : items.value.map((s) => (
              <tr key={s.id}>
                <td>
                  <button class="admin-series__name" onClick={() => goDetail(s.id)}>{s.name}</button>
                </td>
                <td>
                  {s.collectionId ? (
                    <Tag class="admin-series__tag" title={s.collectionName ?? undefined}>{s.collectionId}</Tag>
                  ) : <span class="admin-series__muted">—</span>}
                </td>
                <td><Tag color={s.source === "manual" ? "blue" : undefined}>{s.source}</Tag></td>
                <td>{s.filmCount}</td>
                <td>{s.versionCount}</td>
                <td>
                  <Button size="small" onClick={() => goDetail(s.id)}>查看</Button>
                  <Button size="small" onClick={() => openMerge(s.id)}>合并到</Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <Modal
          open={showCreate.value}
          title="新建系列"
          okText="创建"
          cancelText="取消"
          confirmLoading={creating.value}
          onOk={submitCreate}
          onCancel={() => (showCreate.value = false)}
        >
          <div class="admin-series__form">
            <span class="admin-series__form-label">系列名</span>
            <Input
              value={newName.value}
              placeholder="如 蜘蛛侠、复仇者联盟"
              onChange={(e: { target: { value: string } }) => (newName.value = e.target.value)}
              onPressEnter={submitCreate}
            />
            <p class="admin-series__form-tip">同名系列将复用已有（幂等）</p>
          </div>
        </Modal>

        <Modal
          open={showMerge.value}
          title="合并到目标系列"
          okText="合并"
          cancelText="取消"
          confirmLoading={merging.value}
          onOk={submitMerge}
          onCancel={() => (showMerge.value = false)}
        >
          <div class="admin-series__form">
            <span class="admin-series__form-label">源系列</span>
            <Tag color="orange">
              {items.value.find((s) => s.id === mergeSourceId.value)?.name ?? "—"}
            </Tag>
            <p class="admin-series__form-tip">合并后该系列会被软删</p>
            <span class="admin-series__form-label">目标系列</span>
            {mergeTargets.value.length === 0 ? (
              <Empty description="无可用目标，请先创建更多系列" />
            ) : (
              <div class="admin-series__target-list">
                {mergeTargets.value.map((t) => (
                  <label
                    key={t.id}
                    class={`admin-series__target ${mergeTargetId.value === t.id ? "is-active" : ""}`}
                  >
                    <input
                      type="radio"
                      name="mergeTarget"
                      value={t.id}
                      checked={mergeTargetId.value === t.id}
                      onChange={() => (mergeTargetId.value = t.id)}
                    />
                    <span>{t.name}</span>
                    <span class="admin-series__muted">{t.filmCount} 部</span>
                  </label>
                ))}
              </div>
            )}
          </div>
        </Modal>
      </div>
    );
  },
});
