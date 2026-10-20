/**
 * 邮件模板库（/workflow/templates，2026-10-19 S8）
 * 列表 + 新建/编辑（抽屉）+ 沙箱预览（iframe sandbox：AI 生成 HTML 不插 DOM，防存储型 XSS）
 * +「填充示例数据」按 variables 清单渲染。
 */
import { defineComponent, ref, computed } from "vue";
import { useSearchTable, useTableAction } from "@pkg/core";
import { Button, message, Modal } from "@pkg/ui";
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
  order: 9,
  requiresAuth: true,
  role: "admin",
  hideInMenu: true
};

export default defineComponent({
  name: "WorkflowTemplates",
  setup() {
    let tableRefresh: (() => void) | null = null;
    const editing = ref<Partial<EmailTemplateRow> | null>(null);
    const previewRow = ref<EmailTemplateRow | null>(null);

    const save = async () => {
      const row = editing.value;
      if (!row?.name || !row.subjectTpl || !row.bodyTpl) {
        message.warning("名称/主题/正文为必填");
        return;
      }
      const payload = {
        name: row.name,
        subjectTpl: row.subjectTpl,
        bodyTpl: row.bodyTpl,
        variables: row.variables || [],
        source: row.source || ("manual" as const)
      };
      const res = row.id ? await updateEmailTemplate({ id: row.id, ...payload }) : await createEmailTemplate(payload);
      if (res?.isSuccess()) {
        message.success("已保存");
        editing.value = null;
        tableRefresh?.();
      }
    };

    const handleDelete = (row: EmailTemplateRow) => {
      Modal.confirm({
        title: `删除模板「${row.name}」？`,
        onOk: async () => {
          const res = await deleteEmailTemplate(row.id);
          if (res?.success) {
            message.success("已删除");
            tableRefresh?.();
          }
        }
      });
    };

    /** 示例数据渲染（iframe srcdoc + sandbox） */
    const previewHtml = computed(() => {
      const row = previewRow.value;
      if (!row) return "";
      const scope: Record<string, string> = {};
      for (const v of row.variables || []) scope[v.name] = `<示例:${v.name}>`;
      return row.bodyTpl.replace(/\{\{(\w+)\}\}/g, (_, name) => scope[name] ?? `{{${name}}}`);
    });

    const { Table, refresh } = useSearchTable({
      key: "workflow-email-template-list",
      title: "邮件模板库",
      className: "workflow-templates",
      requestURL: "/api/workflow/template/list",
      toolbar: (
        <Button type="primary" onClick={() => { editing.value = { name: "", subjectTpl: "", bodyTpl: "", variables: [], source: "manual" }; }}>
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
          { dataIndex: "updatedAt", title: "更新时间", width: 170 },
          {
            dataIndex: "actions",
            title: "操作",
            width: 220,
            customRender: ({ record }: any) =>
              useTableAction({
                list: [
                  { title: "预览", type: "default", onClick: () => { previewRow.value = record; } },
                  { title: "编辑", type: "default", onClick: () => { editing.value = { ...record }; } },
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
        {editing.value && (
          <div class="workflow-templates__mask" onClick={() => { editing.value = null; }}>
            <div class="workflow-templates__editor" onClick={(e: Event) => e.stopPropagation()}>
              <header class="workflow-templates__editor-head">
                <h3>{editing.value.id ? "编辑模板" : "新建模板"}</h3>
                <Button type="text" onClick={() => { editing.value = null; }}>✕</Button>
              </header>
              <div class="workflow-templates__editor-body">
                <label class="workflow-templates__field">
                  <span>名称</span>
                  <input class="workflow-templates__input" value={editing.value.name} onInput={(e: Event) => { editing.value!.name = (e.target as HTMLInputElement).value; }} />
                </label>
                <label class="workflow-templates__field">
                  <span>主题模板（支持 {`{{变量}}`}）</span>
                  <input class="workflow-templates__input" value={editing.value.subjectTpl} onInput={(e: Event) => { editing.value!.subjectTpl = (e.target as HTMLInputElement).value; }} />
                </label>
                <label class="workflow-templates__field">
                  <span>正文 HTML</span>
                  <textarea class="workflow-templates__input workflow-templates__textarea" rows={14} value={editing.value.bodyTpl} onInput={(e: Event) => { editing.value!.bodyTpl = (e.target as HTMLTextAreaElement).value; }} />
                </label>
                <label class="workflow-templates__field">
                  <span>变量清单（每行一个：名称|说明）</span>
                  <textarea
                    class="workflow-templates__input"
                    rows={4}
                    value={(editing.value.variables || []).map(v => `${v.name}|${v.description || ""}`).join("\n")}
                    onInput={(e: Event) => {
                      const lines = (e.target as HTMLTextAreaElement).value.split("\n").filter(Boolean);
                      editing.value!.variables = lines.map(l => {
                        const [name, description] = l.split("|");
                        return { name: name.trim(), description: (description || "").trim() };
                      });
                    }}
                  />
                </label>
              </div>
              <footer class="workflow-templates__editor-foot">
                <Button onClick={() => { editing.value = null; }}>取消</Button>
                <Button type="primary" onClick={save}>保存</Button>
              </footer>
            </div>
          </div>
        )}
        {previewRow.value && (
          <div class="workflow-templates__mask" onClick={() => { previewRow.value = null; }}>
            <div class="workflow-templates__preview" onClick={(e: Event) => e.stopPropagation()}>
              <header class="workflow-templates__editor-head">
                <h3>预览 · {previewRow.value.name}</h3>
                <Button type="text" onClick={() => { previewRow.value = null; }}>✕</Button>
              </header>
              {/* sandbox 无 allow-same-origin：AI 生成 HTML 隔离渲染，不进本页 DOM（防存储型 XSS） */}
              <iframe class="workflow-templates__frame" sandbox="" srcDoc={previewHtml.value} />
            </div>
          </div>
        )}
      </div>
    );
  }
});
