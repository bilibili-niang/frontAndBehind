import { createRequire } from 'node:module'
import path from 'node:path'
import { inspect } from 'node:util'
const requireFromApp = createRequire(path.resolve(process.cwd(), 'package.json'))
const { literal } = requireFromApp('sequelize')
console.log('literal(abc):', inspect(literal('abc')))
const v = literal('fileTree IS NOT NULL AND fileTree NOT LIKE \'%"fid"%\'')
console.log('literal(文件同款):', inspect(v))
console.log('val 类型:', typeof (v as any).val, '| val:', (v as any).val)
