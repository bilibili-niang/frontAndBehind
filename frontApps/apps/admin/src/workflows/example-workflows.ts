import { sleep, FatalError } from 'workflow'

/**
 * 示例工作流：用户注册流程
 * 演示了 workflow 的基本用法，包括步骤定义、延迟执行和错误处理
 */
export async function handleUserSignup(email: string, username: string) {
  'use workflow'

  console.log(`开始用户注册流程: ${email}`)

  // 步骤 1: 创建用户
  const user = await createUser(email, username)
  
  // 步骤 2: 发送欢迎邮件
  await sendWelcomeEmail(user)
  
  // 延迟 5 秒 - 不消耗服务器资源
  await sleep('5s')
  
  // 步骤 3: 发送入职邮件
  await sendOnboardingEmail(user)

  return { userId: user.id, status: 'onboarded', email: user.email }
}

/**
 * 步骤：创建用户
 */
async function createUser(email: string, username: string) {
  'use step'

  console.log(`创建用户: ${email}, 用户名: ${username}`)

  // 验证邮箱格式
  if (!email.includes('@')) {
    throw new FatalError('无效的邮箱格式')
  }

  // 模拟数据库操作
  return {
    id: crypto.randomUUID(),
    email,
    username,
    createdAt: new Date().toISOString()
  }
}

/**
 * 步骤：发送欢迎邮件
 */
async function sendWelcomeEmail(user: { id: string; email: string; username: string }) {
  'use step'

  console.log(`发送欢迎邮件给用户: ${user.id} (${user.email})`)

  // 模拟可能失败的操作（30% 概率失败，会自动重试）
  if (Math.random() < 0.3) {
    throw new Error('邮件服务暂时不可用，正在重试...')
  }

  // 模拟发送邮件
  console.log(`欢迎邮件已发送至 ${user.email}`)
  return { success: true, sentAt: new Date().toISOString() }
}

/**
 * 步骤：发送入职邮件
 */
async function sendOnboardingEmail(user: { id: string; email: string; username: string }) {
  'use step'

  console.log(`发送入职邮件给用户: ${user.id} (${user.email})`)

  // 模拟发送邮件
  console.log(`入职邮件已发送至 ${user.email}`)
  return { success: true, sentAt: new Date().toISOString() }
}

/**
 * 示例工作流：数据处理流程
 * 演示了更复杂的工作流模式
 */
export async function processDataJob(dataId: string) {
  'use workflow'

  console.log(`开始数据处理任务: ${dataId}`)

  // 步骤 1: 获取数据
  const data = await fetchData(dataId)
  
  // 步骤 2: 处理数据
  const processedData = await transformData(data)
  
  // 步骤 3: 保存结果
  await saveResults(dataId, processedData)

  return { dataId, status: 'completed', processedAt: new Date().toISOString() }
}

async function fetchData(dataId: string) {
  'use step'
  console.log(`获取数据: ${dataId}`)
  // 模拟 API 调用
  await sleep('1s')
  return { id: dataId, rawContent: '示例数据内容', timestamp: Date.now() }
}

async function transformData(data: any) {
  'use step'
  console.log(`处理数据: ${data.id}`)
  // 模拟数据转换
  return { ...data, processed: true, transformedAt: new Date().toISOString() }
}

async function saveResults(dataId: string, results: any) {
  'use step'
  console.log(`保存结果: ${dataId}`)
  // 模拟数据库保存
  return { saved: true, dataId }
}
