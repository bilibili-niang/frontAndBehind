import { defineComponent, ref, onMounted, computed } from 'vue'
import { Button, Input, Progress, message } from '@pkg/ui'
import type { RouteMeta } from '@/router/routeMeta'
import ToolPageShell from '../tools/components/ToolPageShell/index'
import '../tools/tool-plain.scss'
import './index.scss'

export const routeMeta: RouteMeta = {
  title: 'AI 个性分析',
  description: 'AI 逐题出题的性格/人格/恋爱分析测试，答完即得专属分析报告。',
  keywords: ['ai', '测试', '性格', '人格', '恋爱', '分析', 'mbti'],
  requiresAuth: false,
  hideInMenu: true,
  purePage: true
}

// ==================== 类型与常量 ====================

interface QuizQuestion {
  index: number
  question: string
  options: string[]
}

interface QuizDimension {
  name: string
  score: number
  comment: string
}

interface QuizAnalysis {
  title: string
  dimensions: QuizDimension[]
  summary: string
}

interface QuizSession {
  id: string
  ownerToken: string
  theme: string
  themeName: string
  nickname: string
}

const THEMES = [
  { key: 'persona', name: '性格分析', description: '10 道情境选择题，剖析你的性格底色与行为模式' },
  { key: 'character', name: '人物人格分析', description: '「你会怎么做」情境题，测出你最像哪一类人格原型' },
  { key: 'love', name: '恋爱人格', description: '10 道恋爱情境题，解析你在亲密关系中的相处风格' }
]

const STORAGE_KEY = 'ai-persona-quiz-session'
const QUESTION_COUNT = 10

/** 匿名会话请求头（ownerToken 归属凭证） */
const authHeaders = (session: QuizSession | null): Record<string, string> => ({
  'Content-Type': 'application/json',
  ...(session ? { 'x-quiz-token': session.ownerToken } : {})
})

/** 统一响应解包（{code,success,msg,data}）；非 2xx/失败抛错给调用方 toast */
const unwrap = async (res: Response): Promise<any> => {
  let body: any = null
  try {
    body = await res.json()
  } catch {
    /* 空响应体走下方统一报错 */
  }
  if (!res.ok || !body?.success) {
    throw new Error(body?.msg || `请求失败（${res.status}）`)
  }
  return body.data
}

/**
 * AI 个性分析（/quiz，首页 header「AI 测试」入口；2026-10-27）
 * 选主题 → AI 逐题出题（出一条展示一条）→ 答题 → 提交分析。
 * 会话与答案持久化 localStorage，刷新后凭 id+ownerToken 恢复。
 */
