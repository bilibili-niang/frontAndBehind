# 海报错挂修复实施（0929）

排查结论见 `../poster-mismatch-investigate/readme.md`。用户批复「实施」后落地三层修复中的两层：

## 1. 代码守卫（防复发）

`backend/apps/crossPlatformBackend/src/service/Share/TmdbMetaService/index.ts`：

- 新增导出纯函数 `guardFirstHitByTitle(query, item)`：`enrichByTitle` 选中搜索首位前做标题相似度校验——`dice>=0.3` 或包含关系（双比对 zh 标题与 originalTitle），不过线拒绝并按未找到处理；对齐 `AiReviewService/enrich.ts` game 路由 0920 同款口径。
- 单测 `backend/.test/crossPlatformBackend/unit/service/tmdb-enrich-title-guard.test.ts` 9 例全绿（黄海拒绝回归/同名放行/跨语言 Breaking Bad/副标题包含/拼写变体 dice/双拒落 notFound/集成断言详情请求类型）；`unit/service/` 全量回归 143/143 绿。

## 2. 黄海个案清创（生产库，已生效）

目标锚点回源确认：**黄海 = tmdb:57361 (movie, 2010, 황해, poster=/1CYn8ibBTnbdNJnVNWAswQShvEJ.jpg)**，movie 搜索首位即正确答案（popularity 假说实锤：此前输给 tv 首位黄金神威）。

两段式（两层模型都要改，works 作品页读 film 层、首页/详情读 item 层）：

| 脚本 | 动作 | 结果 |
|------|------|------|
| `fix-huanghai.mts` | item 层：磁力行 `manualBind(57361)` 改锚（tmdbMeta/manualMatch=true/失效 q:黄海 缓存）；`e:` 条目新建时自动收编 `t:黄海` 别名条目；3 条标题党 QUARK 的证据边原地改挂（share 行身份不动）；旧条目 `e:tmdb:259882:0`/`t:黄海:movie:0` 空后硬删 | 6 边归一 ✓ 缓存清 ✓ |
| `fix-huanghai-film.mts` | film 层：6 条资源走 `filmService.attachShareFilms`（正规挂接入口）挂 tmdb:57361（磁力=主绑定边，其余 5 条=works 证据边带原文件树路径）；259882 旧 film 行摘边→刷计数→硬删 | 57361 边数 6 ✓ 旧行已删 ✓ |

设计要点：三条标题党（罪恶之渊/债务人的妻子/初音岛）的资源行 tmdbMeta 是各自正确身份，**只挪作品证据边不动身份**（架构语义：边=内容事实，主绑定=资源身份）；磁力行是唯一身份错绑的行（tmdbMeta=黄金神威），走 manualBind。

## 验证

- `GET /api/share/works/57361` → head=黄海 2010 poster 正确 rating 7.359，versions=6（磁力 26.47GB 活链置顶）；`/works/259882` → versions=0
- 浏览器实测 `localhost:3300/pkg-admin/#/share/work/e:tmdb:57361`：海报/年份/评分/简介（黄海真剧情）全部正确，版本卡黄海海报渲染正常

## 快照与回滚

- `fix-log-*.json`：item 层执行前 6 条边的 share 行快照（tmdbMeta/title/manualMatch + 边 evidence）
- `fix-film-log-*.json`：film 层执行前 259882 旧 film 行全量
- 回滚（正常不需要）：按快照恢复 share 行 → 重建旧 item/film 行与边；守卫代码 revert 单 commit

## 遗留（未做，属存量体检范畴）

- 全站 dice=0 的 2593 条 tmdb 条目中已知疑似同类错配：「小镇→Gravity Falls」等，需「mediaType 与 kind 冲突 + 回源抽验」组合排查，建议单独需求
- works 版本卡 `title` 字段仍是资源行标题（标题党名），前端已用条目标题渲染，后端字段未改
