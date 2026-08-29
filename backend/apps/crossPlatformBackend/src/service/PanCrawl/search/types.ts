export interface SearchResult {
  title: string
  url: string
  snippet: string
}

export interface PanLinkCandidate {
  url: string
  extractCode: string | null
  source: 'search_url' | 'search_text'
  searchTitle: string
}

export interface SearchPage {
  results: SearchResult[]
  searchUrl: string
  page: number
}

export interface PanCrawlSearchProvider {
  search(query: string, page: number): Promise<SearchPage>
}
