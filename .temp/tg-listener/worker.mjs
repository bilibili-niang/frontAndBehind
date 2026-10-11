/**
 * Telegram 频道监听 worker(长期形态)
 *
 * 授权:首次运行生成 TG 登录码(t.me/login?token=...)用手机 Telegram 点开/扫码确认一次,
 *       之后 gramjs session 持久化到 session.json,长期免登录。
 * 网络:MTProto 经本机 clash 混合端口 7897(socks5)出墙
 * 监听:@Netdisk_Movies 与「阿里、夸克、百度网盘4K影视资源」两频道新消息
 * 输出:结构化解析打印 + 追加写入 messages.jsonl
 */
import { TelegramClient, Api } from 'telegram'
import { StringSession } from 'telegram/sessions/index.js'
import { NewMessage } from 'telegram/events/index.js'
import fs from 'node:fs'
import qrcode from 'qrcode-terminal'

const SESSION_FILE = new URL('./session.json', import.meta.url)
const API_ID = 6 // Telegram Desktop 官方开源凭据
const API_HASH = 'eb06d4abfb49dc3eeb1aeb98ae0f581e'
const TARGET_NAMES = ['海外影视资源频道', '4K影视资源']

function loadSessionStr() {
  try {
    return JSON.parse(fs.readFileSync(SESSION_FILE, 'utf-8')).gramjsSession || ''
  } catch { return '' }
}
function saveSessionStr(str) {
  fs.writeFileSync(SESSION_FILE, JSON.stringify({ gramjsSession: str }, null, 2))
}

const client = new TelegramClient(new StringSession(loadSessionStr()), API_ID, API_HASH, {
  connectionRetries: 5,
  useWSS: false,
  proxy: { socksType: 5, ip: '127.0.0.1', port: 7897 },
})

/** 消息结构化解析 */
function parseMessage(text) {
  if (!text) return null
  const name = text.match(/名称[：:]\s*(.+?)(?:\n|$)/)?.[1] ?? null
  const links = [...text.matchAll(/(阿里|夸克|百度|迅雷|天翼|UC)[：:]?\s*(https?:\/\/\S+)/g)].map((m) => ({
    platform: m[1],
    url: m[2],
  }))
  const code = text.match(/(?:提取码|密码|访问码)[：:]\s*([a-zA-Z0-9]{4})/)?.[1] ?? null
  if (!links.length && !name) return null
  return { name, links, code }
}

/** QR 授权流程:exportLoginToken → 打印 t.me/login 链接与终端二维码 → 轮询至确认 */
async function qrLogin() {
  console.log('[auth] 无有效会话,启动 QR 授权:请用手机 Telegram 扫下方二维码(或直接点链接)确认登录')
  let isDone = false
  let attempts = 0
  while (!isDone && attempts < 200) {
    attempts++
    if (attempts % 30 === 0) console.log('[auth] 已等待 %d 秒,二维码自动刷新中...', attempts * 3)
    const result = await client.invoke(new Api.auth.ExportLoginToken({
      apiId: API_ID,
      apiHash: API_HASH,
      exceptIds: [],
    }))
    // ESM/CJS 双实例下 instanceof 不可靠,用 TL className 判断
    const cls = result.className
    if (cls === 'auth.loginTokenSuccess' || result.authorization) {
      isDone = true
      break
    }
    if (cls === 'auth.loginTokenWaitOtherDevice') {
      await new Promise((r) => setTimeout(r, 2000))
      continue
    }
    if (cls === 'auth.loginTokenMigrateTo') {
      await new Promise((r) => setTimeout(r, 1000))
      continue
    }
    const token = result.token // ExportedLoginToken.token
    const url = `https://t.me/login?token=${Buffer.from(token).toString('base64url')}`
    if (attempts === 1) {
      console.log('\n登录链接(手机 Telegram 点开即可):\n' + url + '\n')
      qrcode.generate(url, { small: true })
    }
    await new Promise((r) => setTimeout(r, 3000))
  }
  if (!isDone) throw new Error('QR 授权超时')
  // 会话此刻已授权,持久化
  saveSessionStr(client.session.save())
  console.log('[auth] 授权完成,session 已持久化')
}

async function main() {
  await client.connect()
  let authorized = false
  try {
    authorized = Boolean(await client.getMe())
  } catch { authorized = false }

  if (!authorized) {
    // 未授权:断开重连后走 QR(exportLoginToken 需未授权连接或已断开状态均可发起)
    client.session.setAuthKey?.(undefined)
    await client.connect()
    await qrLogin()
    const me = await client.getMe()
    console.log('[auth] 登录为:%s (%s)', me.username ?? me.firstName, me.id)
  } else {
    const me = await client.getMe()
    console.log('[auth] 会话有效:%s (%s)', me.username ?? me.firstName, me.id)
  }

  // 解析目标频道 ID
  const targets = []
  for await (const dialog of client.iterDialogs()) {
    const name = dialog.name ?? ''
    if (TARGET_NAMES.some((t) => name.includes(t))) {
      targets.push({ id: dialog.entity?.id?.toString() ?? dialog.id.toString(), name })
    }
  }
  console.log('[tg] 目标频道(%d/%d):%s', targets.length, TARGET_NAMES.length,
    targets.map((t) => `${t.name}(${t.id})`).join(' , '))
  const targetIds = new Set(targets.map((t) => t.id))

  // 历史拉取自测:证明读取+解析链路可用(监听实时事件则看后续新消息)
  for (const t of targets) {
    try {
      const entity = t.id.startsWith('100')
        ? new Api.PeerChannel({ channelId: BigInt(t.id.slice(3)) })
        : undefined
      if (!entity) continue
      const msgs = await client.getMessages(entity, { limit: 2 })
      for (const m of msgs) {
        const p = parseMessage(m.message ?? '')
        if (p) console.log('[自测] %s | %s | 链接 %s | 码 %s',
          t.name.slice(0, 14), p.name?.slice(0, 30),
          p.links.map((l) => l.platform).join('/'), p.code ?? '-')
      }
    } catch (e) { console.log('[自测] %s 拉取失败: %s', t.name.slice(0, 14), String(e?.message ?? e).slice(0, 60)) }
  }

  client.addEventHandler(async (event) => {
    const msg = event.message
    if (!msg?.message) return
    const channelId = msg.peerId?.channelId?.toString()
    const fullId = channelId ? '100' + channelId : null
    if (!targetIds.has(fullId) && !targetIds.has(channelId)) return
    const parsed = parseMessage(msg.message)
    const record = {
      channel: targets.find((t) => t.id === fullId || t.id === channelId)?.name ?? fullId,
      messageId: msg.id,
      date: new Date(msg.date * 1000).toISOString(),
      text: msg.message,
      parsed,
    }
    console.log('\n[tg] 新消息 @%s\n  名称: %s\n  链接: %s\n  提取码: %s',
      record.channel, parsed?.name ?? '(未匹配)',
      parsed?.links.map((l) => `${l.platform} ${l.url}`).join(' ; ') ?? '-', parsed?.code ?? '-')
    fs.appendFileSync(new URL('./messages.jsonl', import.meta.url), JSON.stringify(record) + '\n')
  }, new NewMessage({}))

  console.log('[tg] 监听已启动,Ctrl+C 退出')
}

main().catch((e) => { console.error('[tg] 启动失败:', e.message); process.exit(1) })
