// 十二猴子资源重新上架脚本（2026-10-23，背景见 readme.md）
// 走生产管理 API 正规链路：登录 → POST /admin/share/batch-status（status 1→0）。
// 服务端 adminBatchSetStatus 成功后自动 invalidateWorksCache()，C 端聚合在一次重算时长内刷新。
const API = 'https://api.fight4beauty.com';
const SHARE_ID = 'fee69a8a6bb14556a9d7e1148e28dc95';

const login = await fetch(`${API}/api/user/login`, {
  method: 'post',
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ userName: 'icestone', password: 'icestone233' }),
}).then((r) => r.json());

if (!login.success) {
  console.error('login failed:', login.msg);
  process.exit(1);
}
const token = login.data?.token;
console.log('login ok, roles =', JSON.stringify(login.data?.roles));

const res = await fetch(`${API}/api/admin/share/batch-status`, {
  method: 'post',
  headers: { 'content-type': 'application/json', 'Blade-Auth': token },
  body: JSON.stringify({ ids: [SHARE_ID], status: 0 }),
}).then((r) => r.json());
console.log('batch-status(0) →', JSON.stringify(res));

// 验证：suggest 实时口径应能命中（title LIKE 公开口径已放行）
const sug = await fetch(`${API}/api/share/suggest?kw=${encodeURIComponent('十二猴子')}&_bust=${Date.now()}`).then((r) => r.json());
console.log('suggest after publish →', sug.data?.length, '条');
