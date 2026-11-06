/**
 * port-manager 单测（Wave2 mu / 方案 §5 矩阵 utils）
 *
 * 端口探测/冲突处理逻辑（本地回环真实监听属本机操作，不算外呼——守卫 allowLocal 放行）：
 * ① KILL_PORT_ON_CONFLICT=false → handlePortConflict 返回 'disabled'（不触探测/终止）；
 * ② NODE_ENV=production 且未显式开启 → 默认 'disabled'（生产安全默认，防误杀关键服务）；
 * ③ parseWindowsNetstat：正则自身语义（合成形态命中+去重）；真实 netstat 行现状不命中（产码缺陷复现）；
 * ④ parseUnixLsof：解析 lsof 样例输出（跳过表头、pid/command/user 三列）；
 * ⑤ 本机回环真实监听：系统 netstat 可见端口；getPortProcessInfo 现状返回空（Windows 正则缺陷复现）；
 * ⑥ 空闲端口 + 默认（test 环境允许清理）→ handlePortConflict 无占用返回 'retry'（不执行任何 taskkill）。
 *
 * ⚠️ 产码缺陷（只记录不改产码，方案 §9）：parseWindowsNetstat 正则 \s[:.]PORT\s 要求端口前是空白，
 *    真实 netstat -ano 输出为 `127.0.0.1:PORT`（端口前是 IP 尾字符）→ Windows 上探测恒返回空数组，
 *    handlePortConflict 恒 'retry'（占用进程从未被发现）。测试锁定现状，修复后 ③⑤ 同步改正向断言。
 *
 * 私有静态方法以 (PortManager as any) 访问——TS private 仅编译期约束，运行时可测（可测性缺陷记录：
 * parseWindowsNetstat/parseUnixLsof 建议后续改 public 或导出纯函数）。
 * 红线：绝不触发真实 taskkill/kill（不在被占端口上走 enabled 分支）。
 *
 * 运行（在 backend/apps/crossPlatformBackend 下）：
 *   pnpm test:unit
 *   单文件：cross-env NODE_ENV=test dotenv -e .env.development -- tsx --test ../../.test/crossPlatformBackend/unit/utils/port-manager.test.ts
 */
import { test, before, after } from 'node:test'
import assert from 'node:assert/strict'
import net from 'node:net'
import PortManager, { PortManager as NamedPortManager } from '../../../../apps/crossPlatformBackend/src/utils/port-manager'
import { patchNetworkGuard, restoreNetworkGuard } from '../../helpers/no-network'

// allowLocal：本机回环真实监听/探测（任务口径：属本机回环不算外呼）
before(() => patchNetworkGuard({ allowLocal: true }))
after(() => restoreNetworkGuard())

const PM = PortManager as unknown as Record<string, (...args: unknown[]) => unknown>

/** 获取一个操作系统分配的空闲回环端口（监听→读取→关闭），后续用它做空闲断言 */
function getFreeLoopbackPort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address() as net.AddressInfo
      srv.close(() => resolve(addr.port))
    })
    srv.on('error', reject)
  })
}

/** 在指定回环端口启动真实监听，返回关闭函数（结束用例后释放） */
function listenOn(port: number): Promise<() => Promise<void>> {
  return new Promise((resolve, reject) => {
    const srv = net.createServer()
    srv.listen(port, '127.0.0.1', () => resolve(() => new Promise<void>((res, rej) => srv.close((e) => (e ? rej(e) : res())))))
    srv.on('error', reject)
  })
}

test("① KILL_PORT_ON_CONFLICT=false → 'disabled'（任何环境都不触探测/终止）", async () => {
  const prev = process.env.KILL_PORT_ON_CONFLICT
  const prevEnv = process.env.NODE_ENV
  try {
    process.env.KILL_PORT_ON_CONFLICT = 'false'
    process.env.NODE_ENV = 'test'
    const port = await getFreeLoopbackPort()
    const result = (await PortManager.handlePortConflict(port)) as string
    assert.equal(result, 'disabled')
  } finally {
    if (prev === undefined) delete process.env.KILL_PORT_ON_CONFLICT
    else process.env.KILL_PORT_ON_CONFLICT = prev
    process.env.NODE_ENV = prevEnv
  }
})

test("② NODE_ENV=production 未显式开启 → 默认 'disabled'（生产安全默认）", async () => {
  const prev = process.env.KILL_PORT_ON_CONFLICT
  const prevEnv = process.env.NODE_ENV
  try {
    delete process.env.KILL_PORT_ON_CONFLICT
    process.env.NODE_ENV = 'production'
    const port = await getFreeLoopbackPort()
    const result = (await PortManager.handlePortConflict(port)) as string
    assert.equal(result, 'disabled', '生产默认不自动杀进程')
  } finally {
    if (prev === undefined) delete process.env.KILL_PORT_ON_CONFLICT
    else process.env.KILL_PORT_ON_CONFLICT = prev
    process.env.NODE_ENV = prevEnv
  }
})

