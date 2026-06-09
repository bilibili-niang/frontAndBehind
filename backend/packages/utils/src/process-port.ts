import net from 'net'
import { execSync } from 'child_process'

/**
 * 检测指定端口是否可用（未被占用）
 *
 * 通过创建一个临时的 TCP Server 并尝试监听目标端口来判断端口状态：
 * - 如果 `listening` 事件触发 → 端口可用，立即关闭临时 Server
 * - 如果 `error` 事件触发 → 端口已被占用
 *
 * @param port - 要检测的端口号（1-65535）
 * @returns Promise<boolean> 端口可用返回 `true`，已被占用返回 `false`
 *
 * @example
 * ```ts
 * const available = await isPortAvailable(3000)
 * if (available) {
 *   server.listen(3000)
 * }
 * ```
 */
export function isPortAvailable(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = net.createServer()
    server.once('error', () => resolve(false))
    server.once('listening', () => {
      server.close()
      resolve(true)
    })
    server.listen(port)
  })
}

/**
 * 获取占用指定端口的进程 PID
 *
 * 在 Windows 系统上通过执行 `netstat -ano | findstr :{port} | findstr LISTENING`
 * 命令获取处于 LISTENING 状态的端口的 PID。
 *
 * **注意**：此函数仅在 Windows 平台有效，依赖 `netstat` 和 `findstr` 命令
 *
 * @param port - 目标端口号
 * @returns 占用该端口的进程 PID，若端口未被占用或命令执行失败则返回 `null`
 *
 * @example
 * ```ts
 * const pid = getPortPid(3000)
 * if (pid !== null) {
 *   console.log(`端口 3000 被进程 ${pid} 占用`)
 * }
 * ```
 */
export function getPortPid(port: number): number | null {
  try {
    const output = execSync(`netstat -ano | findstr :${port} | findstr LISTENING`, { encoding: 'utf8' })
    const lines = output.trim().split('\n')
    for (const line of lines) {
      const parts = line.trim().split(/\s+/)
      if (parts.length >= 5) {
        const pid = parseInt(parts[4], 10)
        if (!isNaN(pid)) return pid
      }
    }
  } catch {
    // ignore
  }
  return null
}

/**
 * 强制终止指定 PID 的进程
 *
 * 在 Windows 上通过执行 `taskkill /F /PID {pid}` 强制结束进程。
 * `/F` 参数表示强制终止，无需等待进程确认。
 *
 * **注意**：此函数仅在 Windows 平台有效，需要管理员权限才能终止系统级进程
 *
 * @param pid - 目标进程的 PID（Process ID）
 * @returns 进程成功终止返回 `true`，进程不存在或无权限终止则返回 `false`
 *
 * @example
 * ```ts
 * const success = killProcess(12345)
 * if (success) {
 *   console.log('进程已终止')
 * } else {
 *   console.log('终止失败，可能进程不存在或权限不足')
 * }
 * ```
 */
export function killProcess(pid: number): boolean {
  try {
    execSync(`taskkill /F /PID ${pid}`)
    return true
  } catch {
    return false
  }
}

/**
 * 等待指定端口释放（轮询检测）
 *
 * 以固定间隔（500ms）轮询检测端口是否变为可用状态，
 * 直到超时或端口释放。适用于进程被终止后需要等待 OS 回收端口的场景。
 *
 * @param port - 等待释放的目标端口号
 * @param maxWaitMs - 最大等待时间（毫秒），默认 5000ms（5秒）
 * @returns Promise<boolean> 在超时前端口释放返回 `true`，超时仍未释放返回 `false`
 *
 * @example
 * ```ts
 * // 先终止占用端口的进程，再等待端口释放
 * const pid = getPortPid(3000)
 * if (pid) killProcess(pid)
 *
 * const released = await waitForPortRelease(3000, 10000)
 * if (released) {
 *   myServer.listen(3000)
 * } else {
 *   console.error('端口 10 秒内未释放')
 * }
 * ```
 */
export async function waitForPortRelease(port: number, maxWaitMs = 5000): Promise<boolean> {
  const start = Date.now()
  while (Date.now() - start < maxWaitMs) {
    if (await isPortAvailable(port)) return true
    await new Promise((resolve) => setTimeout(resolve, 500))
  }
  return false
}
