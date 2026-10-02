const fs=require('fs');
const norm=s=>String(s).trim().replace(/\/+$/,'');
let fail=0;
for(const b of process.argv.slice(2)){
  const batch=JSON.parse(fs.readFileSync(`batches/batch-${b}.json`,'utf8'));
  const rev=JSON.parse(fs.readFileSync(`identified/batch-${b}.review.json`,'utf8'));
  const problems=[];
  const batchIds=batch.resources.map(r=>r.id);
  const revIds=rev.results.map(r=>r.shareId);
  if(rev.batchId!==`batch-${b}`)problems.push('batchId mismatch: '+rev.batchId);
  const missing=batchIds.filter(id=>!revIds.includes(id));
  const extra=revIds.filter(id=>!batchIds.includes(id));
  const dup=revIds.filter((id,i)=>revIds.indexOf(id)!==i);
  if(missing.length)problems.push('missing ids: '+missing.join(','));
  if(extra.length)problems.push('extra ids: '+extra.join(','));
  if(dup.length)problems.push('dup ids: '+dup.join(','));
  const byId=new Map(batch.resources.map(r=>[r.id,r]));
  for(const res of rev.results){
    const src=byId.get(res.shareId);
    if(!src)continue;
    if(!res.review||typeof res.review.kind!=='string')problems.push(res.shareId+' bad review');
    const lines=new Set((src.treeText||'').split('\n').map(norm).filter(Boolean));
    for(const w of (res.works||[])){
      for(const p of (w.paths||[])){
        if(!lines.has(norm(p)))problems.push(res.shareId+' path not in tree: ['+p+']');
      }
    }
    if(src.tmdbMeta&&res.review.match==='not_applicable')problems.push(res.shareId+' tmdbMeta present but na');
    if(!src.tmdbMeta&&res.review.match!=='not_applicable')problems.push(res.shareId+' no tmdbMeta but match='+res.review.match);
  }
  console.log(`batch-${b}: results=${rev.results.length} works=${rev.results.reduce((s,r)=>s+(r.works||[]).length,0)} problems=${problems.length}`);
  for(const p of problems)console.log('  - '+p);
  fail+=problems.length;
}
process.exit(fail?1:0);
