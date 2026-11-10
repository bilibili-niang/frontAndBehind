/**
 * Admin Share Tag Management - 标签管理（字典式两级：左类型 / 右标签）
 *
 * - 左侧类型列表（可新增类型），右侧当前类型的标签表（新增/重命名/删除）
 * - 内置标签（初始词表：影片/剧集/动漫/电子书；"网盘资源"已退役为 sourceType 来源属性）不可删除，删除接口后端拒绝
 * - 引用数 = 挂载该标签的未删除资源数
 */

import { computed, defineComponent, onMounted, ref } from "vue";
import { Button, Input, Table, Tag } from "@pkg/ui";
import { useModal, useTableAction } from "@pkg/core";
import { commonDelete } from "@pkg/utils";
import {
  createShareTag,
  createShareTagType,
  deleteShareTag,
  getShareTagTypes,
  updateShareTag,
  type ShareTagItem,
  type ShareTagTypeItem,
} from "@/api/share";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "标签管理",
  icon: "Tags",
  order: 40,
  requiresAuth: true,
  role: "admin",
};

export default defineComponent({
  name: "AdminShareTag",
  setup() {
    const types = ref<ShareTagTypeItem[]>([]);
    const selectedTypeId = ref<string>("");
    const loading = ref(false);

    /** 弹出带输入框的确认框（新增/重命名共用；走项目 useModal 保证按钮跟随主题色） */
    const promptInput = (title: string, placeholder: string, onOk: (value: string) => Promise<void>) => {
      const value = ref("");
      let modal: { close?: () => void } | null = null
      const submit = async () => {
        const trimmed = value.value.trim();
        if (!trimmed) return;
        await onOk(trimmed);
        modal?.close?.();
      }
      modal = useModal({
        title,
        // content 必须是渲染函数：静态 VNode 只求值一次，输入更新 ref 后弹窗内容
        // 不会重渲染，受控 Input 会被旧 value 重置（表现即"无法输入"）
        // 注意显式 modelValue/onUpdate:modelValue：TSX 的 v-model={ref} 编译器
        // 会把 Ref 对象整个传入（不解包 .value），Input 收到非字符串导致无法输入
        content: () => (
          <div>
            <Input
              modelValue={value.value}
              onUpdate:modelValue={(v: string) => (value.value = v)}
              placeholder={placeholder}
              maxlength={20}
              onPressEnter={() => submit()}
            />
            <div class="tag-prompt-actions">
              <Button onClick={() => modal?.close?.()}>取消</Button>
              <Button type="primary" onClick={() => submit()}>
                确定
              </Button>
            </div>
          </div>
        ),
      })
    };

    const loadTypes = async () => {
      loading.value = true;
      try {
        const res = await getShareTagTypes();
        if (res?.isSuccess()) {
          types.value = res.getData() || [];
          if (!types.value.some((t) => t.id === selectedTypeId.value)) {
            selectedTypeId.value = types.value[0]?.id ?? "";
          }
        }
      } finally {
        loading.value = false;
      }
    };
    onMounted(loadTypes);

    const currentType = computed(() => types.value.find((t) => t.id === selectedTypeId.value));
    const currentTags = computed(() => currentType.value?.tags ?? []);

    const handleCreateType = () => {
      promptInput("新增标签类型", "如：资源分类 / 规格 / 地区", async (name) => {
        const res = await createShareTagType(name);
        if (res?.isSuccess()) {
          await loadTypes();
          selectedTypeId.value = (res.getData() as ShareTagTypeItem)?.id ?? "";
        }
      });
    };

    const handleCreateTag = () => {
      if (!currentType.value) return;
      const typeId = currentType.value.id;
      promptInput(`新增「${currentType.value.name}」标签`, "标签名称", async (name) => {
        const res = await createShareTag(typeId, name);
        if (res?.isSuccess()) await loadTypes();
      });
    };

    const handleRenameTag = (tag: ShareTagItem) => {
      promptInput("重命名标签", "标签名称", async (name) => {
        const res = await updateShareTag(tag.id, name);
        if (res?.isSuccess()) await loadTypes();
      });
    };

    const handleDeleteTag = (tag: ShareTagItem) => {
      // commonDelete：确认 + 高危防线 + 提示 + 刷新统一（原 isSuccess 在 data=null 时恒 false，刷新从不执行，一并修复）
      commonDelete(
        {
          name: tag.name,
          id: tag.id,
          tip: '删除标签',
          // 传 '' 静默：成功提示由 api 层 reqToast 弹「标签已删除」，避免双重提示
          successMsg: '',
          customContent: (r: { name: string }) => (
            <>
              确定删除标签「{r.name}」吗？将同时解除 {tag.shareCount} 条资源的挂载。
            </>
          )
        },
        deleteShareTag,
        () => loadTypes()
      );
    };

    const tagColumns = [
      { title: "标签名", dataIndex: "name" },
      { title: "引用资源数", dataIndex: "shareCount", width: 120 },
      {
        title: "内置",
        dataIndex: "isBuiltin",
        width: 90,
        customRender: ({ record }: any) =>
          record.isBuiltin ? <Tag color="blue">内置</Tag> : <Tag>普通</Tag>,
      },
      {
        title: "操作",
        width: 160,
        customRender: ({ record }: any) =>
          useTableAction({
            list: [
              { title: "重命名", onClick: () => handleRenameTag(record) },
              { title: "删除", type: "danger", disabled: !!record.isBuiltin, onClick: () => handleDeleteTag(record) }
            ]
          }),
      },
    ];

    return () => (
      <div class="share-tag-admin">
        <aside class="share-tag-admin__types">
          <div class="share-tag-admin__types-head">
            <span>标签类型</span>
            <Button type="link" size="small" onClick={handleCreateType}>
              + 新增类型
            </Button>
          </div>
          {types.value.map((t) => (
            <div
              key={t.id}
              class={[
                "share-tag-admin__type",
                { "share-tag-admin__type--active": t.id === selectedTypeId.value },
              ]}
              onClick={() => (selectedTypeId.value = t.id)}
            >
              <span>{t.name}</span>
              <span class="share-tag-admin__type-count">{t.tags.length}</span>
            </div>
          ))}
        </aside>

        <section class="share-tag-admin__panel">
          <div class="share-tag-admin__panel-head">
            <h3>{currentType.value?.name ?? "标签"}</h3>
            <Button type="primary" size="small" disabled={!currentType.value} onClick={handleCreateTag}>
              新增标签
            </Button>
          </div>
          <Table
            rowKey="id"
            size="small"
            loading={loading.value}
            columns={tagColumns as any}
            dataSource={currentTags.value}
            pagination={false}
          />
        </section>
      </div>
    );
  },
});
