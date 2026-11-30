/** 通过项目 llmClient 适配器真实调用 MiMo Token Plan，验证接入可用（走 DB 默认 provider） */
import '../../backend/apps/crossPlatformBackend/src/config/db'
// llmClient 必须在 db 之后加载，确保 CronConfig 模型已注册到 Sequelize 实例
const { chat } = await import('../../backend/apps/crossPlatformBackend/src/service/Llm/llmClient')

async function main() {
  await new Promise((r) => setTimeout(r, 1000))
  const result = await chat({ system: '你是一个测试助手。', user: '只回复两个字：通过', maxTokens: 64 })
  console.log('text:', result.text)
  console.log('usage:', JSON.stringify(result.usage))
}

main().catch((e) => { console.error('ERR', e.message); process.exit(1) })
