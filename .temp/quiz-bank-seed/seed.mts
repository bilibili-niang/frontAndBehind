/**
 * Quiz 题库种子生成（2026-10-28 题库化改造）
 *
 * 用 glm 分批生成四选一情境题入库 quiz_question_bank，目标每主题 334/334/332（总 1000）。
 * 断点续跑：每批结束数库内该主题已存量，达标即停。查重：题干完全一致即跳过不入库。
 * 跑法：cd backend/apps/crossPlatformBackend && npx tsx --tsconfig tsconfig.json P:/frontAndBehind/.temp/quiz-bank-seed/seed.mts
 * （需 dev 后端依赖；走 .env.development 的 GLM key 与生产库）
 */
import { createRequire } from 'node:module'

const require = createRequire('P:/frontAndBehind/backend/apps/crossPlatformBackend/package.json')
require('dotenv').config({ path: 'P:/frontAndBehind/backend/apps/crossPlatformBackend/.env.development' })
const APP = 'P:/frontAndBehind/backend/apps/crossPlatformBackend'
const { chat } = require(`${APP}/src/service/Llm/llmClient`)
const AiQuiz = require(`${APP}/src/schema/quiz/AiQuiz`)
const QuizQuestionBank = require(`${APP}/src/schema/quiz/QuizQuestionBank`).default
const dbModule = require(`${APP}/src/config/db`)

const THEMES = [
  { key: 'persona', target: 334, persona: '你是一位专业的性格测评出题官。题目为日常情境选择题，考察外向性、尽责性、开放性、宜人性、情绪稳定性等维度。' },
  { key: 'character', target: 334, persona: '你是一位人格原型测评出题官。题目以「遇到某情境你会怎么做」为主，用于把答题者映射到一种人格原型（如领导者/理想主义者/守护者/探索者等）。' },
  { key: 'love', target: 332, persona: '你是一位亲密关系测评出题官。题目围绕恋爱与亲密关系中的典型情境，考察依恋风格、表达方式、冲突处理。题目保持健康正向，不出涉及伤害性的内容。' }
]
const BATCH = 12
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

async function main() {
  // 初始化 DB 连接（复用 app 的 sequelize 配置）
  const db = dbModule.default ?? dbModule
  if (db.sequelize) await db.sequelize.authenticate()
  else if (db.initDatabase) await db.initDatabase()

  for (const theme of THEMES) {
    let have = await QuizQuestionBank.count({ where: { theme: theme.key } })
    console.log(`[${theme.key}] 现有 ${have}/${theme.target}`)
    let batch = 0
    while (have < theme.target) {
      batch++
      const need = Math.min(BATCH, theme.target - have)
      const prompt = `请出 ${need} 道四选一情境选择题。严格输出 JSON（无其他文字）：{"questions":[{"question":"题干","options":["A","B","C","D"]}]}。要求：题干 15~60 字、每题 4 个互斥选项（无"以上都是"类偷懒项）、覆盖不同维度与情境、风格多样不重复。`
      let ok = 0
      try {
        const { text } = await chat({
          provider: 'glm',
          system: `${theme.persona} ${prompt}`,
          user: `开始出题（第 ${batch} 批）。`,
          maxTokens: 5000
        })
        const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
        const raw = (fenced ? fenced[1] : text).trim()
        const start = raw.indexOf('{')
        let obj = null
        let end = raw.indexOf('}', start)
        while (end > start && !obj) {
          try {
            obj = JSON.parse(raw.slice(start, end + 1))
          } catch {
            end = raw.indexOf('}', end + 1)
          }
        }
        const list = Array.isArray(obj?.questions) ? obj.questions : []
        for (const q of list) {
          const options = Array.isArray(q.options) ? q.options.map((o) => String(o)).filter(Boolean) : []
          if (!q.question || options.length !== 4) continue
          const dup = await QuizQuestionBank.findOne({ where: { theme: theme.key, question: String(q.question) } })
          if (dup) continue
          await QuizQuestionBank.create({
            theme: theme.key,
            question: String(q.question),
            optionsJson: options.slice(0, 4),
            enabled: true
          })
          ok++
        }
        have = await QuizQuestionBank.count({ where: { theme: theme.key } })
        console.log(`[${theme.key}] 批${batch} 生成${list.length} 入库${ok} → 累计 ${have}/${theme.target}`)
      } catch (e) {
        console.log(`[${theme.key}] 批${batch} 失败: ${String(e?.message || e).slice(0, 120)}，8s 后继续`)
      }
      if (have < theme.target) await sleep(4000)
    }
  }
  const total = await QuizQuestionBank.count()
  console.log(`题库完成：总 ${total} 题`)
  process.exit(0)
}

main().catch((e) => {
  console.error('seed fatal:', e)
  process.exit(1)
})