export default defineComponent({
  name: 'QuizPersona',
  setup() {
    // 阶段：pick 选主题 / questioning 答题中 / analyzing 分析中 / result 结果
    const phase = ref<'pick' | 'questioning' | 'analyzing' | 'result'>('pick')
    const session = ref<QuizSession | null>(null)
    const nickname = ref('')
    const questions = ref<QuizQuestion[]>([])
    const answers = ref<Record<number, number>>({})
    const currentIndex = ref(0)
    const nextLoading = ref(false)
    const analysis = ref<QuizAnalysis | null>(null)
    const resumeBanner = ref(false)

    // —— 会话持久化（兼容性：localStorage 不可用时静默降级为不恢复） ——
    const persist = () => {
      try {
        if (!session.value) {
          localStorage.removeItem(STORAGE_KEY)
          return
        }
        localStorage.setItem(
          STORAGE_KEY,
          JSON.stringify({ session: session.value, questions: questions.value, answers: answers.value })
        )
      } catch {
        /* 隐身模式/配额满：降级不持久化 */
      }
    }

    const restore = async () => {
      let saved: any = null
      try {
        saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null')
      } catch {
        return
      }
      if (!saved?.session?.id || !saved.session.ownerToken) return
      try {
        const detail = await unwrap(
          await fetch(`/api/ai-quiz/${saved.session.id}`, { headers: authHeaders(saved.session) })
        )
        session.value = saved.session
        questions.value = detail.questions ?? []
        const answerMap: Record<number, number> = {}
        for (const a of detail.answers ?? []) answerMap[a.index] = a.choice
        answers.value = answerMap
        if (detail.analysis) {
          analysis.value = detail.analysis
          phase.value = 'result'
        } else if ((detail.answers ?? []).length >= detail.questionCount) {
          phase.value = 'analyzing'
          void runAnalyze()
        } else {
          currentIndex.value = Math.min(questions.value.length, detail.questionCount - 1)
          phase.value = 'questioning'
          resumeBanner.value = true
        }
      } catch {
        // 会话失效/凭证无效：清掉本地残留
        localStorage.removeItem(STORAGE_KEY)
      }
    }
    onMounted(() => void restore())

    // —— 主题选择 ——
    const startQuiz = async (themeKey: string, themeName: string) => {
      try {
        const data = await unwrap(
          await fetch('/api/ai-quiz/start', {
            method: 'POST',
            headers: authHeaders(null),
            body: JSON.stringify({ theme: themeKey, nickname: nickname.value.trim() || undefined })
          })
        )
        session.value = {
          id: data.id,
          ownerToken: data.ownerToken,
          theme: data.theme,
          themeName: data.themeName ?? themeName,
          nickname: nickname.value.trim()
        }
        questions.value = []
        answers.value = {}
        analysis.value = null
        currentIndex.value = 0
        resumeBanner.value = false
        phase.value = 'questioning'
        persist()
        void fetchNext()
      } catch (e: any) {
        message.error(e?.message || '创建会话失败')
      }
    }

    // —— 逐题出题（出一条展示一条） ——
    const fetchNext = async () => {
      if (!session.value) return
      nextLoading.value = true
      try {
        const data = await unwrap(
          await fetch(`/api/ai-quiz/${session.value.id}/next`, { method: 'POST', headers: authHeaders(session.value) })
        )
        if (data.done) return
        questions.value = [...questions.value, { index: data.index, question: data.question, options: data.options }]
        currentIndex.value = data.index
        persist()
      } catch (e: any) {
        message.error(e?.message || '出题失败，请重试')
      } finally {
        nextLoading.value = false
      }
    }

    // —— 答题 ——
    const choose = async (choice: number) => {
      if (!session.value || nextLoading.value) return
      answers.value = { ...answers.value, [currentIndex.value]: choice }
      persist()
      const isLast = currentIndex.value + 1 >= QUESTION_COUNT
      try {
        await unwrap(
          await fetch(`/api/ai-quiz/${session.value.id}/answer`, {
            method: 'POST',
            headers: authHeaders(session.value),
            body: JSON.stringify({ index: currentIndex.value, choice })
          })
        )
      } catch (e: any) {
        message.error(e?.message || '答案提交失败')
        return
      }
      if (isLast) {
        phase.value = 'analyzing'
        persist()
        void runAnalyze()
      } else {
        currentIndex.value += 1
        void fetchNext()
      }
    }

    // —— 分析 ——
    const runAnalyze = async () => {
      if (!session.value) return
      try {
        const data = await unwrap(
          await fetch(`/api/ai-quiz/${session.value.id}/analyze`, { method: 'POST', headers: authHeaders(session.value) })
        )
        analysis.value = data
        phase.value = 'result'
        persist()
      } catch (e: any) {
        // 分析失败保留答案可重试：停留 analyzing 态给重试按钮
        message.error(e?.message || '分析失败，可重试')
      }
    }

    const retryAnalyze = () => {
      if (phase.value !== 'analyzing') phase.value = 'analyzing'
      void runAnalyze()
    }

    const restart = () => {
      session.value = null
      questions.value = []
      answers.value = {}
      analysis.value = null
      phase.value = 'pick'
      persist()
    }

    const answeredCount = computed(() => Object.keys(answers.value).length)
    const currentQuestion = computed(() => questions.value.find((q) => q.index === currentIndex.value))

    return () => (
      <ToolPageShell
        title="AI 个性分析"
        description="选择一个测试主题，AI 逐题出题；答完 10 道选择题即得专属分析报告。"
      >
        {/* —— 阶段一：选择主题 —— */}
        {phase.value === 'pick' && (
          <div class="tool-plain__panel">
            <Input
              value={nickname.value}
              placeholder="昵称（可选，会出现在报告称呼里）"
              maxlength={32}
              onChange={(e: { target: { value: string } }) => (nickname.value = e.target.value)}
            />
            <div class="tool-plain__divider" />
            <div class="unit-pane__grid">
              {THEMES.map((t) => (
                <button key={t.key} class="unit-pane__row" onClick={() => void startQuiz(t.key, t.name)}>
                  <span class="unit-pane__row-name">{t.name}</span>
                  <span class="unit-pane__row-value">{t.description}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* —— 阶段二：答题（逐题展示） —— */}
        {phase.value === 'questioning' && (
          <div class="tool-plain__panel">
            {resumeBanner.value && (
              <div class="ai-quiz-hint" role="status">已恢复上次未完成的测试，继续作答即可。</div>
            )}
            <Progress
              percent={Math.round((answeredCount.value / QUESTION_COUNT) * 100)}
              size="small"
              format={() => `${answeredCount.value}/${QUESTION_COUNT}`}
            />
            <div class="tool-plain__divider" />
            {currentQuestion.value ? (
              <div>
                <p class="quiz-result__question">{currentQuestion.value.question}</p>
                <div class="unit-pane__grid">
                  {currentQuestion.value.options.map((opt, i) => (
                    <button
                      key={i}
                      class="unit-pane__row"
                      onClick={() => void choose(i)}
                    >
                      <span class="unit-pane__row-name">{String.fromCharCode(65 + i)}</span>
                      <span class="unit-pane__row-value">{opt}</span>
                    </button>
                  ))}
                </div>
              </div>
            ) : nextLoading.value ? (
              <div class="ai-quiz-hint" role="status">AI 正在出题…</div>
            ) : (
              <div>
                <div class="transform-pane__error" role="alert">出题失败</div>
                <Button type="primary" size="small" onClick={() => void fetchNext()}>重试</Button>
              </div>
            )}
          </div>
        )}

        {/* —— 阶段三：分析中（含失败重试） —— */}
        {phase.value === 'analyzing' && (
          <div class="tool-plain__panel">
            <div class="ai-quiz-hint" role="status">答题完成，AI 正在生成你的专属分析报告（约 5~20 秒）…</div>
            {!analysis.value && answeredCount.value >= QUESTION_COUNT && (
              <Button size="small" onClick={retryAnalyze}>重新分析</Button>
            )}
          </div>
        )}

        {/* —— 阶段四：结果 —— */}
        {phase.value === 'result' && analysis.value && session.value && (
          <div class="tool-plain__panel">
            <h3 class="quiz-result__title">{analysis.value.title}</h3>
            <p class="quiz-result__theme">主题：{session.value.themeName}{session.value.nickname ? ` · ${session.value.nickname}` : ''}</p>
            <div class="tool-plain__divider" />
            {analysis.value.dimensions.map((d) => (
              <div key={d.name} class="quiz-result__dim">
                <div class="quiz-result__dim-head">
                  <span class="unit-pane__row-name">{d.name}</span>
                  <span class="unit-pane__row-value">{d.score}</span>
                </div>
                <Progress percent={d.score} size="small" showInfo={false} />
                <p class="quiz-result__comment">{d.comment}</p>
              </div>
            ))}
            <div class="tool-plain__divider" />
            <p class="quiz-result__summary">{analysis.value.summary}</p>
            <div class="tool-plain__divider" />
            <Button size="small" onClick={restart}>再测一次</Button>
          </div>
        )}
      </ToolPageShell>
    )
  }
})
