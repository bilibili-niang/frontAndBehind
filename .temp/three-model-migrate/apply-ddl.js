/**
 * P4 阶段 1：三表 DDL 同步（本地 model 真实 schema → 目标库）
 *
 * 背景（.docs/09-17/P4远程库部署清单.md §2）：
 *   远程库残留 P0 时代旧 schema（share_series.tmdbCollectionIds JSON、share_film 缺
 *   collectionId/collectionName、tmdbId 为 int 非 bigint），且三表均 0 行。
 *   本脚本从本地库（由当前 model sync 产出，即 schema 唯一真值）读取 SHOW CREATE TABLE，
 *   在目标库 DROP + 重建，保证与 model 逐字节一致（含索引/字符集/collation）。
 *
 * 用法：
 *   node apply-ddl.js --host 122.51.117.18 --port 23303 --user root --password *** --database admin_project
 *     （默认 dry-run：只打印将被执行的 DROP/CREATE 与目标表现状）
 *   加 --apply 才真正执行；目标表任一非空时中止（--force 跳过该保护，慎用）
 *
 * 安全设计：
 *   - 目标库必须显式传 --host（不给 target 默认落到本地误删真实数据）
 *   - 默认 dry-run；--apply 显式确认
 *   - 非空表保护（三表在 P4 部署场景应为 0 行）
 */

const mysql = require("R:/frontAndBehind/backend/node_modules/mysql2/promise")

const TABLES = ["share_series", "share_film", "share_film_map"]

// DDL 源：本地库（当前 model sync 的真实产物）
const SOURCE = { host: "127.0.0.1", port: 3306, user: "root", password: "123456", database: "admin_project" }

function parseArgs(argv) {
  const args = { host: "", port: 23303, user: "root", password: "", database: "admin_project", apply: false, force: false }
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i]
    if (a === "--host") args.host = argv[++i]
    else if (a === "--port") args.port = Number(argv[++i])
    else if (a === "--user") args.user = argv[++i]
    else if (a === "--password") args.password = argv[++i]
    else if (a === "--database") args.database = argv[++i]
    else if (a === "--apply") args.apply = true
    else if (a === "--force") args.force = true
    else throw new Error(`未知参数: ${a}`)
  }
  if (!args.host) throw new Error("必须显式传 --host 指定目标库（防止误把本地当目标）")
  return args
}

async function main() {
  const target = parseArgs(process.argv)

  // 1. 从本地读 DDL（真值）
  const src = await mysql.createConnection(SOURCE)
  const ddls = {}
  for (const t of TABLES) {
    const [[r]] = await src.query(`SHOW CREATE TABLE \`${t}\``)
    ddls[t] = r["Create Table"]
  }
  await src.end()
  console.log("已从本地库读取三表 DDL（model 真值）")

  // 2. 检查目标表现状
  const dst = await mysql.createConnection({ host: target.host, port: target.port, user: target.user, password: target.password, database: target.database, multipleStatements: false })
  console.log(`目标库 ${target.host}:${target.port}/${target.database}`)
  for (const t of TABLES) {
    const [tabs] = await dst.query("SHOW TABLES LIKE ?", [t])
    if (!tabs.length) { console.log(`  ${t}: 不存在（将新建）`); continue }
    const [[r]] = await dst.query(`SELECT COUNT(*) n FROM \`${t}\``)
    console.log(`  ${t}: 已存在, ${r.n} 行${r.n > 0 ? "（非空！" + (target.force ? "--force 跳过保护" : "将中止") + "）" : ""}`)
    if (r.n > 0 && !target.force) {
      console.error(`\n❌ ${t} 非空。先人工核对（部署清单 §1.1：可能是历史部署残留），确认后加 --force。`)
      process.exit(1)
    }
  }

  if (!target.apply) {
    console.log("\n[dry-run] 将执行以下语句（加 --apply 真正执行）：")
    for (const t of TABLES) console.log(`\nDROP TABLE IF EXISTS \`${t}\`;\n\n` + ddls[t] + ";")
    await dst.end()
    return
  }

  // 3. DROP + CREATE
  await dst.query("SET FOREIGN_KEY_CHECKS=0")
  for (const t of TABLES) {
    await dst.query(`DROP TABLE IF EXISTS \`${t}\``)
    await dst.query(ddls[t])
    console.log(`已重建 ${t}`)
  }
  await dst.query("SET FOREIGN_KEY_CHECKS=1")

  // 4. 回读校验：目标 DDL 与本地逐字节一致
  let diff = 0
  for (const t of TABLES) {
    const [[r]] = await dst.query(`SHOW CREATE TABLE \`${t}\``)
    if (r["Create Table"] !== ddls[t]) { diff += 1; console.warn(`⚠️ ${t} 回读不一致（多为服务器版本注释差异，人工过目）:\n` + r["Create Table"]) }
  }
  await dst.end()
  console.log(diff ? `\n⚠️ 完成，${diff} 张表回读有差异（见上）` : "\n✅ 三表已按本地 model schema 重建完成，回读逐字节一致")
}

main().catch(e => { console.error("ERROR:", e.message); process.exit(1) })
