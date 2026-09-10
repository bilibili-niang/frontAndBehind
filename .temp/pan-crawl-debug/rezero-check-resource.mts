/**
 * 查询 share 表中"从零开始的异世界生活"相关资源，验证爬取任务发现的重复链接
 * 用法：cd backend/apps/crossPlatformBackend && npx tsx ../../../.temp/rezero-check-resource.mts
 */
async function main() {
  // 中文放脚本内 UTF-8 源码，绕开 Git Bash curl 乱码问题
  const kw = encodeURIComponent('从零')
  const res = await fetch(`http://localhost:3279/api/pan-crawl/resource?keyword=${kw}&current=1&size=10`)
  const json: any = await res.json()
  if (!json.success) {
    console.log('查询失败:', json.msg)
    return
  }
  console.log(`共 ${json.data.total} 条：`)
  for (const r of json.data.records) {
    console.log(`- [${r.platform}] ${r.title}`)
    console.log(`  url: ${r.url}`)
    console.log(`  searchQuery: ${r.searchQuery} | taskId: ${r.taskId} | createdAt: ${r.createdAt}`)
  }
}
main()
