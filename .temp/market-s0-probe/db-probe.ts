import seq from '../../backend/apps/crossPlatformBackend/src/config/db'

seq
  .authenticate()
  .then(() => {
    console.log('DB_OK')
    process.exit(0)
  })
  .catch((e: unknown) => {
    console.log('DB_FAIL:', String(e).slice(0, 300))
    process.exit(0)
  })
