// 加密工具内核（W5 encryption / rsa / otp / password-strength 共用，纯函数/纯 WebCrypto）

// —— AES-GCM 对称加解密（WebCrypto：PBKDF2 派生 + AES-GCM，随机盐与 IV）—— //

const encoder = new TextEncoder()
const decoder = new TextDecoder()

async function deriveAesKey(password: string, salt: Uint8Array): Promise<CryptoKey> {
  const baseKey = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey'])
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt: salt as BufferSource, iterations: 100_000, hash: 'SHA-256' },
    baseKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  )
}

const toBase64 = (bytes: Uint8Array): string => {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 1) binary += String.fromCharCode(bytes[i])
  return btoa(binary)
}
const fromBase64 = (text: string): Uint8Array => {
  const binary = atob(text)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i)
  return bytes
}

/** 加密输出格式：v1.<salt>.<iv>.<密文>（均 base64，自包含可解密） */
export async function aesEncrypt(plaintext: string, password: string): Promise<string> {
  if (!plaintext) throw new Error('请输入明文')
  if (!password) throw new Error('请输入密钥')
  const salt = crypto.getRandomValues(new Uint8Array(16))
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const key = await deriveAesKey(password, salt)
  const cipher = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, encoder.encode(plaintext))
  )
  return `v1.${toBase64(salt)}.${toBase64(iv)}.${toBase64(cipher)}`
}

export async function aesDecrypt(payload: string, password: string): Promise<string> {
  const parts = payload.trim().split('.')
  if (parts.length !== 4 || parts[0] !== 'v1') throw new Error('密文格式不符（应为 v1.salt.iv.cipher）')
  if (!password) throw new Error('请输入密钥')
  const salt = fromBase64(parts[1])
  const iv = fromBase64(parts[2])
  const cipher = fromBase64(parts[3])
  const key = await deriveAesKey(password, salt)
  try {
    const plain = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: iv as BufferSource }, key, cipher as BufferSource)
    return decoder.decode(plain)
  } catch {
    throw new Error('解密失败：密钥错误或密文损坏')
  }
}

// —— RSA 密钥对（WebCrypto 生成 + PEM 导出）—— //

const pemWrap = (label: string, der: Uint8Array): string =>
  `-----BEGIN ${label}-----\n${toBase64(der).replace(/(.{64})/g, '$1\n')}\n-----END ${label}-----`

export interface RsaKeyPair {
  publicKeyPem: string
  privateKeyPem: string
  bits: number
}

export async function generateRsaKeyPair(bits: 2048 | 3072 | 4096): Promise<RsaKeyPair> {
  const pair = await crypto.subtle.generateKey(
    { name: 'RSA-OAEP', modulusLength: bits, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['encrypt', 'decrypt']
  )
  const spki = new Uint8Array(await crypto.subtle.exportKey('spki', pair.publicKey))
  const pkcs8 = new Uint8Array(await crypto.subtle.exportKey('pkcs8', pair.privateKey))
  return {
    publicKeyPem: pemWrap('PUBLIC KEY', spki),
    privateKeyPem: pemWrap('PRIVATE KEY', pkcs8),
    bits
  }
}

// —— TOTP（RFC 6238；HMAC-SHA1/256/512 + base32 密钥）—— //

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Decode(input: string): Uint8Array {
  const clean = input.toUpperCase().replace(/[=\s-]/g, '')
  let bits = 0
  let value = 0
  const out: number[] = []
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch)
    if (idx === -1) throw new Error(`非法 base32 字符：${ch}`)
    value = (value << 5) | idx
    bits += 5
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 0xff)
      bits -= 8
    }
  }
  return new Uint8Array(out)
}

async function hmacDigest(algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512', key: Uint8Array, message: Uint8Array): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey('raw', key as BufferSource, { name: 'HMAC', hash: algorithm }, false, ['sign'])
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, message as BufferSource))
}

export interface TotpParams {
  secret: string
  digits: 6 | 8
  period: number
  algorithm: 'SHA-1' | 'SHA-256' | 'SHA-512'
  /** 计数用的时刻（默认当前） */
  at?: number
}

