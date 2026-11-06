// 临时探测：DB 不可达时 buildApp 链路行为——绕过 ensureTestEnv 直接动态 import src/app/index
async function main() {
  try {
    const appModule = await import('../../apps/crossPlatformBackend/src/app/index')
    const app = appModule.default
    const request = (await import('supertest')).default
    const probes: Array<[string, string]> = [
      ['GET', '/api/defaultAvatar.png'],
      ['GET', '/api/robots.txt'],
      ['GET', '/api/health'],
      ['GET', '/api/user/list'], // 无 token 401 分支（jwtMust 本地验签不触库？验证）
      ['POST', '/api/user/login']
    ]
    for (const [method, p] of probes) {
      try {
        const res = await (request(app.callback()) as any)[method.toLowerCase()](p).set('Accept', 'application/json')
        console.log(`${method} ${p} → ${res.status}`)
      } catch (e) {
        console.log(`${method} ${p} → ERROR ${(e as Error).message.slice(0, 80)}`)
      }
    }
  } catch (e) {
    console.log(`app import 失败: ${(e as Error).message.slice(0, 200)}`)
  }
  process.exit(0)
}
void main()
