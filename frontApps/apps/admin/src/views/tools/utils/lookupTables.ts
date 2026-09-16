// 查询类内核（W5 iban / phone / mac-lookup 共用，纯函数）

// —— IBAN（ISO 13616：格式 + mod-97 校验）—— //

/** 国家代码 → 总长度与格式提示（主流国家） */
const IBAN_LENGTHS: Record<string, { length: number; hint: string }> = {
  AD: { length: 24, hint: '安道尔' }, AE: { length: 23, hint: '阿联酋' }, AL: { length: 28, hint: '阿尔巴尼亚' },
  AT: { length: 20, hint: '奥地利' }, AU: { length: 0, hint: '澳大利亚不用 IBAN' },
  BA: { length: 20, hint: '波黑' }, BE: { length: 16, hint: '比利时' }, BG: { length: 22, hint: '保加利亚' },
  BR: { length: 29, hint: '巴西' }, CH: { length: 21, hint: '瑞士' }, CY: { length: 28, hint: '塞浦路斯' },
  CZ: { length: 24, hint: '捷克' }, DE: { length: 22, hint: '德国' }, DK: { length: 18, hint: '丹麦' },
  EE: { length: 20, hint: '爱沙尼亚' }, ES: { length: 24, hint: '西班牙' }, FI: { length: 18, hint: '芬兰' },
  FR: { length: 27, hint: '法国' }, GB: { length: 22, hint: '英国' }, GE: { length: 22, hint: '格鲁吉亚' },
  GR: { length: 27, hint: '希腊' }, HR: { length: 21, hint: '克罗地亚' }, HU: { length: 28, hint: '匈牙利' },
  IE: { length: 22, hint: '爱尔兰' }, IL: { length: 23, hint: '以色列' }, IS: { length: 26, hint: '冰岛' },
  IT: { length: 27, hint: '意大利' }, JO: { length: 30, hint: '约旦' }, KW: { length: 30, hint: '科威特' },
  KZ: { length: 20, hint: '哈萨克斯坦' }, LB: { length: 28, hint: '黎巴嫩' }, LI: { length: 21, hint: '列支敦士登' },
  LT: { length: 20, hint: '立陶宛' }, LU: { length: 20, hint: '卢森堡' }, LV: { length: 21, hint: '拉脱维亚' },
  MC: { length: 27, hint: '摩纳哥' }, MD: { length: 24, hint: '摩尔多瓦' }, ME: { length: 22, hint: '黑山' },
  MK: { length: 19, hint: '北马其顿' }, MT: { length: 31, hint: '马耳他' }, MU: { length: 30, hint: '毛里求斯' },
  NL: { length: 18, hint: '荷兰' }, NO: { length: 15, hint: '挪威' }, PK: { length: 24, hint: '巴基斯坦' },
  PL: { length: 28, hint: '波兰' }, PT: { length: 25, hint: '葡萄牙' }, QA: { length: 29, hint: '卡塔尔' },
  RO: { length: 24, hint: '罗马尼亚' }, RS: { length: 22, hint: '塞尔维亚' }, SA: { length: 24, hint: '沙特' },
  SE: { length: 24, hint: '瑞典' }, SI: { length: 19, hint: '斯洛文尼亚' }, SK: { length: 24, hint: '斯洛伐克' },
  SM: { length: 27, hint: '圣马力诺' }, TN: { length: 24, hint: '突尼斯' }, TR: { length: 26, hint: '土耳其' },
  UA: { length: 29, hint: '乌克兰' }, VA: { length: 22, hint: '梵蒂冈' }
}

export interface IbanResult {
  valid: boolean
  formatted: string
  countryCode: string
  countryName: string
  checkDigits: string
  /** 长度是否符合该国规范 */
  lengthOk: boolean
  mod97Ok: boolean
  issues: string[]
}

/** IBAN 校验与格式化（每 4 字符空格分组展示） */
export function validateIban(input: string): IbanResult {
  const compact = input.replace(/\s+/g, '').toUpperCase()
  const issues: string[] = []
  const countryCode = compact.slice(0, 2)

  const spec = IBAN_LENGTHS[countryCode]
  const lengthOk = spec ? compact.length === spec.length : false
  const mod97Ok = (() => {
    if (compact.length < 5 || !/^[A-Z]{2}\d{2}[A-Z0-9]+$/.test(compact)) return false
    const rearranged = compact.slice(4) + compact.slice(0, 4)
    const numeric = [...rearranged]
      .map((ch) => (/[A-Z]/.test(ch) ? String(ch.charCodeAt(0) - 55) : ch))
      .join('')
    // 大数 mod 97（分段取余）
    let rest = 0
    for (const digit of numeric) {
      rest = (rest * 10 + Number(digit)) % 97
    }
    return rest === 1
  })()

  if (!/^[A-Z]{2}/.test(compact)) issues.push('开头需为两位国家代码')
  else if (!spec) issues.push(`未收录的国家代码 ${countryCode}`)
  else if (!lengthOk) issues.push(`${spec.hint} IBAN 应为 ${spec.length} 位（当前 ${compact.length} 位）`)
  if (!mod97Ok) issues.push('mod-97 校验未通过（校验位或账号有误）')

  const formatted = compact.replace(/(.{4})/g, '$1 ').trim()
  return {
    valid: issues.length === 0,
    formatted,
    countryCode,
    countryName: spec?.hint ?? '未知',
    checkDigits: compact.slice(2, 4),
    lengthOk,
    mod97Ok,
    issues
  }
}

