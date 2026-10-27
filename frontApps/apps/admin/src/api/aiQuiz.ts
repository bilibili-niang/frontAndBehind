/**
 * AI 答题记录 API（2026-10-27，后台 admin 专用）
 * 匿名侧（2026-10-27 迁入）：quiz 工具页原用裸 fetch 相对路径，生产落入 Vercel
 * rewrite → proxy function 链路，机房 IP 出站被 Cloudflare 边缘 403 拦截；
 * 统一改走 request 封装（VITE_APP_BASE_API 浏览器直连后端，noToken 剥鉴权头）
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

// ==================== 匿名侧（quiz 工具页，x-quiz-token 归属凭证） ====================

/** 匿名会话请求配置：noToken 剥 JWT 头，x-quiz-token 为会话归属凭证 */
const quizAuth = (ownerToken?: string) => ({
  noToken: true as const,
  headers: { "x-quiz-token": ownerToken || "" },
});

export interface AiQuizStartResult {
  id: string;
  ownerToken: string;
  theme: string;
  themeName?: string;
}

export interface AiQuizNextResult {
  done: boolean;
  index: number;
  question: string;
  options: string[];
}

export interface AiQuizAnalysis {
  title: string;
  dimensions: Array<{ name: string; score: number; comment: string }>;
  summary: string;
}

export interface AiQuizSessionDetail {
  questionCount: number;
  questions?: Array<{ index: number; question: string; options: string[] }>;
  answers?: Array<{ index: number; choice: number }>;
  analysis: AiQuizAnalysis | null;
}

/** 创建答题会话（匿名，IP 限频） */
export const startAiQuiz = (data: { theme: string; nickname?: string }) =>
  request<AiQuizStartResult>({
    url: "/api/ai-quiz/start",
    method: "post",
    data,
    ...quizAuth(),
  });

/** 生成下一题（出一条展示一条；done=true 表示已出满） */
export const nextAiQuiz = (id: string, ownerToken: string) =>
  request<AiQuizNextResult>({
    url: `/api/ai-quiz/${id}/next`,
    method: "post",
    ...quizAuth(ownerToken),
  });

/** 提交单题答案（同题重复提交幂等覆盖） */
export const answerAiQuiz = (id: string, ownerToken: string, index: number, choice: number) =>
  request<unknown>({
    url: `/api/ai-quiz/${id}/answer`,
    method: "post",
    data: { index, choice },
    ...quizAuth(ownerToken),
  });

/** 触发 AI 分析（需答完；LLM 耗时 5~20s） */
export const analyzeAiQuiz = (id: string, ownerToken: string) =>
  request<AiQuizAnalysis>({
    url: `/api/ai-quiz/${id}/analyze`,
    method: "post",
    ...quizAuth(ownerToken),
  });

/** 会话详情（刷新恢复；需 x-quiz-token 归属校验） */
export const getAiQuizSession = (id: string, ownerToken: string) =>
  request<AiQuizSessionDetail>({
    url: `/api/ai-quiz/${id}`,
    method: "get",
    ...quizAuth(ownerToken),
  });
