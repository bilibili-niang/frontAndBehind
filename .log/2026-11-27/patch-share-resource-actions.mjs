/** Literal 盲区批 AA：ShareResourceActions 文案三语化（CRLF 文件，锚点均单行）。 */
import fs from 'node:fs'

const p = 'Z:/frontAndBehind/frontApps/apps/admin/src/components/ShareResourceActions/index.tsx'
let src = fs.readFileSync(p, 'utf8')
const A = 'shareAdmin.actions.'
const missed = []
const rep = (from, to) => {
  if (!src.includes(from)) {
    missed.push(from)
    return
  }
  src = src.split(from).join(to)
}

rep("import { computed, defineComponent, ref, type PropType, type VNode } from 'vue'",
    "import { computed, defineComponent, ref, type PropType, type VNode } from 'vue'\r\nimport { useI18n } from 'vue-i18n'")
rep('  setup(props) {\r\n    const permissionStore = usePermissionStore()',
    '  setup(props) {\r\n    // 异步任务回调形参里有 t=total，翻译函数取别名 tr 防止遮蔽\r\n    const { t: tr } = useI18n()\r\n    const permissionStore = usePermissionStore()')

// 链接检测
rep("emptyMessage: '没有待检测的链接'", `emptyMessage: tr('${A}linkNoPending')`)
rep("runningLabel: '链接检测中'", `runningLabel: tr('${A}linkRunning')`)
rep('`链接检测中 ${c}/${t}（有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}）…`',
    `tr('${A}linkProgress', { c, t, valid: s.valid, invalid: s.invalid, error: s.error })`)
rep('`检测完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${t} 条`',
    `tr('${A}linkDone', { valid: s.valid, invalid: s.invalid, error: s.error, total: t })`)

// 文件树刷新
rep("emptyMessage: '没有可刷新的资源'", `emptyMessage: tr('${A}treeNoPending')`)
rep("runningLabel: '文件树刷新中'", `runningLabel: tr('${A}treeRunning')`)
rep('`文件树刷新中 ${c}/${t}（更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}）…`',
    `tr('${A}treeProgress', { c, t, updated: s.updated, unchanged: s.unchanged, failed: s.failed })`)
rep('`文件树刷新完成：更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}，共 ${t} 条`',
    `tr('${A}treeDone', { updated: s.updated, unchanged: s.unchanged, failed: s.failed, total: t })`)

// TMDB 异步任务
rep("emptyMessage: '没有可匹配的记录'", `emptyMessage: tr('${A}tmdbNoPending')`)
rep("runningLabel: 'TMDB 匹配中'", `runningLabel: tr('${A}tmdbRunning')`)
rep('`TMDB 匹配中 ${c}/${t}${step?.stepLabel ? `：${step.stepLabel}` : ""}（成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}）…`',
    `tr('${A}tmdbProgress', { c, t, step: step?.stepLabel ? \`：\${step.stepLabel}\` : '', success: s.enriched, notFound: s.notFound, failed: s.failed })`)
rep('`TMDB 匹配完成：成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}，共 ${t} 条`',
    `tr('${A}tmdbDone', { success: s.enriched, notFound: s.notFound, failed: s.failed, total: t })`)

// 上下架
rep("const label = next === SHARE_STATUS.OFFLINE ? '下架' : '上架'",
    `const label = tr(next === SHARE_STATUS.OFFLINE ? '${A}offline' : '${A}online')`)
rep('message.success(`已${label}`)', `message.success(tr('${A}statusDone', { label }))`)
rep("'确认下架'", `tr('${A}offlineTitle')`)
rep('下架后该资源将从资源广场隐藏，已获知的链接仍可访问。', `{tr('${A}offlineBody')}`)
rep('可随时通过「上架」重新发布。', `{tr('${A}offlineWarn')}`)

// 硬删除（保留 <b> 加粗语义）
rep("'确认硬删除'", `tr('${A}hardTitle')`)
rep('将对「{props.record.title || props.record.id}」执行<b>物理删除</b>，资源行、文件树、',
    `{tr('${A}hardLead', { name: props.record.title || props.record.id })}<b>{tr('${A}hardBold')}</b>，{tr('${A}hardBody1')}`)
rep('条目与标签关联一并清除，', `{tr('${A}hardBody2')}`)
rep('不可恢复。', `{tr('${A}hardWarn')}`)
rep('被其他资源共用的条目与全局影片元数据缓存会保留，投诉记录留存审计。', `{tr('${A}hardBody3')}`)
rep("'彻底删除'", `tr('${A}hardOk')`)

// 通用确认 / 重新匹配 TMDB
rep("cancelText: '取消'", "cancelText: tr('common.cancel')")
rep("'重新匹配 TMDB'", `tr('${A}rematchTitle')`)
rep('将重新探测该资源的网盘真实标题/文件树，并用真实标题匹配 TMDB 官方条目。', `{tr('${A}rematchBody')}`)
rep('注意：会覆盖现有影片元数据，已正确匹配的记录也会被重新匹配。', `{tr('${A}rematchWarn')}`)
rep("'开始匹配'", `tr('${A}rematchOk')`)

