const t1 = '乘风2025(别名:乘风破浪的姐姐 第六季)'
const t2 = '乘风2025（别名：乘风破浪的姐姐 第六季）'
const re = /^(.*)（?别名[:：]([^）)]+)）?$/
for (const t of [t1, t2]) {
  const m = t.match(re)
  console.log(t, '=>', m ? [m[1], m[2]].join(' | ') : 'NO MATCH')
}
