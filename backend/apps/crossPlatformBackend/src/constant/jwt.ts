// 优先读取环境变量 JWT_SECRET；未配置时回退默认值并告警（回退密钥随源码公开，可被伪造 token，生产必须配置）
export const salt = process.env.JWT_SECRET || 'secret'
// 允许通过环境变量配置 token 过期时间，默认 48h
export const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '48h'

if (!process.env.JWT_SECRET) {
  // nextTick 推迟到应用启动日志可见时机，避免 import 期输出被日志初始化吞掉
  process.nextTick(() => {
    console.warn('[Security] 未配置 JWT_SECRET，正在使用源码内置默认密钥，任何知道源码的人都可以伪造登录态。生产环境必须在 .env 中配置强随机密钥。')
  })
}