// 多来源刮削
rep('message.success(`${label} 刮削完成`)', `message.success(tr('${A}metaDone', { source: label }))`)
rep("{ source: 'tmdb', label: 'TMDB', desc: '影视/动漫覆盖最全，按标题精细匹配（推荐）' }",
    `{ source: 'tmdb', label: 'TMDB', desc: tr('${A}metaTmdbDesc') }`)
rep("{ source: 'anilist', label: 'AniList', desc: '动漫条目优先，按标题取首个结果' }",
    `{ source: 'anilist', label: 'AniList', desc: tr('${A}metaAnilistDesc') }`)
rep("{ source: 'bangumi', label: 'Bangumi', desc: 'Bangumi 词条（含漫画/轻小说），需已配置反向代理' }",
    `{ source: 'bangumi', label: 'Bangumi', desc: tr('${A}metaBangumiDesc') }`)
rep("{ source: 'game', label: 'RAWG', desc: '游戏资源元数据库（The Last of Us 等）' }",
    `{ source: 'game', label: 'RAWG', desc: tr('${A}metaGameDesc') }`)
rep("{ source: 'douban', label: '豆瓣', desc: '中文书籍/漫画覆盖天花板，按标题取首个结果' }",
    `{ source: 'douban', label: '豆瓣', desc: tr('${A}metaDoubanDesc') }`)
rep("{ source: 'googlebooks', label: 'Google Books', desc: '国际书籍库，按标题取首个结果' }",
    `{ source: 'googlebooks', label: 'Google Books', desc: tr('${A}metaGoogleBooksDesc') }`)
rep('`${label} 刮削`', `tr('${A}metaPickTitle', { source: label })`)
rep('将用资源标题在 {label} 搜索并采用首个匹配结果。', `{tr('${A}metaPickBody', { source: label })}`)
rep('注意：会覆盖现有影片元数据；自动匹配可能出错，可随时改用「手动匹配」纠正。', `{tr('${A}metaPickWarn')}`)
rep("'开始刮削'", `tr('${A}metaPickOk')`)
rep("title: '选择刮削来源'", `title: tr('${A}metaSourceTitle')`)
rep("title: '手动匹配媒体信息'", `title: tr('${A}manualMatchTitle')`)

// 恢复自动匹配
rep("'恢复自动匹配'", `tr('${A}autoTitle')`)
rep('将清除该资源的手动匹配主绑定，随后按网盘真实标题重新自动匹配 TMDB（后台任务，进度见消息提示）。', `{tr('${A}autoBody')}`)
rep('手动添加的其它作品关联会保留；自动匹配基于网盘标题，标题党资源可能不准，可再次手动匹配纠正。', `{tr('${A}autoWarn')}`)

// 菜单 / 按钮
rep("isLinkInvalid ? '复活验证' : '检测链接'", `isLinkInvalid ? tr('${A}reviveCheck') : tr('shareAdmin.toolbar.checkLinks')`)
rep("label: '更新文件树'", `label: tr('${A}updateTree')`)
rep("label: '刮削'", `label: tr('${A}scrape')`)
rep("props.record.manualMatch ? '重新手动匹配' : '手动匹配'", `props.record.manualMatch ? tr('${A}matchAgain') : tr('${A}matchManual')`)
rep("aiReviewing.value ? 'AI 识别中' : 'AI 识别'", `aiReviewing.value ? tr('${A}aiReviewing') : tr('${A}aiReview')`)
rep("label: '自动匹配'", `label: tr('${A}autoMatch')`)
rep("label: '保存到网盘'", `label: tr('${A}saveToDrive')`)
rep("label: '编辑标签'", `label: tr('${A}editTags')`)
rep("label: '恢复'", `label: tr('${A}restore')`)
rep("label: '删除', danger: true", `label: tr('${A}delete'), danger: true`)
rep("label: '硬删除', danger: true", `label: tr('shareAdmin.action.hardDelete'), danger: true`)
rep('>更多操作</Button>', `>{tr('${A}moreActions')}</Button>`)
rep('>管理员操作</span>', `>{tr('${A}adminActions')}</span>`)
rep('              更新文件树\r\n', `              {tr('${A}updateTree')}\r\n`)
rep('                下架\r\n', `                {tr('${A}offline')}\r\n`)
rep('                保存到网盘\r\n', `                {tr('${A}saveToDrive')}\r\n`)
rep('                上架\r\n', `                {tr('${A}online')}\r\n`)
rep('                刮削\r\n', `                {tr('${A}scrape')}\r\n`)
rep('                自动匹配\r\n', `                {tr('${A}autoMatch')}\r\n`)
rep('<Button size="small" onClick={openTagModal}>编辑标签</Button>', `<Button size="small" onClick={openTagModal}>{tr('${A}editTags')}</Button>`)
rep('                恢复\r\n', `                {tr('${A}restore')}\r\n`)
rep('                删除\r\n', `                {tr('${A}delete')}\r\n`)
rep('                硬删除\r\n', `                {tr('shareAdmin.action.hardDelete')}\r\n`)

fs.writeFileSync(p, src)
console.log('patched; missed =', missed.length)
missed.forEach((m) => console.log('  MISS', JSON.stringify(m)))