// —— 电话号码解析（简化版：格式识别 + 中国号段运营商；非 libphonenumber 全量）—— //

export interface PhoneResult {
  /** E.164（+国家码.号码） */
  e164: string
  countryCallingCode: string
  countryName: string
  nationalNumber: string
  carrier: string
  formattedNational: string
  possible: boolean
  issues: string[]
}

const CALLING_CODES: { code: string; name: string; length: number }[] = [
  { code: '86', name: '中国', length: 11 },
  { code: '852', name: '中国香港', length: 8 },
  { code: '853', name: '中国澳门', length: 8 },
  { code: '886', name: '中国台湾', length: 9 },
  { code: '1', name: '美国/加拿大', length: 10 },
  { code: '44', name: '英国', length: 10 },
  { code: '81', name: '日本', length: 10 },
  { code: '82', name: '韩国', length: 10 },
  { code: '49', name: '德国', length: 10 },
  { code: '33', name: '法国', length: 9 },
  { code: '61', name: '澳大利亚', length: 9 },
  { code: '65', name: '新加坡', length: 8 },
  { code: '60', name: '马来西亚', length: 9 },
  { code: '66', name: '泰国', length: 9 },
  { code: '91', name: '印度', length: 10 },
  { code: '7', name: '俄罗斯/哈萨克斯坦', length: 10 }
]

/** 中国号段 → 运营商（传统号段近似；携号转网后仅作参考） */
function chineseCarrier(national: string): string {
  if (!/^1\d{10}$/.test(national)) return ''
  if (/^1(3[4-9]|5[0-2]|8[2-4]|9[5-9])/.test(national)) return '中国移动（参考）'
  if (/^1(3[0-2]|4[5-9]|5[5-6]|7[3-6]|8[5-6]|9[1-4]|6[6-7])/.test(national)) return '中国联通（参考）'
  if (/^1(33|49|53|7[0-2]|8[01]|9[0])/.test(national)) return '中国电信（参考）'
  return '未知号段'
}

export function parsePhone(input: string): PhoneResult {
  const digits = input.replace(/[^\d+]/g, '')
  const issues: string[] = []
  let rest = digits
  let countryCallingCode = '86'
  let countryName = '中国'

  if (digits.startsWith('+')) {
    rest = digits.slice(1)
    const matched = CALLING_CODES.find((c) => rest.startsWith(c.code))
    if (!matched) {
      issues.push('未识别的国家区号')
    } else {
      countryCallingCode = matched.code
      countryName = matched.name
      rest = rest.slice(matched.code.length)
    }
  } else if (digits.startsWith('00')) {
    rest = digits.slice(2)
    const matched = CALLING_CODES.find((c) => rest.startsWith(c.code))
    if (matched) {
      countryCallingCode = matched.code
      countryName = matched.name
      rest = rest.slice(matched.code.length)
    }
  }

  const nationalNumber = rest
  const spec = CALLING_CODES.find((c) => c.code === countryCallingCode)
  const possible = /^0*[1-9]\d{5,12}$/.test(nationalNumber) && (!spec || nationalNumber.length === spec.length)
  if (!possible) issues.push(spec ? `${countryName}号码应为 ${spec.length} 位（当前 ${nationalNumber.length} 位）` : '号码位数可疑')

  const formattedNational = countryCallingCode === '86' && nationalNumber.length === 11
    ? `${nationalNumber.slice(0, 3)} ${nationalNumber.slice(3, 7)} ${nationalNumber.slice(7)}`
    : nationalNumber.replace(/(\d{3})(?=\d)/g, '$1 ').trim()

  return {
    e164: `+${countryCallingCode} ${nationalNumber}`,
    countryCallingCode: `+${countryCallingCode}`,
    countryName,
    nationalNumber,
    carrier: countryCallingCode === '86' ? chineseCarrier(nationalNumber) : '',
    formattedNational,
    possible,
    issues
  }
}

