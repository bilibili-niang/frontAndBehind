// 单测 existsSync 分支
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
const p = fileURLToPath('file:///R:/frontAndBehind/backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService')
console.log('exists:', existsSync(p), 'p:', p, 'fileRe:', /\.[a-z]+$/i.test(p))
