// 容器内语法检查:用 app 依赖树里的 esbuild 对 ingest 脚本做 transform(parse 级校验)
const fs = require('fs')
const path = require('path')
const pnpmDir = '/app/node_modules/.pnpm'
const ebDir = fs.readdirSync(pnpmDir).find(d => d.startsWith('esbuild@'))
if (!ebDir) { console.error('NO_ESBUILD_IN_CONTAINER'); process.exit(2) }
const esbuild = require(path.join(pnpmDir, ebDir, 'node_modules', 'esbuild'))
const src = fs.readFileSync('/app/apps/crossPlatformBackend/scripts/ingest-tmdb-movies.mts', 'utf-8')
esbuild.transformSync(src, { loader: 'ts', format: 'esm' })
console.log('SYNTAX_OK')
