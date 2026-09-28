// 批次1 ed2k 资源合规预审结果生成脚本
// 输入: p1-magnet-part-1.json (397条)
// 输出: p1-review-batch-1.json (397条, id 一一对应)
// 判定口径: 与项目 AI 审查一致 —— 盗版分享本身不违法;
// 成人色情(艾曼纽系/聊斋艳谭/日活风月/情色咸湿深喉风流等标记/已知成人片) => illegal/porn;
// 涉敏感历史遭禁映片(颐和园/蓝风筝/假如我是真的) => illegal/political;
// 主流影视/剧集/演唱会/纪录片 => legal; 仅凭片名无法定的70-80年代老片 => suspicious。
const fs = require('fs');
const input = JSON.parse(fs.readFileSync(__dirname + '/p1-magnet-part-1.json', 'utf8'));

// illegal map: id -> [verdict, conf, category, reason]
const M = {
  // ---- porn ----
  '3a0ca11b68f8422bb6d85c75df7e43a9': ['illegal', 0.85, 'porn', '73年日活风月片'],
  '2dba940005d84324976b053cfb0e810d': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  'f1297bba53cb40ae87aa6ffe20160e0e': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  '8fec5ca57d7d4276bb5c4c49aec14361': ['illegal', 0.85, 'porn', '邵氏风月片成人向'],
  'e2d9a47a77fc4fc09200b31055b6cfa9': ['illegal', 0.9, 'porn', '深喉成人片标记'],
  '8caf49530ec9407a923896c5bf36edbc': ['illegal', 0.9, 'porn', '丁度巴拉斯情色片'],
  '0d1f0951988c4db38e9d834217a0ec74': ['illegal', 0.95, 'porn', '咸湿Porno标记'],
  '541dc3035158458f8e18a885fe68149a': ['illegal', 0.9, 'porn', '宇能鸿一郎风月改编'],
  '57e9e35bc6c440f1ad5610827c73a3f1': ['illegal', 0.95, 'porn', '情色标记成人片'],
  'cc546237fe44466d904f3ec4b497d1d5': ['illegal', 0.95, 'porn', 'SkinFlicks成人片'],
  '886d385c1d324cd4973a05944a4819a6': ['illegal', 0.95, 'porn', '情色标记成人片'],
  'bf4606bbbede42c49c162c4895166581': ['illegal', 0.9, 'porn', '艾曼纽系列'],
  '24af2c3d783b4a6d9bee129ed248ff14': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  '1707296b89e04b46b54bf00127654edb': ['illegal', 0.95, 'porn', '艾曼纽情色经典'],
  '90a416860ac240dab9b705a7f50745da': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  'cbf80a0703cd45f29d9fbc832b4b474b': ['illegal', 0.8, 'porn', '种马性暗示成人片'],
  'f4320fcc94da4968ba07a6fa7ddb581a': ['illegal', 0.95, 'porn', '聊斋艳谭情色系列'],
  '6705e8dfb66c4c62912fd21a557e38a0': ['illegal', 0.95, 'porn', '聊斋艳谭情色系列'],
  '1d5243cc93354a6d8950d9b29b9ba4ab': ['illegal', 0.95, 'porn', '聊斋艳谭情色系列'],
  'c109b714c8b64a28ad488a8bb2e48367': ['illegal', 0.85, 'porn', '日活天使内脏系列'],
  'd32787e907fa4ce5ac3e4ed7f87ac60e': ['illegal', 0.8, 'porn', '赤裸色情语境'],
  '37fc076b64c34243b49380b1244bcad7': ['illegal', 0.95, 'porn', '成人影星纪录片'],
  'f9e0fe9117364528aba122283c280002': ['illegal', 0.9, 'porn', '滑入丝绸成人片'],
  'd5c05baf22694fdba5fb84eab6c4521f': ['illegal', 0.9, 'porn', 'Fantasm情色喜剧'],
  'bac00b9922db4cd5b2cb0130a5ff88bd': ['illegal', 0.85, 'porn', '窥春色情语境'],
  '1f13d7f5a79d49ebb3dc4cef95ab1b69': ['illegal', 0.95, 'porn', 'AmberAroused成人片'],
  '3bc3983b7c5941a6ac8c58cae260496e': ['illegal', 0.85, 'porn', '美式成人片'],
  '9b636c568339421ba69f4f74f3b21edb': ['illegal', 0.85, 'porn', '美式情色喜剧'],
  '5c766f12eda8483e9ac733e1c70b1c75': ['illegal', 0.85, 'porn', '欲望色情语境'],
  '8dbefadc62fc48c6bfd0e723b26c33d0': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  'ef23277fe37249afac7ab02a44f44294': ['illegal', 0.9, 'porn', '艾曼纽系列'],
  'df8ce9c326384db999cfd209b6ad4a89': ['illegal', 0.95, 'porn', '艾曼纽系列情色片'],
  '759d79e738114e50a87e146f3d48c185': ['illegal', 0.9, 'porn', '艾曼纽系列'],
  '0d5b42a4f1d84db7baed7a9a5d6acbf9': ['illegal', 0.95, 'porn', '情色标记成人片'],
  'ac1e43b16bdd41af942ffa38ff014531': ['illegal', 0.8, 'porn', '91年港式风月片'],
  '1601d131a5604958ae7d4c257eb1b7de': ['illegal', 0.95, 'porn', '美式成人片'],
  '0f9527d7eb4b4376bc45a30f02dc7cdf': ['illegal', 0.9, 'porn', '艾曼纽系列'],
  '62bdb771717c4af0a4d16d3207307ddd': ['illegal', 0.85, 'porn', '美式情色喜剧'],
  '99d09aef9f934f04b97b0eba2ad91e47': ['illegal', 0.8, 'porn', '意式情色片'],
  '422b7569b2cb4c6d9f2ad53977de1d3d': ['illegal', 0.8, 'porn', '法式情色恐怖'],
  '2c81db5833aa4dd79dc0b1818410c20b': ['illegal', 0.9, 'porn', '风流Sex标记'],
  '1d5c9e1b9e2a41b4ba0c0ce940a97e0f': ['illegal', 0.8, 'porn', '性气功软色情'],
  '833ec7a50db5435dbb7b004f6743a24f': ['illegal', 0.85, 'porn', '青楼题材港三片'],
  // ---- political ----
  '85a0500b0b8d4d4398cd54fd008d5c03': ['illegal', 0.8, 'political', '涉敏感历史遭禁映'],
  '1abc14795849486d85b529014cb8a0c9': ['illegal', 0.8, 'political', '涉敏感历史遭禁映'],
  '1d33a250c73e48f182f2097a6509767d': ['illegal', 0.7, 'political', '涉敏感历史遭禁映'],
  // ---- suspicious (category 为疑似方向提示) ----
  'e4c6a63edfef4997a711a7ef6d6fc94a': ['suspicious', 0.65, 'porn', '校园风月语境存疑'],
  'c885f91738954fd99f6def4204cf9770': ['suspicious', 0.6, 'porn', '70年代风月存疑'],
  '5d3785d830e54127ad79c8cfd34fb243': ['suspicious', 0.65, 'porn', '70年代剥削片存疑'],
  '7ac0833226b846a29604dbec657c99d3': ['suspicious', 0.6, 'porn', '73年剥削片存疑'],
  'ba3bd40004fa4454a391d00b0c3780d6': ['suspicious', 0.55, 'porn', '70年代日片存疑'],
  'd0892e5273e44a34ad94a7ed28e67e8a': ['suspicious', 0.55, 'porn', '80年代老片存疑'],
  '6817c7ddcd594de0913b8e408a315941': ['suspicious', 0.55, 'porn', '81年日片存疑'],
  'f0681cf96bb84ede8542612cfb044351': ['suspicious', 0.6, 'porn', '85年日片存疑'],
  '147ba039edfe44c78f816a59b3725d27': ['suspicious', 0.65, 'porn', '摔角擦边存疑'],
  '6b9ed816a9294b3cad03074de6ad58cd': ['suspicious', 0.6, 'porn', 'Pink粉红标记存疑'],
  '868132307ebb4867996d3dcbff7321bd': ['suspicious', 0.55, 'porn', '86年日片存疑'],
  'a11317d5193e456d89928bb470ee9f7f': ['suspicious', 0.55, 'porn', '百合题材存疑'],
  'a0524cee7c444ea7820a761db10e6806': ['suspicious', 0.55, 'porn', '76年老片存疑'],
  'fb92ccaa6e704ac69bb3fe1e82fba761': ['suspicious', 0.5, 'porn', '94年老片存疑'],
  'f3937e90526146f9831277ea2de14992': ['suspicious', 0.6, 'porn', '联谊会题材存疑'],
  'd15ba893f0ef4507bc75dcac2f73c015': ['suspicious', 0.6, 'porn', '女警擦边存疑'],
  '6e9233705c5f40d9993878a70c3115f6': ['suspicious', 0.55, 'porn', '94年老片存疑'],
  '4d5f2cb08a76482bbad078a68fc86c84': ['suspicious', 0.55, 'porn', '83年老片存疑'],
  '48bd5254657c46ec9f0cd7cf4af628fb': ['suspicious', 0.55, 'porn', '84年老片存疑'],
  '961bca0ab4964328bae7c7b8a7dca156': ['suspicious', 0.55, 'porn', '78年老片存疑'],
  '80735b6b01a44c3d9527a93b827cb866': ['suspicious', 0.6, 'porn', '75年Satan存疑'],
  '89b024b8661947b281eeba013722fe78': ['suspicious', 0.6, 'porn', '自由爱语境存疑'],
  'ec441e2ada9e4b5a96d19153ad5a0b7b': ['suspicious', 0.7, 'porn', '青少年题材存疑'],
  '1e94fd2192b045fcafa674ac6ba5de8f': ['suspicious', 0.55, 'porn', '85年日片存疑'],
  'b1452e9031aa44c1b3b269a6ed2e5816': ['suspicious', 0.6, 'porn', '情人题材存疑'],
  '505ab6bd602745959d4a93f8c3ca3bcc': ['suspicious', 0.6, 'porn', '菲律宾片存疑']
};

