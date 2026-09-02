import { UapiProvider } from '../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/uapiProvider'
import { extractPanLinks } from '../backend/apps/crossPlatformBackend/src/service/PanCrawl/search/panLinkExtractor'

const provider = new UapiProvider({
  apiKey: process.env.UAPI_KEY || '',
  limit: 10,
  deepParse: true,
  deepParseLimit: 3
})

const main = async () => {
  const page = await provider.search('阿凡达 网盘 高清', 1)
  console.log('results:', page.results.length)
  for (const r of page.results) {
    console.log('-', r.url.slice(0, 70), '| snippet len:', r.snippet.length)
  }
  const links = extractPanLinks(page.results)
  console.log('pan links:', links.length)
  for (const l of links) console.log(' *', l.url, '| code:', l.extractCode, '| src:', l.source)
}

main().catch(e => {
  console.error('ERR', e)
  process.exit(1)
})
