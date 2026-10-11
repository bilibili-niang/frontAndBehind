import process from 'node:process'
import seq from '@/config/db'
console.log('[1] config/db 加载成功')
const { TelegramChannelJob } = await import('@/cron/jobs/telegramChannel.job')
console.log('[2] job 加载成功')
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