test('③ parseWindowsNetstat：正则自身语义可命中合成形态；真实 netstat 行（IP:port）现状不命中', () => {
  // ⚠️ 产码缺陷复现（方案 §9 只记录不改产码，已上报 Lead）：
  //    源码正则为 \s[:.]PORT\s（端口前必须是空白），而真实 netstat -ano 输出为 `127.0.0.1:30033`
  //    （端口前是 IP 尾字符）→ 正则永不命中 → Windows 上 getPortProcessInfo 恒返回 []，
  //    handlePortConflict 恒走 'retry'。本用例锁定现状行为，产码修复后应改为正向断言。
  const realNetstatLines = [
    '',
    '  TCP    0.0.0.0:30033           0.0.0.0:0              LISTENING       12345',
    '  TCP    127.0.0.1:51001         127.0.0.1:30033        ESTABLISHED     67890',
    '  TCP    0.0.0.0:3003            0.0.0.0:0              LISTENING       99999',
    ''
  ].join('\r\n')
  assert.deepEqual(
    PM.parseWindowsNetstat(realNetstatLines, 30033),
    [],
    '现状：真实 netstat 形态（IP:port）不命中（缺陷复现）'
  )

  // 正则自身语义：合成"空白 + :端口"形态可命中并按 PID 去重
  const synthetic = ['a :30033 x 12345', 'b :30033 y 12345', 'c :30033 z 67890'].join('\n')
  const processes = PM.parseWindowsNetstat(synthetic, 30033) as Array<{ pid: string }>
  assert.deepEqual(
    processes.map((p) => p.pid).sort(),
    ['12345', '67890'],
    '合成形态命中且 PID 去重'
  )
  // 无匹配 → 空数组
  assert.deepEqual(PM.parseWindowsNetstat('', 1), [])
})

test('④ parseUnixLsof：跳过表头，解析 command/pid/user 三列', () => {
  const sample = [
    'COMMAND   PID USER   FD   TYPE DEVICE SIZE/OFF NODE NAME',
    'node     4321 alice   22u  IPv4 0xabc      0t0  TCP *:30033 (LISTEN)',
    'node     8765 bob     31u  IPv6 0xdef      0t0  TCP *:30033 (LISTEN)'
  ].join('\n')
  const processes = PM.parseUnixLsof(sample) as Array<{ pid: string; command: string; user?: string }>
  assert.equal(processes.length, 2, '表头不计入进程')
  assert.deepEqual(processes[0], { command: 'node', pid: '4321', user: 'alice' })
  assert.deepEqual(processes[1], { command: 'node', pid: '8765', user: 'bob' })
  // 只有表头 → 空数组
  assert.deepEqual(PM.parseUnixLsof('COMMAND PID USER'), [])
})

test('⑤ 本机回环真实监听：系统 netstat 可见端口；getPortProcessInfo 现状返回空（Windows 正则缺陷复现）', async () => {
  const port = await getFreeLoopbackPort()
  const close = await listenOn(port)
  try {
    // 系统层验证：端口确实被监听、netstat -ano 有对应行
    const { execSync } = await import('node:child_process')
    const output = execSync(`netstat -ano | findstr :${port}`, { encoding: 'utf-8' })
    assert.ok(output.includes(`:${port}`), `netstat 原始输出含监听端口 ${port}（占用事实成立）`)
    // 现状：parseWindowsNetstat 正则与真实输出形态不匹配 → 探测恒空（见用例 ③ 缺陷注释）
    const processes = PM.getPortProcessInfo(port) as Array<{ pid: string }>
    assert.deepEqual(processes, [], '现状：Windows 探测恒返回空数组（缺陷复现）')
  } finally {
    await close()
  }
})

test("⑥ 空闲端口 + test 环境默认开启 → 无占用返回 'retry'（不执行任何终止动作）", async () => {
  const prev = process.env.KILL_PORT_ON_CONFLICT
  try {
    delete process.env.KILL_PORT_ON_CONFLICT // test 环境默认 true（flag !== 'false'）
    const port = await getFreeLoopbackPort()
    const start = Date.now()
    const result = (await PortManager.handlePortConflict(port)) as string
    assert.equal(result, 'retry', '无占用进程视为释放成功')
    assert.ok(Date.now() - start >= 900, 'retry 路径含 1 秒重试等待（实现契约）')
  } finally {
    if (prev === undefined) delete process.env.KILL_PORT_ON_CONFLICT
    else process.env.KILL_PORT_ON_CONFLICT = prev
  }
})

test('⑦ 导出契约：default 与具名导出同一实现', () => {
  assert.equal(PortManager, NamedPortManager)
  assert.equal(typeof PortManager.handlePortConflict, 'function')
})
