/**
 * AI 答题记录 - 后台管理列表（2026-10-27）
 * 需求：.docs/10-27/AI个性人物分析出题答题功能需求.md
 * 遵循 skill: use-search-table-modal/SKILL.md（useSearchTable requestURL 范式）
 */
import { defineComponent, ref } from "vue";
import { Modal, Progress, Tag, message } from "@pkg/ui";
import { useSearchTable } from "@pkg/core";
import { formatDate } from "@pkg/core";
import {
  listAiQuiz,
  getAiQuizDetail,
  AI_QUIZ_STATUS_OPTIONS,
  AI_QUIZ_THEME_OPTIONS,
  AI_QUIZ_STATUS_LABEL,
  AI_QUIZ_THEME_LABEL,
  type AiQuizRecordDetail,
} from "@/api/aiQuiz";
import type { RouteMeta } from "@/router/routeMeta";
import "./index.scss";

export const routeMeta: RouteMeta = {
  title: "AI 答题记录",
  icon: "FileDoneOutlined",
  order: 60,
  requiresAuth: true,
  role: "admin",
};

const STATUS_FILTERS = AI_QUIZ_STATUS_OPTIONS.map((o) => ({ text: o.label, value: o.value }));
const THEME_FILTERS = AI_QUIZ_THEME_OPTIONS.map((o) => ({ text: o.label, value: o.value }));

/** AI 答题记录列表 + 详情弹窗（题目/答案/分析全文巡检） */
export default defineComponent({
  name: "AiQuizRecords",
  setup() {
    const detailOpen = ref(false);
    const detailLoading = ref(false);
    const detail = ref<AiQuizRecordDetail | null>(null);

    const openDetail = async (id: string) => {
      detailOpen.value = true;
      detailLoading.value = true;
      detail.value = null;
      try {
        const res = await getAiQuizDetail(id);
        if (!res?.success) throw new Error(res?.msg || "获取详情失败");
        detail.value = res.data ?? null;
      } catch (e: any) {
        message.error(e?.message || "获取详情失败");
        detailOpen.value = false;
      } finally {
        detailLoading.value = false;
      }
    };

    const { Table } = useSearchTable({
      key: "ai-quiz-records",
      title: "AI 答题记录",
      requestURL: "/api/ai-quiz/list",
      pageSizeOptions: [20, 50, 100],
      filter: {
        list: [
          {
            key: "theme",
            label: "主题",
            type: "select",
            autoSearchOnChange: true,
            config: { options: AI_QUIZ_THEME_OPTIONS, placeholder: "全部主题" },
          },
          {
            key: "status",
            label: "状态",
            type: "select",
            autoSearchOnChange: true,
            config: { options: AI_QUIZ_STATUS_OPTIONS, placeholder: "全部状态" },
          },
        ],
      },
      onInterceptRequest: (params) => ({
        current: params.current,
        size: params.size,
        theme: params.theme || undefined,
        status: params.status || undefined,
      }),
      table: () => ({
        tableLayout: "fixed",
        columns: [
          {
            dataIndex: "createdAt",
            title: "时间",
            width: 170,
            customRender: ({ text }: any) => (text ? formatDate(text as string, "YYYY-MM-DD HH:mm:ss") : "-"),
          },
          {
            dataIndex: "theme",
            title: "主题",
            width: 120,
            filters: THEME_FILTERS,
            filterMultiple: false,
            customRender: ({ text }: any) => AI_QUIZ_THEME_LABEL[text as string] || (text as string) || "-",
          },
          {
            dataIndex: "nickname",
            title: "昵称",
            width: 120,
            ellipsis: true,
            customRender: ({ text }: any) => (text as string) || "-",
          },
          {
            dataIndex: "status",
            title: "状态",
            width: 100,
            filters: STATUS_FILTERS,
            filterMultiple: false,
            customRender: ({ text }: any) => {
              const conf = AI_QUIZ_STATUS_LABEL[text as string];
              return conf ? (
                <Tag color={conf.color} size="small">
                  {conf.label}
                </Tag>
              ) : (
                (text as string) || "-"
              );
            },
          },
          { dataIndex: "questionCount", title: "题数", width: 70 },
          {
            dataIndex: "durationMs",
            title: "耗时",
            width: 90,
            customRender: ({ text }: any) =>
              text ? `${Math.round((text as number) / 1000)}s` : "-",
          },
          {
            dataIndex: "operation",
            title: "操作",
            width: 80,
            customRender: ({ record }: any) => (
              <a
                class="ai-quiz-records__link"
                onClick={() => void openDetail(record.id as string)}
              >
                详情
              </a>
            ),
          },
        ],
      }),
    });

    const closeDetail = () => {
      detailOpen.value = false;
    };

    return () => (
      <div class="ai-quiz-records">
        <Table />
        <Modal
          open={detailOpen.value}
          title={detail.value ? `答题记录 · ${AI_QUIZ_THEME_LABEL[detail.value.theme] || detail.value.theme}` : "答题记录"}
          width={720}
          footer={null}
          onCancel={closeDetail}
        >
          {detailLoading.value ? (
            <div class="ai-quiz-records__loading">加载中…</div>
          ) : detail.value ? (
            <div class="ai-quiz-records__detail">
              <p class="ai-quiz-records__meta">
                {detail.value.nickname || "匿名"} · {detail.value.status} ·{" "}
                {detail.value.durationMs ? `耗时 ${Math.round(detail.value.durationMs / 1000)}s` : "未完成分析"}
              </p>
              {(detail.value.questionsJson ?? []).map((q) => {
                const ans = (detail.value?.answersJson ?? []).find((a) => a.index === q.index);
                return (
                  <div key={q.index} class="ai-quiz-records__qa">
                    <p class="ai-quiz-records__question">
                      {q.index + 1}. {q.question}
                    </p>
                    <p class="ai-quiz-records__answer">
                      {ans ? `答：${String.fromCharCode(65 + ans.choice)} · ${ans.text}` : "未作答"}
                    </p>
                  </div>
                );
              })}
              {detail.value.analysis && (
                <div class="ai-quiz-records__analysis">
                  <p class="ai-quiz-records__analysis-title">{detail.value.analysis.title}</p>
                  {detail.value.analysis.dimensions.map((d) => (
                    <div key={d.name} class="ai-quiz-records__dim">
                      <div class="ai-quiz-records__dim-head">
                        <span>{d.name}</span>
                        <span>{d.score}</span>
                      </div>
                      <Progress percent={d.score} size="small" showInfo={false} />
                      <p class="ai-quiz-records__comment">{d.comment}</p>
                    </div>
                  ))}
                  <p class="ai-quiz-records__summary">{detail.value.analysis.summary}</p>
                </div>
              )}
            </div>
          ) : (
            <div class="ai-quiz-records__loading">暂无数据</div>
          )}
        </Modal>
      </div>
    );
  },
});