export async function generateTotp(params: TotpParams): Promise<{ code: string; secondsRemaining: number; counter: number }> {
  const counter = Math.floor((params.at ?? Date.now()) / 1000 / params.period)
  const keyBytes = base32Decode(params.secret)
  const counterBytes = new Uint8Array(8)
  let rest = counter
  for (let i = 7; i >= 0; i -= 1) {
    counterBytes[i] = rest & 0xff
    rest = Math.floor(rest / 256)
  }
  const digest = await hmacDigest(params.algorithm, keyBytes, counterBytes)
  const offset = digest[digest.length - 1] & 0x0f
  const binary =
    ((digest[offset] & 0x7f) << 24) |
    ((digest[offset + 1] & 0xff) << 16) |
    ((digest[offset + 2] & 0xff) << 8) |
    (digest[offset + 3] & 0xff)
  const code = String(binary % 10 ** params.digits).padStart(params.digits, '0')
  const secondsRemaining = params.period - (Math.floor((params.at ?? Date.now()) / 1000) % params.period)
  return { code, secondsRemaining, counter }
}

// —— 密码强度（熵估算 + 常见弱模式，纯前端零重库）—— //

const COMMON_PASSWORDS = new Set([
  '123456', 'password', '123456789', '12345678', '12345', 'qwerty', 'abc123', 'football',
  'monkey', 'letmein', '111111', 'iloveyou', 'admin', 'welcome', 'root', 'passw0rd',
  'qazwsx', '1q2w3e4r', '666666', '888888', 'a123456', '123123', 'woaini', 'taobao'
])

const KEYBOARD_ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm', '1234567890']

export interface PasswordStrength {
  /** 0~4 */
  score: 0 | 1 | 2 | 3 | 4
  entropyBits: number
  label: string
  issues: string[]
}

export function analyzePasswordStrength(password: string): PasswordStrength {
  const issues: string[] = []
  if (!password) return { score: 0, entropyBits: 0, label: '未输入', issues: ['请输入密码'] }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) issues.push('常见弱密码')
  if (password.length < 8) issues.push('长度不足 8 位')
  if (/^\d+$/.test(password)) issues.push('纯数字')
  if (/^[a-z]+$/.test(password)) issues.push('纯小写字母')
  if (/(.)\1{2,}/.test(password)) issues.push('含连续重复字符')
  if (KEYBOARD_ROWS.some((row) => password.toLowerCase().includes(row.slice(0, 4)) || password.toLowerCase().includes(row.slice(-4)))) {
    issues.push('含键盘序列')
  }
  if (/(19|20)\d{2}/.test(password)) issues.push('含年份')

  // 字符集熵
  let pool = 0
  if (/[a-z]/.test(password)) pool += 26
  if (/[A-Z]/.test(password)) pool += 26
  if (/\d/.test(password)) pool += 10
  if (/[^a-zA-Z0-9]/.test(password)) pool += 32
  const entropyBits = Math.round(password.length * Math.log2(Math.max(pool, 2)))

  let score: PasswordStrength['score']
  if (COMMON_PASSWORDS.has(password.toLowerCase()) || entropyBits < 28) score = 0
  else if (entropyBits < 40) score = 1
  else if (entropyBits < 60) score = 2
  else if (entropyBits < 80) score = 3
  else score = 4
  if (issues.length >= 3 && score > 1) score = (score - 1) as PasswordStrength['score']

  const labels = ['很弱', '弱', '一般', '强', '很强']
  return { score, entropyBits, label: labels[score], issues }
}

/** 生成强密码（大小写+数字+符号，crypto 随机拒绝采样） */
export function generateStrongPassword(length = 16): string {
  const alphabet = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789!@#$%^&*-_+='
  const max = 256 - (256 % alphabet.length)
  let result = ''
  while (result.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(length))
    for (const b of bytes) {
      if (result.length >= length) break
      if (b < max) result += alphabet[b % alphabet.length]
    }
  }
  return result
}
