/**
 * AI 答题记录 API（2026-10-27，后台 admin 专用；匿名侧由工具页裸 fetch 走 ownerToken）
 * 需求：.docs/10-27/AI个性人物分析出题答题功能需求.md
 */
import request from "./request";

export interface AiQuizRecordRow {
  id: string;
  theme: string;
  nickname: string | null;
  status: string;
  questionCount: number;
  llmProvider: string | null;
  durationMs: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface AiQuizRecordDetail extends AiQuizRecordRow {
  questionsJson: Array<{ index: number; question: string; options: string[] }> | null;
  answersJson: Array<{ index: number; choice: number; text: string }> | null;
  analysis: {
    title: string;
    dimensions: Array<{ name: string; score: number; comment: string }>;
    summary: string;
  } | null;
}

/** 答题记录分页列表（主题/状态筛选） */
export const listAiQuiz = (params: {
  current?: number;
  size?: number;
  theme?: string;
  status?: string;
}) =>
  request<{ records: AiQuizRecordRow[]; total: number; current: number; size: number }>({
    url: "/api/ai-quiz/list",
    method: "get",
    params,
  });

/** 记录完整详情（题目/答案/分析全文） */
export const getAiQuizDetail = (id: string) =>
  request<AiQuizRecordDetail>({
    url: `/api/ai-quiz/detail/${id}`,
    method: "get",
  });

export const AI_QUIZ_STATUS_OPTIONS = [
  { value: "questioning", label: "答题中" },
  { value: "answered", label: "待分析" },
  { value: "analyzed", label: "已分析" },
  { value: "failed", label: "分析失败" },
];

export const AI_QUIZ_THEME_OPTIONS = [
  { value: "persona", label: "性格分析" },
  { value: "character", label: "人物人格分析" },
  { value: "love", label: "恋爱人格" },
];

export const AI_QUIZ_STATUS_LABEL: Record<string, { label: string; color: string }> = {
  questioning: { label: "答题中", color: "processing" },
  answered: { label: "待分析", color: "warning" },
  analyzed: { label: "已分析", color: "success" },
  failed: { label: "分析失败", color: "error" },
};

export const AI_QUIZ_THEME_LABEL: Record<string, string> = {
  persona: "性格分析",
  character: "人物人格分析",
  love: "恋爱人格",
};
