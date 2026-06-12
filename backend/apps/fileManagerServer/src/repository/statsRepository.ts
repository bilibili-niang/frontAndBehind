import { queryOne as dbQueryOne, execute as dbExecute } from '@behind/common'

export interface DatabaseStats {
  dbPath: string
  fileSizeBytes: number
  fileSizeMB: number
  tableCounts: Record<string, number>
  lastIndexed: string | null
}

export interface MaintainResult {
  removedRows: number
  removedByTable: Record<string, number>
  beforeSizeBytes: number
  afterSizeBytes: number
  beforeSizeMB: number
  afterSizeMB: number
  vacuumExecuted: boolean
}

const STATS_TABLES = [
  'files',
  'file_contents',
  'search_history',
  'debug_logs',
  'calculator_history',
  'qrcode_history',
  'file_access_history'
]

const CATEGORY_MAP: Record<string, string[]> = {
  image: ['jpg', 'jpeg', 'png', 'gif', 'bmp', 'webp', 'svg', 'ico'],
  video: ['mp4', 'avi', 'mkv', 'mov', 'wmv', 'flv', 'webm'],
  audio: ['mp3', 'wav', 'flac', 'aac', 'ogg', 'wma', 'm4a'],
  document: ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'txt'],
  code: ['js', 'ts', 'vue', 'jsx', 'tsx', 'py', 'java', 'c', 'cpp', 'go', 'rs', 'rb', 'php', 'swift', 'kt', 'html', 'css', 'scss', 'json', 'xml', 'yaml', 'yml'],
  archive: ['zip', 'rar', '7z', 'tar', 'gz', 'bz2', 'xz'],
  executable: ['exe', 'msi', 'dmg', 'pkg', 'deb', 'rpm', 'appimage']
}

export class StatsRepository {

  async getDatabaseStats(dbPath?: string): Promise<DatabaseStats> {
    const tableCounts: Record<string, number> = {}

    for (const tableName of STATS_TABLES) {
      const row = await dbQueryOne<{ cnt: bigint }>(
        `SELECT COUNT(*) as cnt FROM \`${tableName}\``,
        [],
        { poolName: 'fm-default' }
      )
      tableCounts[tableName] = Number(row?.cnt ?? 0)
    }

    const lastIndexedRow = await dbQueryOne<{ max_time: Date | null }>(
      'SELECT MAX(indexed_at) as max_time FROM file_contents',
      [],
      { poolName: 'fm-default' }
    )

    return {
      dbPath: dbPath || '',
      fileSizeBytes: 0,
      fileSizeMB: 0,
      tableCounts,
      lastIndexed: lastIndexedRow?.max_time ? String(lastIndexedRow.max_time) : null
    }
  }

  async getFileCounts(): Promise<{
    all: number
    image: number; video: number; audio: number; document: number
    code: number; archive: number; executable: number
    other: number
  }> {
    const counts = { all: 0, image: 0, video: 0, audio: 0, document: 0, code: 0, archive: 0, executable: 0, other: 0 }

    const allRow = await dbQueryOne<{ cnt: bigint }>(
      'SELECT COUNT(*) as cnt FROM files',
      [],
      { poolName: 'fm-default' }
    )
    counts.all = Number(allRow?.cnt ?? 0)

    for (const [key, exts] of Object.entries(CATEGORY_MAP)) {
      if (exts.length === 0) continue
      const placeholders = exts.map(() => '?').join(',')
      const row = await dbQueryOne<{ cnt: bigint }>(
        `SELECT COUNT(*) as cnt FROM files WHERE extension IN (${placeholders})`,
        exts,
        { poolName: 'fm-default' }
      )
      counts[key as keyof typeof counts] = Number(row?.cnt ?? 0)
    }

    const knownExts = Object.values(CATEGORY_MAP).flat()
    const knownPlaceholders = knownExts.map(() => '?').join(',')
    const otherRow = await dbQueryOne<{ cnt: bigint }>(
      `SELECT COUNT(*) as cnt FROM files WHERE extension NOT IN (${knownPlaceholders})`,
      knownExts,
      { poolName: 'fm-default' }
    )
    counts.other = Number(otherRow?.cnt ?? 0)

    return counts
  }

