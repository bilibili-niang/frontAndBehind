// 终审 6：不传 fetchImpl（无 trace 包装、无 clone），纯净调用真实 baiduProbe
import { createRequire } from 'node:module'
import path from 'node:path'
const { baiduProbe } = await import('../../backend/apps/crossPlatformBackend/src/service/Share/LinkCheck/platformProbers/baiduProber.ts')

const url = 'https://pan.baidu.com/s/1wr3iL2QfcrmV3cO_vP7diQ'
const out = await baiduProbe(url, { extractCode: '6666', fetchTree: true, budgetMs: 30000, maxDepth: 100, maxEntries: 2000, pageSize: 50, requestIntervalMs: 400 })
console.log('reason:', out.reason)
console.log('title :', out.title)
console.log('tree  :', out.tree ? JSON.stringify(out.tree).slice(0, 200) : null)
console.log('fileCount:', out.fileCount, 'truncated:', out.truncated)
