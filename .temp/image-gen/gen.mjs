#!/usr/bin/env node
/**
 * image_gen —— ZCode 本地生图工具(替代 OpenAI 生态的内置 image_gen)
 *
 * 用法:
 *   node gen.mjs --prompt "提示词" --output out.png [--size 1280x800] [--model cogview-4-250304]
 *
 * 模型(智谱 open.bigmodel.cn):
 *   cogview-4-250304  默认,质量最好
 *   cogview-3-flash   免费档,仅 1024x1024,用于冒烟测试
 *
 * Key 解析顺序:
 *   1. --key 参数
 *   2. 环境变量 BIGMODEL_API_KEY / ZAI_API_KEY
 *   3. 自动读取 ~/.zcode/v2/config.json 里 bigmodel-coding-plan provider 的 apiKey(仅本机,不落仓库)
 *
 * 输出:生成图 URL 会被下载保存到 --output 指定路径,并把 URL 打到 stdout。
 */

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { dirname, resolve as resolvePath } from 'node:path'
import { homedir } from 'node:os'

const args = process.argv.slice(2)
const arg = (name, fallback) => {
  const i = args.indexOf(`--${name}`)
  return i > -1 && args[i + 1] ? args[i + 1] : fallback
}

const prompt = arg('prompt')
let output = arg('output')
const size = arg('size', '1280x800')
const model = arg('model', 'cogview-4-250304')
const baseUrl = arg('base-url', process.env.BIGMODEL_BASE_URL || 'https://open.bigmodel.cn/api/paas/v4')

if (!prompt || !output) {
  console.error('用法: node gen.mjs --prompt "提示词" --output out.png [--size 1280x800] [--model cogview-4-250304]')
  process.exit(1)
}
output = resolvePath(output)

function resolveKey() {
  const explicit = arg('key') || process.env.BIGMODEL_API_KEY || process.env.ZAI_API_KEY
  if (explicit) return explicit
  // 兜底:复用 ZCode CLI 已配置的 BigModel provider key(仅本机读取)
  const configPath = resolvePath(homedir(), '.zcode/v2/config.json')
  try {
    const config = JSON.parse(readFileSync(configPath, 'utf8'))
    const key = config?.provider?.['builtin:bigmodel-coding-plan']?.options?.apiKey
    if (key) return key
  } catch { /* ignore */ }
  return null
}

const apiKey = resolveKey()
if (!apiKey) {
  console.error('未找到 API key:请设置 BIGMODEL_API_KEY,或在 ~/.zcode/v2/config.json 配置 bigmodel provider')
  process.exit(2)
}

async function generate() {
  const res = await fetch(`${baseUrl}/images/generations`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({ model, prompt, size }),
  })
  const text = await res.text()
  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${text.slice(0, 500)}`)
  }
  let body
  try { body = JSON.parse(text) } catch { throw new Error(`响应非 JSON: ${text.slice(0, 300)}`) }
  const url = body?.data?.[0]?.url
  if (!url) throw new Error(`响应缺 data[0].url: ${text.slice(0, 300)}`)
  return url
}

async function download(url) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(`下载失败 HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  mkdirSync(dirname(output), { recursive: true })
  writeFileSync(output, buf)
  return buf.length
}

try {
  const url = await generate()
  const bytes = await download(url)
  console.log(`OK ${output} (${(bytes / 1024).toFixed(0)} KB)\nURL: ${url}`)
} catch (err) {
  console.error(`FAILED: ${err.message}`)
  process.exit(3)
}
