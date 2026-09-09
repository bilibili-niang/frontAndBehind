const BASE = 'http://localhost:3279/api'
const tags = await fetch(`${BASE}/share/tag/list`).then(r => r.json())
const movie = tags.data[0].tags.find(t => t.name === '影片')
const filtered = await fetch(`${BASE}/share/list?current=1&size=3&tagIds=${movie.id}`).then(r => r.json())
console.log('影片筛选 total:', filtered.data.total, '| 首页标题:', filtered.data.records.map(r => r.title))
const unfiltered = await fetch(`${BASE}/share/list?current=1&size=3`).then(r => r.json())
console.log('无筛选 total:', unfiltered.data.total, '| 首页标题:', unfiltered.data.records.map(r => r.title))
