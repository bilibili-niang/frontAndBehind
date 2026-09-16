/**
 * works 聚合链路 parity 对比脚本（5.6 读迁移验收用）
 *
 * 用法：
 *   node parity-works.js baseline   # 抓当前运行后端的 works/works-versions 响应存 baseline.json
 *   node parity-works.js compare    # 再抓一次，与 baseline 逐字段对比，输出差异报告
 *
 * 切换流程：legacy 默认时跑 baseline → 切 map 口径重启后端 → 跑 compare。
 * 无筛选浏览要求组键序列与卡片字段完全一致；带筛选组合允许语义改进差异（报告里单独归类）。
 */
const fs = require("fs")
const path = require("path")

const BASE = "http://127.0.0.1:3279/api/share"
const OUT = path.join(__dirname, "parity-baseline.json")

const workCases = [
  { name: "hot-p1", qs: "size=20" },
  { name: "hot-p2", qs: "size=20&current=2" },
  { name: "hot-50", qs: "size=50" },
  { name: "createdAt", qs: "size=20&sort=createdAt" },
  { name: "platform-QUARK", qs: "size=50&platform=QUARK" },
  { name: "platform-BAIDU", qs: "size=50&platform=BAIDU" },
  { name: "genre-动作", qs: "size=50&genre=%E5%8A%A8%E4%BD%9C" },
  { name: "genre-科幻", qs: "size=50&genre=%E7%A7%91%E5%B9%BB" },
  { name: "year-2020-2023", qs: "size=50&yearFrom=2020&yearTo=2023" },
  { name: "keyword-蝙蝠", qs: "size=50&keyword=%E8%9D%99%E8%9D%A0" },
  { name: "tag-影片", qs: "size=50&tagIds=1cceaddcb4ec4f63b793ae30b562abad" },
]

async function getJson(url) {
  const res = await fetch(url)
  return res.json()
}

async function snapshot() {
  const out = { works: {}, versions: {} }
  for (const c of workCases) {
    out.works[c.name] = await getJson(`${BASE}/works?${c.qs}`)
  }
  // 版本列表样本：取 hot-p1 前 8 个作品的 tmdbId + worksList 兜底组（无 poster 的组）
  const first = out.works["hot-p1"].data?.records ?? []
  const ids = [...new Set(first.map((r) => r.tmdbId).filter((x) => Number(x) > 0))].slice(0, 8)
  for (const id of ids) {
    out.versions[String(id)] = await getJson(`${BASE}/works/${id}`)
  }
  return out
}

function cardSig(r) {
  if (!r) return null
  return [r.id, r.title, r.platform, r.hasExtractCode, r.linkStatus, r.viewCount, r.year, r.posterPath, r.rating, r.fileCount, r.versionCount, (r.coveredSeasons || []).join(",")].join("|")
}

function compare() {
  const base = JSON.parse(fs.readFileSync(OUT, "utf8"))
  return (async () => {
    const now = await snapshot()
    const report = { works: {}, versions: {}, summary: { worksDiffCases: 0, versionsDiffCases: 0 } }
    for (const c of workCases) {
      const a = base.works[c.name]?.data
      const b = now.works[c.name]?.data
      if (!a || !b) { report.works[c.name] = { error: "missing data" }; report.summary.worksDiffCases++; continue }
      const ka = (a.records || []).map((r) => r.tmdbId)
      const kb = (b.records || []).map((r) => r.tmdbId)
      const diffs = []
      if (JSON.stringify(ka) !== JSON.stringify(kb)) diffs.push(`keys differ: base=[${ka.join(",")}] now=[${kb.join(",")}]`)
      if (a.total !== b.total) diffs.push(`total: ${a.total} -> ${b.total}`)
      const sigA = (a.records || []).map(cardSig)
      const sigB = (b.records || []).map(cardSig)
      sigA.forEach((s, i) => { if (sigB[i] !== s) diffs.push(`card[${i}] base=${s}\n         now =${sigB[i]}`) })
      if (diffs.length) report.summary.worksDiffCases++
      report.works[c.name] = diffs.length ? { diffs } : "IDENTICAL"
    }
    for (const id of Object.keys(base.versions)) {
      const a = base.versions[id]?.data
      const b = now.versions[id]?.data
      if (!a || !b) { report.versions[id] = { error: "missing data" }; report.summary.versionsDiffCases++; continue }
      const diffs = []
      if (a.tmdbTitle !== b.tmdbTitle) diffs.push(`title: ${a.tmdbTitle} -> ${b.tmdbTitle}`)
      if (a.year !== b.year) diffs.push(`year: ${a.year} -> ${b.year}`)
      if (a.posterPath !== b.posterPath) diffs.push(`poster differs`)
      const va = (a.versions || []).map((v) => [v.id, v.platform, v.linkStatus, v.viewCount, (v.coveredSeasons || []).join(",")].join("|"))
      const vb = (b.versions || []).map((v) => [v.id, v.platform, v.linkStatus, v.viewCount, (v.coveredSeasons || []).join(",")].join("|"))
      if (JSON.stringify(va) !== JSON.stringify(vb)) diffs.push(`versions:\n  base=[${va.join(" ; ")}]\n  now =[${vb.join(" ; ")}]`)
      if (diffs.length) report.summary.versionsDiffCases++
      report.versions[id] = diffs.length ? { diffs } : "IDENTICAL"
    }
    return report
  })()
}

;(async () => {
  if (process.argv[2] === "baseline") {
    const data = await snapshot()
    fs.writeFileSync(OUT, JSON.stringify(data, null, 1))
    console.log(`baseline saved: ${OUT} (${Object.keys(data.works).length} works cases, ${Object.keys(data.versions).length} versions)`)
  } else if (process.argv[2] === "compare") {
    const report = await compare()
    console.log(JSON.stringify(report, null, 1))
  } else {
    console.log("usage: node parity-works.js baseline|compare")
  }
})().catch((e) => { console.error(e); process.exit(1) })
