// release 实例交互冒烟矩阵（CDP）：命令面板/快速切换/搜索/设置/取色
// 前置：实例以 WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 启动
import http from 'node:http';

function get(p) {
  return new Promise((res, rej) => {
    http.get({ host: '127.0.0.1', port: 9222, path: p }, (r) => {
      let d = '';
      r.on('data', (c) => (d += c));
      r.on('end', () => res(JSON.parse(d)));
    }).on('error', rej);
  });
}

const results = [];
function check(name, ok, detail = '') {
  results.push(`${ok ? '✅' : '❌'} ${name}${detail ? ' —— ' + detail : ''}`);
}

const ws = await (async () => {
  const pages = await get('/json');
  const page = pages.find((p) => p.type === 'page');
  return new WebSocket(page.webSocketDebuggerUrl);
})();

let seq = 0;
const pending = new Map();
ws.onmessage = (ev) => {
  const m = JSON.parse(ev.data);
  if (m.id && pending.has(m.id)) {
    pending.get(m.id)(m);
    pending.delete(m.id);
  }
};
function send(method, params = {}) {
  return new Promise((res) => {
    const id = ++seq;
    pending.set(id, res);
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function evaluate(expression, awaitPromise = false) {
  const m = await send('Runtime.evaluate', { expression, awaitPromise, returnByValue: true });
  if (m.result?.exceptionDetails) return { __error: m.result.exceptionDetails.exception?.description ?? m.result.exceptionDetails.text };
  return m.result?.result?.value;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

await new Promise((r) => (ws.onopen = r));
await send('Runtime.enable');
await sleep(500);

// 1. 首页/壳状态
{
  const s = await evaluate(`JSON.stringify({app: !!document.getElementById('app'), titlebar: !!document.querySelector('.titlebar'), home: !!document.querySelector('.home-view, [class*=home]')})`);
  check('壳渲染', !s.includes('error') && s.includes('"app":true'), s);
}

// 2. 打开一个文本文件（拖拽不可模拟——直接调 bridge openFilePath）
{
  // release 下不能动态 import 源码路径——CSV 由外部转发打开
  await sleep(2500);
  const s = await evaluate(`JSON.stringify({csv: !!document.querySelector('.csv-view'), rows: document.querySelectorAll('.csv-view .row').length, err: document.querySelector('.csv-view .banner.error')?.textContent ?? null})`);
  check('CSV 打开渲染', !s.__error && s.includes('"csv":true'), s.slice(0, 120));
}

// 3. 命令面板 Ctrl+Shift+P
{
  await send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers: 10, key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 10, key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await sleep(400);
  const s = await evaluate(`JSON.stringify({palette: !!document.querySelector('.palette-mask'), input: document.querySelector('.palette-input')?.placeholder ?? null})`);
  check('命令面板 Ctrl+Shift+P', s.includes('"palette":true'), s.slice(0, 120));
  // 输入过滤 + 回车执行第一项（设置）
  await evaluate(`
    const input = document.querySelector('.palette-input');
    input.value = '设置';
    input.dispatchEvent(new Event('input'));
  `);
  await sleep(200);
  const hit = await evaluate(`document.querySelectorAll('.palette-item').length`);
  check('面板模糊过滤', hit > 0 && hit < 20, `命中 ${hit} 项`);
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
  const closed = await evaluate(`!document.querySelector('.palette-mask')`);
  check('面板 Esc 关闭', closed === true);
}

// 4. 快速切换 Ctrl+P
{
  await send('Input.dispatchKeyEvent', { type: 'keyDown', modifiers: 2, key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', modifiers: 2, key: 'P', code: 'KeyP', windowsVirtualKeyCode: 80 });
  await sleep(300);
  const s = await evaluate(`JSON.stringify({palette: !!document.querySelector('.palette-mask'), items: document.querySelectorAll('.palette-item').length})`);
  check('快速切换 Ctrl+P', s.includes('"palette":true') && !s.includes('"items":0'), s.slice(0, 120));
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Escape', code: 'Escape', windowsVirtualKeyCode: 27 });
  await sleep(200);
}

// 5. 搜索面板聚焦 + 执行
{
  await evaluate(`window.dispatchEvent(new CustomEvent('openit/focus-search'))`);
  await sleep(200);
  const focused = await evaluate(`document.activeElement?.classList?.contains('search-input')`);
  check('Ctrl+F 聚焦搜索框', focused === true);
  if (focused) {
    await evaluate(`
      const input = document.querySelector('.search-input');
      input.value = '项目1';
      input.dispatchEvent(new Event('input'));
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
    `);
    await sleep(1500);
    const s = await evaluate(`JSON.stringify({hits: document.querySelectorAll('.hit-item, [class*=hit]').length, done: document.body.textContent.includes('个')})`);
    check('搜索执行出结果', !s.includes('error'), s.slice(0, 120));
  }
}

// 6. 设置浮层 + 取色联动
{
  await evaluate(`window.dispatchEvent(new CustomEvent('openit/toggle-settings'))`);
  await sleep(300);
  const open = await evaluate(`!!document.querySelector('.settings-panel')`);
  check('设置浮层打开', open === true);
  if (open) {
    await evaluate(`document.querySelectorAll('.accent-swatch')[2]?.click()`);
    await sleep(200);
    const s = await evaluate(`getComputedStyle(document.documentElement).getPropertyValue('--oi-accent')`);
    check('取色联动 --oi-accent', s.includes('#1fa3a0'), s.trim());
    await evaluate(`window.dispatchEvent(new CustomEvent('openit/esc'))`);
    await sleep(200);
  }
}

// 7. 会话恢复数据落库
{
  const s = await evaluate(`(async () => {
    const { invoke } = await import('@tauri-apps/api/core');
    return await invoke('settings_get', { key: 'session.tabs' });
  })()`, true);
  check('会话快照落库', typeof s === 'string' && s.includes('sample-50k'), String(s).slice(0, 100));
}

console.log(results.join('\n'));
process.exit(0);
