for (const [n, u] of [['qq', 'https://www.qq.com'], ['baidu', 'https://www.baidu.com'], ['api站', 'https://api.fight4beauty.com/']]) {
  try {
    const r = await fetch(u, { signal: AbortSignal.timeout(8000) })
    console.log(n + ': HTTP ' + r.status)
  } catch (e: any) {
    console.log(n + ': FAIL ' + String(e?.cause?.code || e?.message).slice(0, 50))
  }
}
