import path from 'path'

/**
 * 动态解析 sql.js 的 wasm 目录，避免迁移目录后旧硬编码路径失效。
 */
export function getSqlJsDistDir(): string {
  return path.dirname(require.resolve('sql.js/dist/sql-wasm.wasm'))
}

export function createSqlJsConfig() {
  const distDir = getSqlJsDistDir()

  return {
    locateFile: (file: string) => path.join(distDir, file)
  }
}
