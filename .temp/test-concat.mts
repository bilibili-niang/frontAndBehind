// 验证 stripConcatUrlTail 对 daba02 记录的拼接 URL 的处理
const v = 'https://pan.quark.cn/s/dd94d5e6f89c%E7%99%BE%E5%BA%A6%EF%BC%9Ahttps://pan.baidu.com/s/1vFYjHG_CpoIn1fxzxcqbgA';
let decoded = v;
try { decoded = decodeURIComponent(v); } catch {}
console.log('decoded:', decoded);
const secondHttp = decoded.indexOf('http', 8);
console.log('secondHttp:', secondHttp);
if (secondHttp > 8) console.log('cut:', v.slice(0, Math.round(secondHttp * (v.length / decoded.length))));
