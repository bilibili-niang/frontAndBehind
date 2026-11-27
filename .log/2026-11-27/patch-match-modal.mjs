/** Literal 盲区批 AB：TmdbManualMatchModal 四 tsx 三语化（全 CRLF，锚点单行）。 */
import fs from 'node:fs'

const base = 'Z:/frontAndBehind/frontApps/apps/admin/src/components/TmdbManualMatchModal/'
const A = 'shareAdmin.matchModal.'
const files = ['index.tsx', 'components/CurrentMatchPanel/index.tsx', 'components/CustomBindForm/index.tsx', 'components/MetaResultList/index.tsx']

const edits = {
  'index.tsx': [
    ["import { defineComponent, ref, computed, onMounted, watch, nextTick } from 'vue'", "import { defineComponent, ref, computed, onMounted, watch, nextTick } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
    ["  setup(props, { emit }) {\r\n", `  setup(props, { emit }) {\r\n    const { t } = useI18n()\r\n`],
    ["message.warning('请输入搜索关键词')", `message.warning(t('${A}enterKeyword'))`],
    ["message.info('全部平台均未找到匹配结果')", `message.info(t('${A}noResultsAll'))`],
    ["message.warning('请先选择至少一个结果')", `message.warning(t('${A}selectOne'))`],
    ["{ label: '搜索匹配', value: 'search' }", `{ label: t('${A}modeSearch'), value: 'search' }`],
    ["{ label: '自定义信息', value: 'custom' }", `{ label: t('${A}modeCustom'), value: 'custom' }`],
    ['placeholder="输入影视名称，全平台同时搜索"', `placeholder={t('${A}searchPlaceholder')}`],
    ['                    搜索\r\n', `                    {t('${A}search')}\r\n`],
    ["title={failed ? outcome!.error || '该来源搜索失败' : undefined}", `title={failed ? outcome!.error || t('${A}sourceFailed') : undefined}`],
    ["{failed ? '（失败）' : ''}", `{failed ? t('${A}failedSuffix') : ''}`],
    ['<span class="tmdb-manual-match-modal__tree-title">资源文件树</span>', `<span class="tmdb-manual-match-modal__tree-title">{t('${A}fileTree')}</span>`],
    ['                    展开\r\n', `                    {t('${A}expand')}\r\n`],
    ['                    收起\r\n', `                    {t('${A}collapse')}\r\n`],
    ['<div class="tmdb-manual-match-modal__tree-empty">暂无文件树，可先执行「更新文件树」再匹配</div>', `<div class="tmdb-manual-match-modal__tree-empty">{t('${A}treeEmpty')}</div>`],
    ['<div class="tmdb-manual-match-modal__tree-truncated">树已截断，仅含部分内容</div>', `<div class="tmdb-manual-match-modal__tree-truncated">{t('${A}treeTruncated')}</div>`],
    ['<span class="tmdb-manual-match-modal__purge-label">移除其它作品的识别关联</span>', `<span class="tmdb-manual-match-modal__purge-label">{t('${A}purgeLabel')}</span>`],
    ['`绑定后仅保留选中的 ${selectedResults.value.length} 项关联，其余全部移除`', `t('${A}purgeOn', { n: selectedResults.value.length })`],
    ["'判定为误配时开启；合集资源请关闭以保留多作品挂接'", `t('${A}purgeOff')`],
    ['<Button onClick={() => emit(\'close\')}>关闭</Button>', `<Button onClick={() => emit('close')}>{t('${A}close')}</Button>`],
    ['`绑定 ${selectedResults.value.length} 项`', `t('${A}bindCount', { n: selectedResults.value.length })`],
    ["'确认绑定'", `t('${A}confirmBind')`],
    ['              保存并绑定\r\n', `              {t('${A}saveAndBind')}\r\n`]
  ],
  'components/CurrentMatchPanel/index.tsx': [
    ["import { defineComponent, computed, ref } from 'vue'", "import { defineComponent, computed, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
    ["  setup(props, { emit }) {\r\n", `  setup(props, { emit }) {\r\n    const { t } = useI18n()\r\n`],
    ['` 第${edge.seasonNumber}季`', `t('${A}seasonSuffix', { n: edge.seasonNumber })`],
    ["title: '解除主绑定'", `title: t('${A}unbindTitle')`],
    ["content: () => '将清除该资源的 TMDB 主绑定与手动匹配记录，并移除主绑定镜像边，确定解除吗？'", `content: () => t('${A}unbindBody')`],
    ["confirmText: '解除绑定'", `confirmText: t('${A}unbindOk')`],
    ["message.success('已移除该作品关联')", `message.success(t('${A}edgeRemoved'))`],
    ["title: '移除作品关联'", `title: t('${A}removeEdgeTitle')`],
    ['content: () => `确定移除作品「${edge.title}」的关联吗？条目因此无边时后端将连带删除条目。`', `content: () => t('${A}removeEdgeBody', { title: edge.title })`],
    ["confirmText: '移除'", `confirmText: t('${A}removeEdgeOk')`],
    ['message.success(`已移除 ${removed} 项作品关联`)', `message.success(t('${A}bulkRemoved', { n: removed }))`],
    ["title: '批量移除作品关联'", `title: t('${A}bulkRemoveTitle')`],
    ['content: () => `确定移除勾选的 ${count} 项作品关联吗？条目因此无边时后端将连带删除条目。`', `content: () => t('${A}bulkRemoveBody', { n: count })`],
    ["confirmText: '批量移除'", `confirmText: t('${A}bulkRemoveOk')`],
    ['<span>当前匹配加载失败</span>', `<span>{t('${A}currentLoadFail')}</span>`],
    ['                重试\r\n', `                {t('${A}retry')}\r\n`],
    ['<div class="tmdb-manual-match-modal__current-state">该资源尚未匹配任何作品</div>', `<div class="tmdb-manual-match-modal__current-state">{t('${A}noCurrent')}</div>`],
    ["isManualMatch.value ? '手动匹配' : '自动匹配'", `isManualMatch.value ? t('${A}manualMatch') : t('${A}autoMatch')`],
    ['[`证据 ${evidencePaths.length} 处`]', `[t('${A}evidence', { n: evidencePaths.length })]`],
    ['<span class="tmdb-manual-match-modal__edge-poster-empty">暂无海报</span>', `<span class="tmdb-manual-match-modal__edge-poster-empty">{t('${A}noPoster')}</span>`],
    ['>主绑定</span>', `>{t('${A}primary')}</span>`],
    ['>手动添加</span>', `>{t('${A}manualAdded')}</span>`],
    ['` 等 ${evidencePaths.length} 处`', `t('${A}evidenceMore', { n: evidencePaths.length })`],
    ['                        解除绑定\r\n', `                        {t('${A}unbindOk')}\r\n`],
    ['title="设为主绑定：资源主身份与标题将跟随该作品"', `title={t('${A}setPrimaryHint')}`],
    ['                        设为主绑定\r\n', `                        {t('${A}setPrimary')}\r\n`],
    ['                全选\r\n', `                {t('${A}selectAll')}\r\n`],
    ['                  移除所选 ({selectedEdgeIds.value.length})\r\n', `                  {t('${A}removeSelected', { n: selectedEdgeIds.value.length })}\r\n`],
    ['{currentEdges.value.length} 项', `{t('${A}itemCount', { n: currentEdges.value.length })}`]
  ],
  'components/CustomBindForm/index.tsx': [
    ["import { defineComponent, ref } from 'vue'", "import { defineComponent, ref } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
    ["  setup(props, { emit, expose }) {\r\n", `  setup(props, { emit, expose }) {\r\n    const { t } = useI18n()\r\n`],
    ["return '请填写影片标题'", `return t('${A}titleRequired')`],
    ["return '海报地址必须为 http(s) 开头的完整 URL'", `return t('${A}posterUrlInvalid')`],
    ["return '年份必须为整数'", `return t('${A}yearInteger')`],
    ["return '评分范围为 0-10'", `return t('${A}ratingRange')`],
    ['<label class="form-row__label">影片标题 *</label>', `<label class="form-row__label">{t('${A}fieldTitle')}</label>`],
    ['placeholder="必填，展示给用户的中文名称"', `placeholder={t('${A}phTitle')}`],
    ['<label class="form-row__label">类型</label>', `<label class="form-row__label">{t('${A}fieldType')}</label>`],
    ["{ label: '电影', value: 'movie' }", `{ label: t('${A}kindMovie'), value: 'movie' }`],
    ["{ label: '剧集', value: 'tv' }", `{ label: t('${A}kindTv'), value: 'tv' }`],
    ["{ label: '游戏', value: 'game' }", `{ label: t('${A}kindGame'), value: 'game' }`],
    ["{ label: '书籍', value: 'book' }", `{ label: t('${A}kindBook'), value: 'book' }`],
    ["{ label: '漫画', value: 'comic' }", `{ label: t('${A}kindComic'), value: 'comic' }`],
    ["{ label: '软件', value: 'software' }", `{ label: t('${A}kindSoftware'), value: 'software' }`],
    ["{ label: '课程', value: 'course' }", `{ label: t('${A}kindCourse'), value: 'course' }`],
    ["{ label: '音乐', value: 'music' }", `{ label: t('${A}kindMusic'), value: 'music' }`],
    ["{ label: '其他', value: 'other' }", `{ label: t('${A}kindOther'), value: 'other' }`],
    ['<label class="form-row__label">原名</label>', `<label class="form-row__label">{t('${A}fieldOriginal')}</label>`],
    ['placeholder="选填，外文原名/日文名"', `placeholder={t('${A}phOriginal')}`],
    ['<label class="form-row__label">年份</label>', `<label class="form-row__label">{t('${A}fieldYear')}</label>`],
    ['placeholder="如 2024"', `placeholder={t('${A}phYear')}`],
    ['<label class="form-row__label">评分（0-10）</label>', `<label class="form-row__label">{t('${A}fieldRating')}</label>`],
    ['placeholder="如 8.5"', `placeholder={t('${A}phRating')}`],
    ['<label class="form-row__label">海报地址</label>', `<label class="form-row__label">{t('${A}fieldPoster')}</label>`],
    ['placeholder="选填，http(s) 完整图片 URL"', `placeholder={t('${A}phPoster')}`],
    ['<label class="form-row__label">类型标签</label>', `<label class="form-row__label">{t('${A}fieldTags')}</label>`],
    ['placeholder="选填，逗号分隔，如：科幻, 冒险"', `placeholder={t('${A}phTags')}`],
    ['<label class="form-row__label">简介</label>', `<label class="form-row__label">{t('${A}fieldOverview')}</label>`],
    ['placeholder="选填，剧情简介"', `placeholder={t('${A}phOverview')}`]
  ],
  'components/MetaResultList/index.tsx': [
    ["import { defineComponent, type PropType } from 'vue'", "import { defineComponent, type PropType } from 'vue'\nimport { useI18n } from 'vue-i18n'"],
    ["  setup(props, { emit }) {\r\n", `  setup(props, { emit }) {\r\n    const { t } = useI18n()\r\n`],
    ['<div class="meta-result-list__hint">搜索中…</div>', `<div class="meta-result-list__hint">{t('${A}searching')}</div>`],
    ['<div class="meta-result-list__hint">该来源未找到匹配结果</div>', `<div class="meta-result-list__hint">{t('${A}sourceEmpty')}</div>`],
    ['<div class="result-item__poster-empty">暂无海报</div>', `<div class="result-item__poster-empty">{t('${A}noPoster')}</div>`],
    ["title={order === 1 ? '主匹配：写入资源主身份' : `附加作品边（第 ${order} 项）`}", `title={order === 1 ? t('${A}primaryTooltip') : t('${A}extraTooltip', { n: order })}`],
    ["{order === 1 ? '主' : order}", `{order === 1 ? t('${A}primaryShort') : order}`],
    ['{order > 0 ? `已选第 ${order} 项` : \'选择此项\'}', `{order > 0 ? t('${A}selectedNth', { n: order }) : t('${A}selectThis')}`]
  ]
}

const missed = []
for (const [file, replacements] of Object.entries(edits)) {
  const p = `${base}${file}`
  let src = fs.readFileSync(p, 'utf8')
  for (const [from, to] of replacements) {
    if (!src.includes(from)) {
      missed.push(`${file}: ${JSON.stringify(from)}`)
      continue
    }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', file)
}
console.log('missed =', missed.length)
missed.forEach((m) => console.log('  MISS', m))
