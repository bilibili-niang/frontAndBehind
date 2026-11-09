import seq from '../../backend/apps/crossPlatformBackend/src/config/db'
import CronConfigRepository from '../../backend/apps/crossPlatformBackend/src/repository/CronConfigRepository'

new CronConfigRepository()
  .getJson('market_subscription')
  .then(async v => {
    console.log('KV:', JSON.stringify(v).slice(0, 500))
    await seq.close()
  })
  .catch((e: unknown) => {
    console.log('ERR:', e instanceof Error ? e.message : e)
    process.exit(1)
  })
