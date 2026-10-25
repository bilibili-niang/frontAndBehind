// 从用户电脑收罗各类真实样本（每类取一个，<30MB）
import { readdirSync, statSync, existsSync, mkdirSync, copyFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const ROOTS = [
  'C:/Users/icestone/Desktop',
  'C:/Users/icestone/Downloads',
  'C:/Users/icestone/Documents',
];
const OUT = 'C:/Users/icestone/AppData/Local/Temp/openit-matrix';
mkdirSync(OUT, { recursive: true });

// 目标扩展名清单（registry 全 kind 覆盖）
const WANT = ['txt','log','md','json','csv','tsv','yml','yaml','xml','ini','conf','env','toml',
  'ts','tsx','js','jsx','mjs','rs','py','css','html','htm',
  'docx','xmind','pdf','png','jpg','jpeg','gif','webp','svg','bmp','ico',
  'zip','7z','rar','exe','dll','ttf','woff','woff2','db','sqlite','xlsx','pptx','doc','mp4','mp3','wav'];

function walk(dir, depth, found) {
  if (depth > 4 || found.count > 400) return;
  let entries;
  try { entries = readdirSync(dir, { withFileTypes: true }); } catch { return; }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === 'node_modules' || e.name === 'target') continue;
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, depth + 1, found);
    else {
      const ext = e.name.split('.').pop()?.toLowerCase() ?? '';
      if (WANT.includes(ext) && !found.byExt[ext]) {
        try {
          const st = statSync(p);
          if (st.size > 30 * 1024 * 1024) continue;
          found.byExt[ext] = { path: p, size: st.size };
          found.count++;
        } catch {}
      }
    }
  }
}

const found = { byExt: {}, count: 0 };
for (const r of ROOTS) walk(r, 0, found);
writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(found.byExt, null, 2));
const exts = Object.keys(found.byExt);
console.log('collected:', exts.length, 'formats:', exts.join(' '));
