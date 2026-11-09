import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

const blobs = new Set(readFileSync('.git/bigblobs.txt', 'utf-8').split(/\r?\n/).filter(Boolean).map(l => l.split(' ')[1]))
const out = execFileSync('git', ['rev-list', '--objects', '--all'], { encoding: 'utf-8', maxBuffer: 1 << 28 })
const sizes = {}
for (const l of readFileSync('.git/bigblobs.txt', 'utf-8').split(/\r?\n/).filter(Boolean)) {
  const [s, h] = l.split(' ')
  sizes[h] = Number(s)
}
const seen = new Map()
for (const line of out.split('\n')) {
  const [hash, ...rest] = line.trim().split(' ')
  const path = rest.join(' ')
  if (blobs.has(hash) && path && !seen.has(path)) seen.set(path, sizes[hash])
}
for (const [p, s] of [...seen.entries()].sort((a, b) => b[1] - a[1])) {
  console.log((s / 1048576).toFixed(1) + 'MB\t' + p)
}
