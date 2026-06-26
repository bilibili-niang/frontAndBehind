import { Column, DataType, Table } from 'sequelize-typescript'
import BaseModel from '@/schema/baseModel'

/**
 * 日志等级枚举
 * - info: 2xx/3xx 正常请求
 * - warn: 4xx 客户端错误
 * - error: 5xx 服务端错误
 * - fatal: 1xx / 0 异常
 */
export type RequestLogLevel = 'info' | 'warn' | 'error' | 'fatal'

/**
 * 全量请求日志表
 *
 * 记录 Koa 后端所有 HTTP 请求的完整信息，用于：
 * - 后端开发排查 BUG（看请求 / 响应 / 异常 stack）
 * - 运维监控（5xx 错误率 + 慢请求）
 * - 安全审计（IP / userId / 失败请求）
 * - 运营分析（用户操作链路）
 *
 * 设计原则（来自 .docs/06-24/request-log-design.md）：
 * - 详细记录，不脱敏（业务要求）
 * - 全量请求落库（含未登录请求）
 * - 1GB 自动清理（按时间删旧一半）
 * - 中文 IP 地址名（ip2region 离线库反查）
 *
 * 关联文档：.docs/06-24/request-log-design.md §3
 */
@Table({
  tableName: 'request_log',
  paranoid: true,
  indexes: [
    { fields: ['createdAt'] },
    { fields: ['level', 'createdAt'] },
    { fields: ['userId', 'createdAt'] },
    { fields: ['path', 'createdAt'] },
    { fields: ['statusCode'] },
    { fields: ['ip'] }
  ]
})
export default class RequestLog extends BaseModel {
  // ===== HTTP 基础 =====
  @Column({
    type: DataType.STRING(10),
    comment: 'HTTP 方法: GET / POST / PUT / DELETE',
    allowNull: true
  })
  declare method: string

  @Column({
    type: DataType.STRING(500),
    comment: '完整 URL（含 query string）',
    allowNull: true
  })
  declare url: string

  @Column({
    type: DataType.STRING(255),
    comment: '路径（不含 query，便于分组）',
    allowNull: true
  })
  declare path: string

  @Column({
    type: DataType.INTEGER,
    comment: 'HTTP 响应状态码',
    allowNull: true
  })
  declare statusCode: number

  @Column({
    type: DataType.STRING(20),
    comment: '日志等级: info / warn / error / fatal',
    allowNull: true
  })
  declare level: RequestLogLevel | string

  @Column({
    type: DataType.INTEGER,
    comment: '响应耗时（毫秒）',
    allowNull: true
  })
  declare durationMs: number

  // ===== 网络信息 =====
  @Column({
    type: DataType.STRING(45),
    comment: '客户端 IP（IPv4 15 字符，IPv6 45 字符）',
    allowNull: true
  })
  declare ip: string

  @Column({
    type: DataType.STRING(255),
    comment: 'IP 中文地址名（ip2region 反查），如：中国|广东省|深圳市|电信',
    allowNull: true
  })
  declare ipAddress: string

  @Column({
    type: DataType.STRING(500),
    comment: 'UA（截断 500 字符）',
    allowNull: true
  })
  declare userAgent: string

  @Column({
    type: DataType.STRING(500),
    comment: '来源页面',
    allowNull: true
  })
  declare referer: string

  // ===== 用户信息 =====
  @Column({
    type: DataType.STRING(50),
    comment: '解析自 JWT（允许 null，未登录也记录）',
    allowNull: true
  })
  declare userId: string

  @Column({
    type: DataType.STRING(100),
    comment: '用户名（登录后才有，nullable）',
    allowNull: true
  })
  declare username: string

  // ===== 请求内容（不脱敏）=====
  @Column({
    type: DataType.TEXT,
    comment: '请求 headers（JSON 序列化，截断 4KB）',
    allowNull: true
  })
  declare requestHeaders: string

  @Column({
    type: DataType.TEXT,
    comment: '请求 body（JSON 序列化，截断 8KB）',
    allowNull: true
  })
  declare requestBody: string

  @Column({
    type: DataType.TEXT,
    comment: 'URL 参数 JSON（截断 2KB）',
    allowNull: true
  })
  declare queryString: string

  @Column({
    type: DataType.TEXT,
    comment: '响应 body（截断 8KB）',
    allowNull: true
  })
  declare responseBody: string

  @Column({
    type: DataType.TEXT,
    comment: '响应 headers（截断 2KB）',
    allowNull: true
  })
  declare responseHeaders: string

  // ===== 错误信息 =====
  @Column({
    type: DataType.TEXT,
    comment: '异常 message',
    allowNull: true
  })
  declare errorMessage: string

  @Column({
    type: DataType.TEXT,
    comment: '异常 stack（截断 4KB）',
    allowNull: true
  })
  declare errorStack: string
}
