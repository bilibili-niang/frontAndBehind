/**
 * 邮件模板库（/workflow/templates，2026-10-19 S8）
 * 列表 + 新建/编辑（useModal 命令式弹窗）+ 沙箱预览（iframe sandbox：AI 生成 HTML 不插 DOM，防存储型 XSS）
 * +「填充示例数据」按 variables 清单渲染。
 */
import { defineComponent, ref, type PropType } from "vue";
import { useSearchTable, useTableAction, useModal, formatDate } from "@pkg/core";
import { commonDelete } from "@pkg/utils";
import { Button, Input, message } from "@pkg/ui";
import {
  createEmailTemplate,
  updateEmailTemplate,
  deleteEmailTemplate,
  type EmailTemplateRow
} from "@/api/workflow";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "邮件模板库",
  order: 3,
  requiresAuth: true,
  role: "admin"
};

/** 编辑表单主体：草稿态自持，校验通过后回抛完整行 */
const TemplateEditor = defineComponent({
  name: "TemplateEditor",
  props: {
    row: { type: Object as PropType<Partial<EmailTemplateRow>>, required: true }
  },
  emits: ["close", "save"],
  setup(props, { emit }) {
    const draft = ref<Partial<EmailTemplateRow>>({ ...props.row });
    const variablesText = ref((props.row.variables || []).map(v => `${v.name}|${v.description || ""}`).join("\n"));

    const submit = () => {
      if (!draft.value.name?.trim() || !draft.value.subjectTpl?.trim() || !draft.value.bodyTpl?.trim()) {
        message.warning("名称/主题/正文为必填");
        return;
      }
      draft.value.variables = variablesText.value
        .split("\n")
        .filter(Boolean)
        .map(line => {
          const [name, description] = line.split("|");
          return { name: name.trim(), description: (description || "").trim() };
        });
      emit("save", { ...draft.value });
    };

    return () => (
      <div class="workflow-templates__editor-body">
        <label class="workflow-templates__field">
          <span>名称</span>
          <Input v-model={draft.value.name} placeholder="模板名称" />
        </label>
        <label class="workflow-templates__field">
          <span>主题模板（支持 {`{{变量}}`}）</span>
          <Input v-model={draft.value.subjectTpl} />
        </label>
        <label class="workflow-templates__field">
          <span>正文 HTML</span>
          <Input type="textarea" rows={14} v-model={draft.value.bodyTpl} />
        </label>
        <label class="workflow-templates__field">
          <span>变量清单（每行一个：名称|说明）</span>
          <Input type="textarea" rows={4} v-model={variablesText.value} />
        </label>
        <footer class="workflow-templates__editor-foot">
          <Button onClick={() => emit("close")}>取消</Button>
          <Button type="primary" onClick={submit}>保存</Button>
        </footer>
      </div>
    );
  }
});

export default defineComponent({
  name: "WorkflowTemplates",
  setup() {
    let tableRefresh: (() => void) | null = null;
    let editorModal: { close?: () => void; setLoading?: (v: boolean) => void } | null = null;

    const openEditor = (row: Partial<EmailTemplateRow>) => {
      editorModal = useModal({
        title: row.id ? `编辑模板 · ${row.name}` : "新建模板",
        width: 640,
        rootClassName: "workflow-templates-modal",
        content: () => (
          <TemplateEditor
            row={row}
            onClose={() => editorModal?.close?.()}
            // TemplateEditor.submit 校验通过后回抛完整行（name/subjectTpl/bodyTpl 必填已就绪），
            // 参数类型按该契约收窄，不再用 Partial
            onSave={async (patch: Pick<EmailTemplateRow, "name" | "subjectTpl" | "bodyTpl"> & Partial<Pick<EmailTemplateRow, "variables" | "source">>) => {
              editorModal?.setLoading?.(true);
              const payload = {
                name: patch.name,
                subjectTpl: patch.subjectTpl,
                bodyTpl: patch.bodyTpl,
                variables: patch.variables || [],
                source: patch.source || ("manual" as const)
              };
              // api 层已挂 reqToast：失败 toast + resolve(null)、成功自动提示（模板已创建/已保存），
              // 此处只做流程收尾（setLoading 必须复位，否则确认按钮永久 loading）
              const res = row.id
                ? await updateEmailTemplate({ id: row.id, ...payload })
                : await createEmailTemplate(payload);
              if (res?.isSuccess()) {
                editorModal?.close?.();
                tableRefresh?.();
              }
              editorModal?.setLoading?.(false);
            }}
          />
        )
      });
    };

    const handleDelete = (row: EmailTemplateRow) => {
      // commonDelete：确认 + 提示 + 刷新统一（原 res?.success 在 ResponseChain 上恒 undefined，
      // 成功提示与刷新从未生效，一并修复）
      commonDelete(
        {
          name: row.name,
          id: row.id,
          tip: '删除模板',
          successMsg: '' // 成功提示由 api 层 reqToast（模板已删除）统一弹出，置空防双弹
        },
        deleteEmailTemplate,
        () => tableRefresh?.()
      );
    };

    /** 示例数据渲染（iframe srcdoc + sandbox） */
    const previewHtmlFor = (row: EmailTemplateRow) => {
      const scope: Record<string, string> = {};
      for (const v of row.variables || []) scope[v.name] = `<示例:${v.name}>`;
      return row.bodyTpl.replace(/\{\{(\w+)\}\}/g, (_, name) => scope[name] ?? `{{${name}}}`);
    };

    const openPreview = (row: EmailTemplateRow) => {
      useModal({
        title: `预览 · ${row.name}`,
        width: 760,
        rootClassName: "workflow-templates-preview-modal",
        footer: null,
        content: () => (
          // sandbox 无 allow-same-origin：AI 生成 HTML 隔离渲染，不进本页 DOM（防存储型 XSS）
          <iframe class="workflow-templates__frame" sandbox="" srcdoc={previewHtmlFor(row)} />
        )
      });
    };

    const { Table, refresh } = useSearchTable({
      key: "workflow-email-template-list",
      title: "邮件模板库",
      className: "workflow-templates",
      requestURL: "/api/workflow/template/list",
      toolbar: (
        <Button type="primary" onClick={() => openEditor({ name: "", subjectTpl: "", bodyTpl: "", variables: [], source: "manual" })}>
          新建模板
        </Button>
      ),
      table: () => ({
        columns: [
          { dataIndex: "name", title: "名称", minWidth: 180 },
          { dataIndex: "subjectTpl", title: "主题模板", minWidth: 240, ellipsis: true },
          {
            dataIndex: "source",
            title: "来源",
            width: 90,
            customRender: ({ text }: any) => (text === "ai" ? "AI 生成" : "手动")
          },
          {
            dataIndex: "variables",
            title: "变量数",
            width: 90,
            customRender: ({ record }: any) => record.variables?.length ?? 0
          },
          {
            dataIndex: "updatedAt",
            title: "更新时间",
            width: 170,
            customRender: ({ text }: any) => formatDate(text) || "-"
          },
          {
            dataIndex: "actions",
            title: "操作",
            width: 220,
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: "预览", onClick: () => openPreview(record) },
                  { title: "编辑", onClick: () => openEditor({ ...record }) },
                  { title: "删除", type: "danger", onClick: () => handleDelete(record) }
                ]
              })
          }
        ]
      })
    });
    tableRefresh = refresh;

    return () => (
      <div class="workflow-templates">
        <Table />
      </div>
    );
  }
});
