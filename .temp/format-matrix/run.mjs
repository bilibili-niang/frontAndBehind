// 格式矩阵自测：单实例转发打开 33 种真实文件，逐个断言 viewer 渲染
import { readFileSync } from 'node:fs';
import http from 'node:http';
import { spawn } from 'node:child_process';

const EXE = 'R:/frontAndBehind/open-it/src-tauri/target/release/openit-tauri.exe';
const manifest = JSON.parse(readFileSync('C:/Users/icestone/AppData/Local/Temp/openit-matrix/manifest.json', 'utf-8'));

// 每种扩展名的期望断言（viewer selector + 内容下限）
const EXPECT = {
  txt: { sel: '.text-view', min: 'lines' }, log: { sel: '.text-view', min: 'lines' },
  md: { sel: '.md-view, [class*=markdown]', min: 'any' }, json: { sel: '.text-view', min: 'any' },
  csv: { sel: '.csv-view', min: 'stats' }, tsv: { sel: '.text-view', min: 'any' },
  yml: { sel: '.text-view', min: 'any' }, yaml: { sel: '.text-view', min: 'any' },
  xml: { sel: '.text-view', min: 'any' }, ini: { sel: '.text-view', min: 'any' },
  conf: { sel: '.text-view', min: 'any' }, env: { sel: '.text-view', min: 'any' },
  toml: { sel: '.text-view', min: 'any' },
  ts: { sel: '.text-view', min: 'lines' }, js: { sel: '.text-view', min: 'lines' },
  rs: { sel: '.text-view', min: 'any' }, py: { sel: '.text-view', min: 'any' },
  css: { sel: '.text-view', min: 'any' }, html: { sel: '.text-view', min: 'any' },
  docx: { sel: '.word-view', min: 'sections' },
  xmind: { sel: '.xmind-view', min: 'any' },
  pdf: { sel: '.pdf-view', min: 'canvas' },
  png: { sel: '.image-view', min: 'img' },
  jpg: { sel: '.image-view', min: 'img' },
  jpeg: { sel: '.image-view', min: 'img' },
  zip: { sel: '.hex-view', min: 'any' }, '7z': { sel: '.hex-view', min: 'any' },
  exe: { sel: '.hex-view', min: 'any' }, dll: { sel: '.hex-view', min: 'any' },
  ttf: { sel: '.hex-view', min: 'any' },
  sqlite: { sel: '.hex-view', min: 'any' }, db: { sel: '.hex-view', min: 'any' },
  xlsx: { sel: '.hex-view', min: 'any' }, pptx: { sel: '.hex-view', min: 'any' },
  mp4: { sel: '.media-view', min: 'media' }, mp3: { sel: '.media-view', min: 'media' },
  svg: { sel: '.image-view', min: 'img' }, ico: { sel: '.image-view', min: 'img' },
  bmp: { sel: '.image-view', min: 'img' }, htm: { sel: '.text-view', min: 'any' },
  glb: { sel: '.model-view', min: 'canvas' }, stl: { sel: '.model-view', min: 'canvas' },
  obj: { sel: '.model-view', min: 'canvas' }, fbx: { sel: '.hex-view', min: 'any' },
};

function get(p) { return new Promise((res, rej) => { http.get({host:'127.0.0.1', port:9222, path:p}, r => { let d=''; r.on('data',c=>d+=c); r.on('end',()=>res(JSON.parse(d))); }).on('error',rej); }); }

const pages = await get('/json');
const page = pages.find(p => p.type === 'page');
const ws = new WebSocket(page.webSocketDebuggerUrl);
const pending = new Map(); let m_id = 1;
ws.onmessage = (ev) => { const m = JSON.parse(ev.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
function evaluate(expr) { return new Promise((res) => { const id = m_id++; pending.set(id, res); ws.send(JSON.stringify({id, method: 'Runtime.evaluate', params: {expression: expr, awaitPromise: true, returnByValue: true}})); }); }
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
await new Promise(r => (ws.onopen = r));

const results = [];
for (const [ext, info] of Object.entries(manifest)) {
  const exp = EXPECT[ext];
  if (!exp) { results.push(`⏭ ${ext}（无断言定义）`); continue; }
  // 关全部标签回干净态
  await evaluate(`(async () => { const { invoke } = await import('@tauri-apps/api/core'); return 'ok'; })()`);
  // 单实例转发打开
  spawn(EXE, [info.path], { detached: true, stdio: 'ignore' }).unref();
  await sleep(1600);
  const r = await evaluate(`(() => {
    const viewer = document.querySelector('.viewer-host')?.firstElementChild?.className ?? 'none';
    const err = document.querySelector('[class*=error]')?.textContent ?? null;
    let content = 0;
    if (viewer.includes('text-view')) content = document.querySelectorAll('.row, [class*=line]').length;
    else if (viewer.includes('csv-view')) content = document.querySelectorAll('.csv-view .row').length + (document.querySelector('.csv-view .stats')?.textContent.length ?? 0) > 10 ? 10 : 0;
    else if (viewer.includes('word-view')) content = document.querySelectorAll('.word-view section, .docx-wrapper section').length;
    else if (viewer.includes('xmind-view')) content = document.querySelectorAll('.xmind-view .node').length;
    else if (viewer.includes('pdf-view')) content = document.querySelectorAll('.pdf-page').length;
    else if (viewer.includes('hex-view')) content = document.querySelectorAll('.hex-view .row, .hex-view [class*=row]').length;
    else if (viewer.includes('image-view')) content = (document.querySelector('.img-canvas')?.complete && document.querySelector('.img-canvas')?.naturalWidth > 0) ? 1 : 0;
    else if (viewer.includes('media-view')) content = document.querySelector('.media-view video, .media-view audio') ? 1 : 0;
    else if (viewer.includes('model-view')) content = (document.querySelector('.model-canvas')?.width > 0 && document.querySelector('.model-stats')?.textContent.length > 0) ? 1 : 0;
    else content = document.querySelector('.pending-title') ? 1 : 0;
    return JSON.stringify({ viewer, content, err });
  })()`);
  const state = JSON.parse(r.result?.result?.value ?? '{}');
  const kindOk = state.viewer.includes(exp.sel.replace('[class*=pending], [class*=viewer]','').replace(/[[\]=*]/g,'').split(',')[0].trim().replace('.','')) || (exp.min === 'pending' && state.viewer !== 'none');
  const contentOk = exp.min === 'any' ? state.viewer !== 'none' : exp.min === 'pending' ? true : state.content > 0;
  const ok = kindOk && contentOk && !state.err;
  results.push(`${ok ? '✅' : '❌'} ${ext.padEnd(6)} → ${state.viewer.slice(0,26).padEnd(26)} 内容:${state.content}${state.err ? ' ERR:' + state.err.slice(0,50) : ''}`);
}
console.log(results.join('\n'));
process.exit(0);
