import { createRequire } from 'node:module'
import path from 'node:path'
const req = createRequire(path.resolve(process.cwd(), 'package.json'))
const dotenv = req('dotenv'); dotenv.config({ path: '.env.development' })
process.env.AI_REVIEW_PROVIDER = 'm3'
const { pingGateway } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/AiReviewService/llmClient.js')
try { await pingGateway(); console.log('m3 通道 OK') } catch (e) { console.log('m3 通道不可达:', String(e?.message || e).slice(0, 150)) }
process.exit(0)
