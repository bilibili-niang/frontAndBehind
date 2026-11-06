/**
 * 测试库访问 helpers（方案 §4 数据清理策略的落地层）
 *
 * 红线（文档 §4，写进代码供所有人阅读）：
 *   - 测试只写 admin_project_test（同实例独立 schema），绝不触碰生产库 admin_project；
 *   - 禁止 DROP DATABASE / TRUNCATE 全库——本文件所有清理均为「单表 DELETE」；
 *   - 表/列名经标识符白名单校验后才允许拼接 SQL；
 *   - integration 首选 withTransaction()（事务回滚式隔离，落库后回滚零残留）；
 *     http 层用 t14d_ 唯一前缀 + cleanupByPrefix() 清理。
 *
 * withTransaction 的事务透传机制（关键设计）：
 *   src 侧 BaseRepository/各 repository 的方法签名不透传 transaction（生产代码，禁改）。
 *   本文件在测试进程内给 Sequelize 安装一个基于 AsyncLocalStorage 的 mini CLS
 *   namespace（等价 cls-hooked 的 get/set 子集，零新增依赖）：
 *   Sequelize.useCLS(ns) 后，withTransaction 内的所有查询自动挂到当前事务，
 *   repository 方法无需任何改动即受 ROLLBACK 保护。仅影响测试进程，不触碰生产代码。
 */
import { AsyncLocalStorage } from 'node:async_hooks'
import { Sequelize } from 'sequelize'
import type { Transaction } from 'sequelize'
import { ensureTestEnv } from '../setup/test-env'

/** seq 引用缓存：ensureTestEnv 之后动态 import src/config/db 的同一个 default 实例 */
let seqRef: Sequelize | null = null

/** mini CLS namespace：实现 cls-hooked 兼容子集（Sequelize.useCLS 只用 get/set/bind/run 族） */
class MiniNamespace {
  private als = new AsyncLocalStorage<Map<string, unknown>>()

  get(key: string): unknown {
    const store = this.als.getStore()
    return store ? store.get(key) : undefined
  }

  set(key: string, value: unknown): void {
    const store = this.als.getStore()
    if (store) {
      store.set(key, value)
    }
  }

  /** 同步上下文：fn 内的 get/set 隔离且可传递 */
  run<T>(fn: (...args: never[]) => T, ...args: never[]): T {
    return this.als.run(new Map(), fn, ...args)
  }

  runAndReturn<T>(fn: () => T): T {
    return this.als.run(new Map(), fn)
  }

  bind<T extends (...args: never[]) => unknown>(fn: T): T {
    return this.als.bind(fn)
  }
}

let clsInstalled = false
const ns = new MiniNamespace()

/** 标识符白名单：表/列名拼接 SQL 前强制校验（防注入，也防误传生产表前缀外的结构操作） */
const IDENTIFIER_RE = /^[A-Za-z0-9_]+$/

/** 回滚信号：withTransaction 内部用于触发 ROLLBACK 的私有异常，不外泄 */
class RollbackSignal extends Error {
  constructor() {
    super('__TEST_ROLLBACK__')
  }
}

/**
 * 获取测试库 Sequelize 实例（ensureTestEnv 之后复用 src/config/db 的 default 单例）。
 * 所有 helpers 的入口：保证「先注入 env、建库、sync，再拿连接」的顺序。
 */
export async function getSeq(): Promise<Sequelize> {
  await ensureTestEnv()
  if (!seqRef) {
    const dbModule = await import('../../../apps/crossPlatformBackend/src/config/db')
    seqRef = dbModule.default
  }
  if (!clsInstalled) {
    // 仅测试进程生效：让 withTransaction 内的无事务查询自动挂到当前事务
    Sequelize.useCLS(ns as never)
    clsInstalled = true
  }
  return seqRef
}

/**
 * 事务回滚式隔离（integration 层首选）：
 * BEGIN → fn()（所有查询经 CLS 自动入事务，落库可读）→ ROLLBACK（零残留）。
 * 与生产事务语义一致：fn 内可以读到自己写的行（READ UNCOMMITTED 语义的自我可见），
 * 结束后库内无任何痕迹，无需清理钩子。
 */
export async function withTransaction<T>(fn: (t: Transaction) => Promise<T>): Promise<T> {
  const seq = await getSeq()
  return await ns.runAndReturn(async () => {
    let result: T | undefined
    await seq.transaction(async (t: Transaction) => {
      result = await fn(t)
      // fn 正常执行完也回滚：测试隔离不依赖 fn 的成败路径
      throw new RollbackSignal()
    }).catch((err: unknown) => {
      if (!(err instanceof RollbackSignal)) {
        throw err
      }
    })
    return result as T
  })
}

/**
 * 单表清空（DELETE FROM，非 TRUNCATE 语句，主键为 UUID 无自增顾虑）。
 * 仅限测试库使用；表名过标识符白名单校验。
 */
export async function truncateTable(table: string): Promise<void> {
  if (!IDENTIFIER_RE.test(table)) {
    throw new Error(`[helpers/db] 非法表名标识符：${table}`)
  }
  const seq = await getSeq()
  await seq.query(`DELETE FROM \`${table}\``)
}

/**
 * 按前缀清理（http 层约定：用例数据统一 t14d_ 前缀，after 钩子删除）。
 * DELETE FROM `table` WHERE `col` LIKE 'prefix%'；标识符白名单 + replacements 参数化。
 */
export async function cleanupByPrefix(table: string, col: string, prefix: string): Promise<void> {
  if (!IDENTIFIER_RE.test(table) || !IDENTIFIER_RE.test(col)) {
    throw new Error(`[helpers/db] 非法标识符：${table}.${col}`)
  }
  if (!prefix) {
    throw new Error('[helpers/db] cleanupByPrefix 拒绝空前缀（防止误删全表）')
  }
  const seq = await getSeq()
  await seq.query(`DELETE FROM \`${table}\` WHERE \`${col}\` LIKE :prefix`, {
    replacements: { prefix: `${prefix}%` }
  })
}

/** 测试数据统一前缀（文档 §4：http 用例数据带唯一前缀 t14d_） */
export const TEST_DATA_PREFIX = 't14d_'
