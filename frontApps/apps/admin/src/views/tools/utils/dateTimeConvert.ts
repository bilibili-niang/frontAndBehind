// 日期时间格式转换内核（W2 date-converter，纯函数）
// 支持输入：日期字符串 / 秒级时间戳 / 毫秒级时间戳 / MongoDB ObjectId / Excel 序列
import dayjs from 'dayjs'

export const DATETIME_FORMAT = 'YYYY-MM-DD HH:mm:ss'

export interface DateConversionResult {
  /** 输入识别为哪种形态 */
  inputKind: string
  local: string
  iso: string
  /** 数据库格式 YYYY-MM-DD HH:mm:ss */
  database: string
  gmt: string
  /** 0 时区 ISO（Z 结尾） */
  utcIso: string
  timestampSeconds: number
  timestampMillis: number
  /** MongoDB ObjectId（时间戳部分 4 字节 + 随机 8 字节） */
  objectId: string
  /** Excel 日期序列（1900 纪元） */
  excelSerial: number
  weekday: string
}

const WEEKDAYS = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六']

// Excel 序列走纯日历序数（Date.UTC 拼装本地日历字段）：绕开 1900 年前 LMT 历史时区偏移
const EXCEL_EPOCH_DAY = 25569 // 1970-01-01 的 Excel 序列（1900 纪元，含假 2/29 修正）

const toObjectId = (millis: number): string => {
  const hex = Math.floor(millis / 1000).toString(16).padStart(8, '0')
  const rand = Array.from({ length: 16 }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  return hex + rand
}

const toExcelSerial = (d: dayjs.Dayjs): number =>
  Date.UTC(d.year(), d.month(), d.date()) / 86400000 + EXCEL_EPOCH_DAY

const fromExcelSerial = (serial: number): dayjs.Dayjs => {
  const utc = new Date((serial - EXCEL_EPOCH_DAY) * 86400000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return dayjs(
    `${utc.getUTCFullYear()}-${pad(utc.getUTCMonth() + 1)}-${pad(utc.getUTCDate())} ` +
      `${pad(utc.getUTCHours())}:${pad(utc.getUTCMinutes())}:${pad(utc.getUTCSeconds())}`
  )
}

/**
 * 任意形态输入 → 全部格式。识别顺序：ObjectId(24hex) → 13 位毫秒时间戳 → 10 位秒时间戳
 * → Excel 序列(纯数字 < 1e9) → 日期字符串。解析失败抛错。
 */
export function convertDateTime(input: string, now = dayjs()): DateConversionResult {
  const trimmed = input.trim()
  if (!trimmed) throw new Error('请输入内容')

  let d: dayjs.Dayjs
  let inputKind: string

  if (/^[0-9a-f]{24}$/i.test(trimmed)) {
    const seconds = Number.parseInt(trimmed.slice(0, 8), 16)
    d = dayjs.unix(seconds)
    inputKind = 'MongoDB ObjectId'
  } else if (/^-?\d{13,}$/.test(trimmed)) {
    d = dayjs(Number(trimmed))
    inputKind = '毫秒时间戳'
  } else if (/^-?\d{10}$/.test(trimmed)) {
    d = dayjs.unix(Number(trimmed))
    inputKind = '秒时间戳'
  } else if (/^\d+(\.\d+)?$/.test(trimmed)) {
    d = fromExcelSerial(Number(trimmed))
    inputKind = 'Excel 日期序列'
  } else {
    const parsed = dayjs(trimmed)
    if (!parsed.isValid()) throw new Error('无法识别的日期格式')
    d = parsed
    inputKind = '日期字符串'
  }

  if (!d.isValid()) throw new Error('无法识别的日期格式')

  return {
    inputKind,
    local: d.format(DATETIME_FORMAT),
    iso: d.toISOString().replace('T', ' ').slice(0, 19),
    database: d.format(DATETIME_FORMAT),
    gmt: d.toDate().toUTCString(),
    utcIso: d.toISOString(),
    timestampSeconds: d.unix(),
    timestampMillis: d.valueOf(),
    objectId: toObjectId(d.valueOf()),
    excelSerial: toExcelSerial(d),
    weekday: WEEKDAYS[d.day()]
  }
}

/** 当前时间也走同一出口（页面「现在」按钮） */
export const nowConversion = (): DateConversionResult => convertDateTime(String(dayjs().valueOf()))