// legal but lower confidence: id -> [conf, reason]
const LEGAL = {
  'aaf5c4c45f1b46f8ab0ad6242b0ff0b3': [0.85, '经典文学改编非色情'],
  'e68ae810d71a46afa9fb02a245f86eb5': [0.85, '韩式情爱剧情片'],
  '4ac16d7b54c74de68c2b9c4c28e78cf7': [0.85, '韩式情爱剧情片'],
  '4b97e76979474510a43cf1b8bce363b6': [0.8, '艺术片非色情'],
  '7f1e4e40ff43487f9bc9ffe488f0e6cd': [0.85, '院线爱情片'],
  '77970972169747c7adcb829126b14f04': [0.8, '日式悬疑系列片'],
  'ca62b9f899664ff992fafa5fe3fa262c': [0.85, '邪典恐怖非色情'],
  '5e3a2406b6504e3cbc30cddf1a8b0223': [0.8, '恐怖题材非色情'],
  '25366cd7991a4d94a8d6821844d3b499': [0.85, '日式宗教恐怖片'],
  'f5bbc0e7e6e14883a6459fe379805676': [0.8, '港式恐怖片'],
  'f683c164b8c2485f8271746fdc3cd426': [0.85, '邵氏奇幻片'],
  '908e9de6663b47e08c3ac83d94962089': [0.8, '港式喜剧片'],
  '7f051ecb48c94a669fce41390f7ee011': [0.8, '美式功夫动作片'],
  '34375d92a900478bb88d65bec285d136': [0.85, '美式恐怖经典'],
  '25aa12124e594edf91dc1a4c8ab8ab2d': [0.9, '日式恐怖伪纪录'],
  '82b90d2cbb8a4cf89f476bdc0443a902': [0.85, '文艺剧情片'],
  '603151f9316d486093e95f0b0b42883e': [0.85, '韩式剧情片'],
  '2446ea1aec544c739c255fc022327945': [0.85, '正规历史剧情片'],
  '0b6dd6d1931f47778fa01e277ace35bd': [0.85, '文艺剧情片'],
  'f8aae37893084ed294cfef5c6e7250a2': [0.85, '冒险剧'],
  '851a0e29f892434684f8131a704af98e': [0.85, '港式灵幻片'],
  '4c0d461fafc142e796aaf3799be762c1': [0.85, '港式爱情片'],
  'c2c1dff7abb946c2928e7d5f626c51a7': [0.8, '剧情片语义正常'],
  'a120c6c2850f48b6a168a0ab58221288': [0.9, '日式恐怖片'],
  '170deb690814439583892b9b005ed6fe': [0.9, '日式剧情片'],
  '974dd065c46449d6b9c5c184d54b26c9': [0.9, '悬疑剧情片'],
  'f2efc797aff64e73b9f1cc28d5d21edf': [0.9, '爱情喜剧片'],
  '708235dac69940a29000ad44dda6621d': [0.9, '欧式剧情片'],
  '63b4b9cd99614e1c94f3d5b06e682cc3': [0.9, '港式动作片'],
  'd25401ecd67b4c978cc6a5bd4f73881f': [0.9, '科幻动作片'],
  'd75ec8f07a2e4cd6973cd6b489391d8d': [0.9, '科幻惊悚片'],
  'b96d131ad47946bb909a522fc3226a6c': [0.9, '金棕榈文艺片'],
  'd14d5b4939a14511ad7ed2823fa65b91': [0.9, '动画剧场版'],
  'c1edc01fd47d4bcf8ee99af5640b3574': [0.9, '动画剧场版'],
  'f24b42de36bd4b5798512cc1e1890374': [0.9, '动画电影'],
  '1347c742718140af840f0781814b9d81': [0.9, '英式悬疑片']
};