// —— MAC OUI 厂商查询（精选常见前缀；完整库见 IEEE 官方数据）—— //

const OUI_TABLE: Record<string, string> = {
  '00:00:0C': 'Cisco Systems, Inc',
  '00:1A:A1': 'Cisco Systems, Inc',
  '00:23:04': 'Cisco Systems, Inc',
  '00:50:56': 'VMware, Inc',
  '00:0C:29': 'VMware, Inc',
  '00:05:69': 'VMware, Inc',
  '00:1C:14': 'VMware, Inc',
  '00:1B:21': 'Intel Corporate',
  '00:1D:E0': 'Intel Corporate',
  '3C:97:0E': 'Intel Corporate',
  'A4:34:D9': 'Intel Corporate',
  '00:03:93': 'Apple, Inc',
  '00:05:02': 'Apple, Inc',
  'AC:DE:48': 'Apple, Inc',
  'F0:18:98': 'Apple, Inc',
  '14:99:E2': 'Apple, Inc',
  '28:6A:BA': 'Apple, Inc',
  '3C:15:C2': 'Apple, Inc',
  'A4:5E:60': 'Apple, Inc',
  'D8:96:95': 'Apple, Inc',
  '00:23:CD': 'Dell Inc.',
  'F8:DB:88': 'Dell Inc.',
  '18:03:73': 'Dell Inc.',
  '00:1E:C9': 'Dell Inc.',
  '00:0D:87': 'Quanta Computer（代工）',
  '00:24:E8': 'Quanta Computer（代工）',
  '54:BF:64': 'Quanta Computer（代工）',
  '00:0B:97': 'Foxconn / Hon Hai（代工）',
  '4C:CC:6A': 'Foxconn / Hon Hai（代工）',
  '8C:16:45': 'Foxconn / Hon Hai（代工）',
  '00:1F:1F': 'HUAWEI TECHNOLOGIES CO.,LTD',
  '28:6E:D4': 'Huawei Device Co., Ltd.',
  '54:25:EA': 'Huawei Device Co., Ltd.',
  '78:1D:BA': 'Huawei Device Co., Ltd.',
  '84:46:FE': 'Huawei Device Co., Ltd.',
  'C8:64:C7': 'Huawei Device Co., Ltd.',
  '00:09:5B': 'Xiaomi Communications Ltd',
  '64:09:80': 'Xiaomi Communications Ltd',
  '8C:BE:BE': 'Xiaomi Communications Ltd',
  '98:FA:E3': 'Xiaomi Communications Ltd',
  'F8:A4:5F': 'Xiaomi Communications Ltd',
  '28:6C:07': 'TP-Link Systems Inc.',
  '50:C7:BF': 'TP-Link Systems Inc.',
  'A4:2B:B0': 'TP-Link Systems Inc.',
  'D8:07:B6': 'TP-Link Systems Inc.',
  '14:CC:20': 'TP-Link Systems Inc.',
  'C8:3A:35': 'TP-Link Systems Inc.',
  '00:1D:7E': 'ASUSTek COMPUTER INC.',
  '08:60:6E': 'ASUSTek COMPUTER INC.',
  '2C:4D:54': 'ASUSTek COMPUTER INC.',
  '2C:56:DC': 'ASUSTek COMPUTER INC.',
  '04:D4:C4': 'ASUSTek COMPUTER INC.',
  'F4:6D:04': 'ASUSTek COMPUTER INC.',
  '00:24:1D': 'ASUSTek COMPUTER INC.',
  'B0:6E:BF': 'ASUSTek COMPUTER INC.'
}

export interface MacLookupResult {
  oui: string
  vendor: string | null
  note: string
}

/** MAC → OUI 厂商（表为常见前缀精选，非 IEEE 全量） */
export function lookupMacVendor(mac: string): MacLookupResult {
  const parts = mac.trim().split(/[-:\s]+/).filter(Boolean)
  if (parts.length < 3) throw new Error('MAC 需至少含前 3 段（如 8C:BE:BE 或 8C-BE-BE）')
  const bytes = parts.map((p) => Number.parseInt(p, 16))
  if (bytes.slice(0, 3).some((b) => !Number.isInteger(b) || b < 0 || b > 255)) {
    throw new Error('MAC 含非法十六进制段')
  }
  const oui = bytes.slice(0, 3).map((b) => b.toString(16).padStart(2, '0').toUpperCase()).join(':')
  const vendor = OUI_TABLE[oui] ?? null
  return {
    oui,
    vendor,
    note: vendor
      ? '本表为常见厂商前缀精选；携号转网式的前缀转移以 IEEE 官方数据为准'
      : '未命中精选表（不代表未知厂商），完整数据见 IEEE OUI 公告'
  }
}
