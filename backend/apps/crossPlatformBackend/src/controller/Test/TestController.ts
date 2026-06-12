import { body, responses, routeConfig } from 'koa-swagger-decorator'
import { info, warn } from '@/config/log4j'
import { ctxBody } from '@/utils'
import { ITestLogReq, TestLogReq, TestLogRes } from '@/controller/Test/type'
import { ParsedArgs, z } from 'koa-swagger-decorator'
import { Context } from 'koa'
import fs from 'fs'
import path from 'path'

class TestController {

  // 测试接口,写入log
  @routeConfig({
    method: 'post',
    path: '/test/writeToLog',
    summary: '写入log文件',
    tags: ['测试']
  })
  @body(TestLogReq)
  @responses(TestLogRes)
  async getTestLog(ctx: Context, args: ParsedArgs<ITestLogReq>) {

    // 获取目标参数
    const params = args.body

    if (params.info) {
      info(params.info)
    }

    if (params.warn) {
      warn(params.warn)
    }

    ctx.body = ctxBody({
      code: 200,
      success: true,
      msg: '写入log成功'
    })
    process.stdout.write('\x1Bc')
  }

  // 测试连接接口 - 打印请求内容并写入文件
  @routeConfig({
    method: 'post',
    path: '/test/connection',
    summary: '测试连接，打印请求内容',
    tags: ['测试']
  })
  async testConnection(ctx: Context) {
    const logContent = [
      `=== 收到测试连接请求 - ${new Date().toISOString()} ===`,
      `Method: ${ctx.method}`,
      `URL: ${ctx.url}`,
      `Headers: ${JSON.stringify(ctx.headers, null, 2)}`,
      `Body: ${JSON.stringify(ctx.request.body, null, 2)}`,
      `Query: ${JSON.stringify(ctx.query, null, 2)}`,
      `========================\n`
    ].join('\n')

    info(logContent)

    // 写入文件（追加模式）
    const logFilePath = path.join(__dirname, '../../../.log/test-connection.log')
    try {
      fs.appendFileSync(logFilePath, logContent, 'utf-8')
      info(`已追加写入日志文件: ${logFilePath}`)
    } catch (err) {
      warn('写入日志文件失败:', err)
    }

    ctx.body = ctxBody({
      code: 200,
      success: true,
      msg: '后端收到请求，已在控制台输出并写入文件',
      data: {
        method: ctx.method,
        url: ctx.url,
        headers: ctx.headers,
        body: ctx.request.body,
        query: ctx.query,
        logFile: logFilePath
      }
    })
  }
}

export default TestController