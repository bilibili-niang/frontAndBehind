/**
 * openAiCompatibleStream SSE 解析单测（2026-10-19 S3）
 * 本地 http server 喂标准 SSE，覆盖：delta 逐块回调、跨 chunk 行缓冲、[DONE] 终止、注释行跳过、
 * 非 200 错误分类（401 → LlmFatalError）、流空报错
 */
import assert from 'node:assert/strict'
import test from 'node:test'
import http from 'node:http'
import { openAiCompatibleStream, LlmFatalError } from '../../../../apps/crossPlatformBackend/src/service/Llm/llmClient'

const startServer = (handler: (req: http.IncomingMessage, res: http.ServerResponse) => void): Promise<{ url: string; close: () => void }> =>
  new Promise(resolve => {
    const server = http.createServer(handler)
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address() as { port: number }
      resolve({ url: `http://127.0.0.1:${port}/v1/chat`, close: () => { server.closeAllConnections?.(); server.close() } })
    })
  })

const sse = (chunks: string[]) => (_req: http.IncomingMessage, res: http.ServerResponse) => {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  let i = 0
  const timer = setInterval(() => {
    if (i >= chunks.length) {
      clearInterval(timer)
      res.end()
      return
    }
    res.write(chunks[i++])
  }, 10)
}

test('SSE 解析：delta 顺序回调 + 跨 chunk 行缓冲 + [DONE] 终止 + 注释行跳过', async () => {
  const server = await startServer(sse([
    ': keep-alive\n\n',
    'data: {"choices":[{"delta":{"content":"秋"}}]}\n\n',
    'data: {"choices":[{"delta":{"content":"月"}}]}\ndata: {"choices":[{"delta":{"content":"明"}}]}\n\n', // 一 chunk 两行
    'data: {"choices":[{"delta":{"content":"明"}}]}\n\ndata: [DONE]\n'
  ]))
  const deltas: string[] = []
  const result = await openAiCompatibleStream('T', server.url, {}, { model: 'm' }, d => deltas.push(d))
  server.close()
  assert.equal(result.text, '秋月明明')
  assert.deepEqual(deltas, ['秋', '月', '明', '明'])
})

test('SSE 解析：usage 字段透传', async () => {
  const server = await startServer(sse([
    'data: {"choices":[{"delta":{"content":"hi"}}],"usage":{"total_tokens":9}}\n\n',
    'data: [DONE]\n\n'
  ]))
  const result = await openAiCompatibleStream('T', server.url, {}, { model: 'm' }, () => {})
  server.close()
  assert.deepEqual(result.usage, { total_tokens: 9 })
})

test('401 → LlmFatalError（不可重试分类）', async () => {
  const server = await startServer((_req, res) => {
    res.writeHead(401, { 'Content-Type': 'application/json' })
    res.end('{"error":{"message":"bad key"}}')
  })
  await assert.rejects(
    openAiCompatibleStream('T', server.url, {}, { model: 'm' }, () => {}),
    (e: unknown) => e instanceof LlmFatalError
  )
  server.close()
})

test('200 但空流 → 报「无文本内容」', async () => {
  const server = await startServer(sse(['data: [DONE]\n\n']))
  await assert.rejects(
    openAiCompatibleStream('T', server.url, {}, { model: 'm' }, () => {}),
    /无文本内容/
  )
  server.close()
})