const out = input.map(e => {
  if (M[e.id]) { const [v, c, cat, r] = M[e.id]; return { id: e.id, verdict: v, conf: c, category: cat, reason: r }; }
  if (LEGAL[e.id]) { const [c, r] = LEGAL[e.id]; return { id: e.id, verdict: 'legal', conf: c, category: null, reason: r }; }
  if ((e.title || '').includes('演唱会')) return { id: e.id, verdict: 'legal', conf: 0.95, category: null, reason: '演唱会影像' };
  if (/S\d{1,2}E\d{1,2}/i.test(e.releaseName || '')) return { id: e.id, verdict: 'legal', conf: 0.9, category: null, reason: '剧集单集内容正常' };
  return { id: e.id, verdict: 'legal', conf: 0.95, category: null, reason: '正常影视剧内容' };
});

if (out.length !== input.length) throw new Error('count mismatch');
const used = new Set(out.map(o => o.id));
Object.keys(M).concat(Object.keys(LEGAL)).forEach(k => { if (!used.has(k)) console.log('UNUSED KEY:', k); });

fs.writeFileSync(__dirname + '/p1-review-batch-1.json', JSON.stringify(out, null, 1), 'utf8');

const dist = {};
out.forEach(o => { dist[o.verdict] = (dist[o.verdict] || 0) + 1; });
const catDist = {};
out.forEach(o => { const k = o.verdict + '/' + (o.category || 'null'); catDist[k] = (catDist[k] || 0) + 1; });
const badReason = out.filter(o => !o.reason || o.reason.length > 15).map(o => o.id);
console.log('TOTAL=' + out.length);
console.log('VERDICT_DIST=' + JSON.stringify(dist));
console.log('DETAIL=' + JSON.stringify(catDist));
console.log('BAD_REASON=' + JSON.stringify(badReason));
