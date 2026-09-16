/**
 * Admin Series - 后台系列（作品集合）管理列表
 * 三级模型 P3 入口（.docs/09-16/资源影片作品三级模型需求.md §8 P3）：
 * D6 默认自动建（爬取富化触发），管理员在管理端：查看 / 手工建 / 合并多合集 / 上下架。
 * 2026-09-17 重构为 useSearchTable 标准范式（列表/筛选/分页交 @pkg/core，不再手撸 table）。
 * 路由：/admin/share/series
 */
import { defineComponent, ref } from "vue";
import { useRouter } from "vue-router";
import { Button, Empty, Input, Modal, Tag, message } from "@pkg/ui";
import { useSearchTable, useTableAction } from "@pkg/core";
import {
  adminCreateSeries,
  adminListSeries,
  adminMergeSeries,
  adminSetSeriesStatus,
  type SeriesCard
} from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";

export const routeMeta: RouteMeta = {
  title: "系列管理",
  order: 6,
  requiresAuth: true,
  role: "admin"
};

export default defineComponent({
  name: "AdminSeries",
  setup() {
    const router = useRouter();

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
          message.success(data?.created ? "系列已创建" : "系列已存在");
          showCreate.value = false;
          refresh();
        }
      } finally {
        creating.value = false;
      }
    };

    // 合并弹窗状态（目标列表打开时现拉，排除源自身）
    const showMerge = ref(false);
    const mergeSource = ref<SeriesCard | null>(null);
    const mergeTargets = ref<SeriesCard[]>([]);
    const mergeTargetId = ref<string | null>(null);
    const merging = ref(false);

    const openMerge = async (source: SeriesCard) => {
      mergeSource.value = source;
      mergeTargetId.value = null;
      showMerge.value = true;
      const res = await adminListSeries({ size: 200 });
      if (res?.isSuccess()) {
        mergeTargets.value = (res.getData()?.records ?? []).filter((s) => s.id !== source.id);
      }
    };
    const submitMerge = async () => {
      if (!mergeSource.value || !mergeTargetId.value) {
        message.error("请选择目标系列");
        return;
      }
      merging.value = true;
      try {
        const res = await adminMergeSeries(mergeSource.value.id, mergeTargetId.value);
        if (res?.isSuccess()) {
          message.success("已合并");
          showMerge.value = false;
          refresh();
        }
      } finally {
        merging.value = false;
      }
    };

    const goDetail = (id: string) => router.push(`/share/series/${id}`);

    const { Table, refresh } = useSearchTable({
      key: "admin-share-series-list",
      title: "系列管理",
      className: "admin-share-series",
      requestURL: "/api/admin/share/series/list",
      toolbar: (
        <Button type="primary" onClick={openCreate}>
          + 新建系列
        </Button>
      ),
      filter: {
        list: [{ key: "keyword", label: "系列名", type: "input", fixed: true, flex: 3, minWidth: 200 }]
      },
      onInterceptRequest: (params: any) => ({
        current: params.current,
        size: params.size,
        keyword: params.keyword || undefined
      }),
      table: {
        columns: [
          {
            dataIndex: "name",
            title: "名称",
            minWidth: 180,
            customRender: ({ record }: { record: SeriesCard }) => (
              <Button type="link" size="small" onClick={() => goDetail(record.id)}>
                {record.name}
              </Button>
            )
          },
          {
            dataIndex: "status",
            title: "状态",
            width: 90,
            customRender: ({ record }: { record: SeriesCard }) =>
              record.status === 1 ? <Tag color="red">已下架</Tag> : <Tag color="green">上架</Tag>
          },
          {
            dataIndex: "collectionId",
            title: "合集",
            width: 110,
            customRender: ({ record }: { record: SeriesCard }) =>
              record.collectionId ? (
                <Tag title={record.collectionName ?? undefined}>{record.collectionId}</Tag>
              ) : (
                <span>—</span>
              )
          },
          {
            dataIndex: "source",
            title: "来源",
            width: 90,
            customRender: ({ record }: { record: SeriesCard }) => (
              <Tag color={record.source === "manual" ? "blue" : undefined}>{record.source}</Tag>
            )
          },
          { dataIndex: "filmCount", title: "影片数", width: 90 },
          { dataIndex: "versionCount", title: "版本数", width: 90 },
          {
            dataIndex: "actions",
            title: "操作",
            width: 200,
            fixed: "right",
            customRender: ({ record }: { record: SeriesCard }) =>
              useTableAction({
                list: [
                  { title: "查看", type: "default", onClick: () => goDetail(record.id) },
                  { title: "合并到", type: "default", onClick: () => openMerge(record) },
                  {
                    title: record.status === 1 ? "上架" : "下架",
                    type: record.status === 1 ? "default" : "danger",
                    onClick: async () => {
                      const next = record.status === 1 ? 0 : 1;
                      const res = await adminSetSeriesStatus(record.id, next);
                      if (res?.isSuccess()) {
                        message.success(next === 1 ? "已下架" : "已上架");
                        refresh();
                      }
                    }
                  }
                ]
              })
          }
        ]
      }
    } as any);

    return () => (
      <div class="admin-series">
        <Table />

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
            <Tag color="orange">{mergeSource.value?.name ?? "—"}</Tag>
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
  }
});
