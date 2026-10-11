/** 手动触发 telegramChannel job 一轮(在 app 目录下执行,env 由 dotenv CLI 注入,代理走 clash 7897) */
import process from 'node:process'
import seq from '@/config/db'
const { TelegramChannelJob } = await import('@/cron/jobs/telegramChannel.job')

const job = new TelegramChannelJob()
const result = await job.execute(
  { channels: 'Netdisk_Movies,Aliyun_4K_Movies' },
  { jobId: 'manual-test-run' } as any,
)
console.log('[result]', JSON.stringify(result, null, 2))
await (seq as any).sequelize?.close?.().catch(() => {})
process.exit(0)