  async getContentIndexStats(): Promise<{
    totalIndexed: number;
    totalWithContent: number;
    lastIndexedAt: string | null
  }> {
    const [totalRow, contentRow, lastRow] = await Promise.all([
      dbQueryOne<{ cnt: bigint }>('SELECT COUNT(*) as cnt FROM files', [], { poolName: 'fm-default' }),
      dbQueryOne<{ cnt: bigint }>('SELECT COUNT(*) as cnt FROM file_contents', [], { poolName: 'fm-default' }),
      dbQueryOne<{
        max_time: Date | null
      }>('SELECT MAX(indexed_at) as max_time FROM file_contents', [], { poolName: 'fm-default' })
    ])

    return {
      totalIndexed: Number(totalRow?.cnt ?? 0),
      totalWithContent: Number(contentRow?.cnt ?? 0),
      lastIndexedAt: lastRow?.max_time ? String(lastRow.max_time) : null
    }
  }

  async maintainDatabase(options?: {
    searchHistoryLimit?: number
    debugLogsLimit?: number
    calculatorHistoryLimit?: number
    qrcodeHistoryLimit?: number
    fileAccessHistoryLimit?: number
  }): Promise<MaintainResult> {
    const normalized = {
      searchHistoryLimit: options?.searchHistoryLimit ?? 1000,
      debugLogsLimit: options?.debugLogsLimit ?? 2000,
      calculatorHistoryLimit: options?.calculatorHistoryLimit ?? 500,
      qrcodeHistoryLimit: options?.qrcodeHistoryLimit ?? 500,
      fileAccessHistoryLimit: options?.fileAccessHistoryLimit ?? 1000
    }

    const removedByTable: Record<string, number> = {}

    const trimTable = async (tableName: string, timeColumn: string, keepLimit: number): Promise<number> => {
      const beforeRow = await dbQueryOne<{ cnt: bigint }>(
        `SELECT COUNT(*) as cnt FROM \`${tableName}\``,
        [],
        { poolName: 'fm-default' }
      )
      const before = Number(beforeRow?.cnt ?? 0)

      if (keepLimit <= 0) {
        await dbExecute(`DELETE FROM \`${tableName}\``, [], { poolName: 'fm-default' })
      } else {
        await dbExecute(
          `DELETE FROM \`${tableName}\` WHERE id NOT IN (SELECT id FROM \`${tableName}\` ORDER BY \`${timeColumn}\` DESC LIMIT ?)`,
          [keepLimit],
          { poolName: 'fm-default' }
        )
      }

      const afterRow = await dbQueryOne<{ cnt: bigint }>(
        `SELECT COUNT(*) as cnt FROM \`${tableName}\``,
        [],
        { poolName: 'fm-default' }
      )
      return Math.max(before - Number(afterRow?.cnt ?? 0), 0)
    }

    removedByTable.search_history = await trimTable('search_history', 'created_at', normalized.searchHistoryLimit)
    removedByTable.debug_logs = await trimTable('debug_logs', 'created_at', normalized.debugLogsLimit)
    removedByTable.calculator_history = await trimTable('calculator_history', 'created_at', normalized.calculatorHistoryLimit)
    removedByTable.qrcode_history = await trimTable('qrcode_history', 'created_at', normalized.qrcodeHistoryLimit)
    removedByTable.file_access_history = await trimTable('file_access_history', 'accessed_at', normalized.fileAccessHistoryLimit)

    const totalRemoved = Object.values(removedByTable).reduce((sum, n) => sum + n, 0)

    return {
      removedRows: totalRemoved,
      removedByTable,
      beforeSizeBytes: 0,
      afterSizeBytes: 0,
      beforeSizeMB: 0,
      afterSizeMB: 0,
      vacuumExecuted: false
    }
  }

  async clearAllData(): Promise<void> {
    await dbExecute('DELETE FROM file_contents', [], { poolName: 'fm-default' })
    await dbExecute('DELETE FROM files', [], { poolName: 'fm-default' })
  }
}

export const statsRepository = new StatsRepository()
