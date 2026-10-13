/**
 * Tamper helper for ownership tests: overwrite authorId of one article,
 * or restore it with --restore. ASCII-only on purpose (see readme).
 *
 * Usage:
 *   tsx tamper-author.ts <articleId>                        # tamper to ffff...fe
 *   tsx tamper-author.ts <articleId> --restore <authorId>   # restore
 */
import { createRequire } from 'node:module'
import path from 'path'

const appRequire = createRequire(path.resolve(process.cwd(), 'package.json'))
const { addAliases } = appRequire('module-alias')
const dotenv = appRequire('dotenv')

addAliases({ '@': path.resolve(process.cwd(), 'src') })
dotenv.config({ path: path.resolve(process.cwd(), '.env.development') })
process.env.NODE_ENV = 'development'

const FOREIGN_AUTHOR_ID = 'fffffffffffffffffffffffffffffffe'

async function main() {
  const args = process.argv.slice(2)
  const id = args[0]
  const restoreIdx = args.indexOf('--restore')
  const restoreId = restoreIdx > -1 ? args[restoreIdx + 1] : undefined
  if (!id) throw new Error('missing articleId')

  const dbModule = await import('@/config/db')
  const sequelize = dbModule.default
  const schemaModule = await import('@/schema/blog/BlogArticle')
  const BlogArticle = schemaModule.default

  const authorId = restoreId || FOREIGN_AUTHOR_ID
  const rows = await BlogArticle.update({ authorId: authorId }, { where: { id: id }, paranoid: false })
  console.log('tamper: ' + id + '.authorId -> ' + authorId + ' (' + rows[0] + ' rows)')
  await sequelize.close()
}

void main()
