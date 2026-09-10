const fs = require('node:fs')
const path = require('node:path')
const mysql = require('../../backend/node_modules/mysql2/promise')

const shareId = process.argv[2] || 'bbc924849151446d80b0750c1b760a45'
const envPath = path.join(__dirname, '../backend/apps/crossPlatformBackend/.env')
const env = Object.fromEntries(
  fs.readFileSync(envPath, 'utf8')
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(line => line && !line.startsWith('#') && line.includes('='))
    .map(line => {
      const separator = line.indexOf('=')
      return [line.slice(0, separator), line.slice(separator + 1)]
    })
)

const summarizeTreeNode = node => {
  if (!node || typeof node !== 'object') return null
  return {
    keys: Object.keys(node).sort(),
    name: node.name ?? null,
    type: node.type ?? null,
    size: node.size ?? null,
    childCount: Array.isArray(node.children) ? node.children.length : 0,
    firstChild: Array.isArray(node.children) && node.children.length
      ? summarizeTreeNode(node.children[0])
      : null
  }
}

const summarizeJson = value => {
  if (!value || typeof value !== 'object') return null
  return { keys: Object.keys(value).sort() }
}

async function main() {
  const connection = await mysql.createConnection({
    host: env.DATABASE_HOST,
    port: Number(env.DATABASE_PORT),
    user: env.USER_NAME,
    password: env.DATABASE_PASSWORD,
    database: env.DATABASE_NAME,
    connectTimeout: 10000
  })

  try {
    const [columns] = await connection.query('SHOW COLUMNS FROM `share`')
    const [rows] = await connection.execute(
      'SELECT * FROM `share` WHERE `id` = ? LIMIT 1',
      [shareId]
    )
    const row = rows[0] || null
    const fileTree = typeof row?.fileTree === 'string' ? JSON.parse(row.fileTree) : row?.fileTree
    const tmdbMeta = typeof row?.tmdbMeta === 'string' ? JSON.parse(row.tmdbMeta) : row?.tmdbMeta

    console.log(JSON.stringify({
      tableColumns: columns.map(column => ({
        field: column.Field,
        type: column.Type,
        nullable: column.Null === 'YES'
      })),
      sampleFound: Boolean(row),
      sample: row ? {
        keys: Object.keys(row).sort(),
        id: row.id,
        title: row.title,
        platform: row.platform,
        status: row.status,
        linkStatus: row.linkStatus,
        linkCheckedAt: row.linkCheckedAt,
        hasLinkCheckReason: Boolean(row.linkCheckReason),
        viewCount: row.viewCount,
        sourceType: row.sourceType,
        hasTaskId: Boolean(row.taskId),
        searchQuery: row.searchQuery,
        source: row.source,
        fileTree: fileTree ? {
          ...summarizeJson(fileTree),
          version: fileTree.version ?? null,
          fileCount: fileTree.fileCount ?? null,
          totalSize: fileTree.totalSize ?? null,
          probedAt: fileTree.probedAt ?? null,
          truncated: fileTree.truncated ?? null,
          tree: summarizeTreeNode(fileTree.tree)
        } : null,
        tmdbMeta: tmdbMeta ? {
          ...summarizeJson(tmdbMeta),
          tmdbId: tmdbMeta.tmdbId ?? null,
          mediaType: tmdbMeta.mediaType ?? null,
          title: tmdbMeta.title ?? null,
          year: tmdbMeta.year ?? null,
          hasPoster: Boolean(tmdbMeta.posterPath),
          hasBackdrop: Boolean(tmdbMeta.backdropPath),
          genreCount: Array.isArray(tmdbMeta.genres) ? tmdbMeta.genres.length : 0,
          overviewLength: typeof tmdbMeta.overview === 'string' ? tmdbMeta.overview.length : 0,
          notFound: Boolean(tmdbMeta.notFound),
          retrievedAt: tmdbMeta.retrievedAt ?? null
        } : null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt
      } : null
    }, null, 2))
  } finally {
    await connection.end()
  }
}

main().catch(error => {
  console.error(`READ_ONLY_QUERY_FAILED: ${error.message}`)
  process.exitCode = 1
})
