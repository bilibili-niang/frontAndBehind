// @ts-nocheck
/** 取任务 64560bce... 全部 12 条 id → ids-task.json */
import fs from 'node:fs'
const r = JSON.parse(fs.readFileSync('Z:/frontAndBehind/.temp/tmdb-rematch/all-task.json','utf8'))
const ids = r.data.records.filter(x => x.taskId === '64560bce4d5341a4aef46365a569c6a6').map(x => x.id)
fs.writeFileSync('Z:/frontAndBehind/.temp/tmdb-rematch/ids-task.json', JSON.stringify(ids, null, 1))
console.log('task ids:', ids.length)
console.log(JSON.stringify(ids))
