const stripConcatUrlTail = (value: string): string => {
  let decoded = value
  try { decoded = decodeURIComponent(value) } catch {}
  const secondHttp = decoded.indexOf('http', 8)
  if (secondHttp > 8) {
    const cutRaw = Math.round(secondHttp * (value.length / decoded.length))
    return value.slice(0, cutRaw).replace(/%[0-9A-Fa-f]{0,2}$/, '')
  }
  return value
}
const v = 'https://pan.quark.cn/s/dd94d5e6f89c%E7%99%BE%E5%BA%A6%EF%BC%9Ahttps://pan.baidu.com/s/1vFYjHG_CpoIn1fxzxcqbgA';
console.log(stripConcatUrlTail(v));
