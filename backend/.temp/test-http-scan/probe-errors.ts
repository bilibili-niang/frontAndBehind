// 临时探测脚本：固定 koa-swagger-decorator 各错误形态的实际 HTTP 状态码——只读探测
import request from 'supertest'
import { buildApp, adminAuthHeaders } from '../../.test/crossPlatformBackend/helpers/http'
import { ensureTestEnv } from '../../.test/crossPlatformBackend/setup/test-env'

async function main() {
  await ensureTestEnv()
  const app = await buildApp()
  const admin = await adminAuthHeaders()

  const probes: Array<[string, Promise<{ status: number; body: unknown }>, string]> = [
    ['create 缺参(admin头)', request(app.callback()).post('/api/navigation/create').set(admin).send({}), ''],
    ['create 缺参(无token)', request(app.callback()).post('/api/navigation/create').send({}), ''],
    ['create 合参(无token)', request(app.callback()).post('/api/navigation/create').send({ name: 't14d_p', scene: 't14d_p_s' }), ''],
    ['detail 缺query', request(app.callback()).get('/api/navigation/detail'), ''],
    ['list 缺query(admin头)', request(app.callback()).get('/api/navigation/list').set(admin), ''],
    ['user/create 缺参(admin头)', request(app.callback()).post('/api/user/create').set(admin).send({}), ''],
    ['user/login 缺参', request(app.callback()).post('/api/user/login').send({}), '']
  ]
  for (const [name, p] of probes) {
    const res = await p
    const bodyText = JSON.stringify(res.body).slice(0, 200)
    console.log(`${name.padEnd(28)} → HTTP ${res.status}  body=${bodyText}`)
  }
  process.exit(0)
}
void main()
