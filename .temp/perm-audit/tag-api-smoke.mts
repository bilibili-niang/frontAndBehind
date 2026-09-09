// 标签 API 全链路冒烟测试（dev 回环放行管理端接口）
const BASE = 'http://localhost:3279/api'
const j = async (r: Response) => { try { return await r.json() } catch { return null } }

const main = async () => {
  const tags = await j(await fetch(`${BASE}/share/tag/list`))
  const type = tags?.data?.[0]
  console.log('[标签列表]', tags?.success, `类型:${type?.name}`, '标签:', type?.tags?.map((t: any) => `${t.name}(${t.shareCount})`).join(' '))

  const detail = await j(await fetch(`${BASE}/share/detail/00c98385e8394ad4acc8880d050843bb`))
  console.log('[详情tags]', JSON.stringify(detail?.data?.tags))

  const movie = type.tags.find((t: any) => t.name === '影片')
  const pan = type.tags.find((t: any) => t.name === '网盘资源')
  const list = await j(await fetch(`${BASE}/share/list?current=1&size=3&tagIds=${movie.id},${pan.id}`))
  console.log('[AND筛选 影片+网盘资源]', list?.data?.total, '条 | 首条tags:', JSON.stringify(list?.data?.records?.[0]?.tags))

  const ebook = type.tags.find((t: any) => t.name === '电子书')
  const set = await j(await fetch(`${BASE}/admin/share/00c98385e8394ad4acc8880d050843bb/tags`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ tagIds: [movie.id, pan.id, ebook.id] }),
  }))
  console.log('[设置标签]', set?.success, set?.msg)
  const after = await j(await fetch(`${BASE}/share/detail/00c98385e8394ad4acc8880d050843bb`))
  console.log('[设置后tags]', JSON.stringify(after?.data?.tags))

  const del = await j(await fetch(`${BASE}/share/tag/delete/${pan.id}`, { method: 'DELETE' }))
  console.log('[删内置标签]', del?.success === false ? `正确拒绝: ${del.msg}` : `异常: ${JSON.stringify(del)}`)
}
main()
