import { describe, expect, it } from 'vitest'
import {
  getExampleValue,
  getRequestBodyExample,
  getServerUrl,
  joinApiUrl,
  mergeParameters,
  normalizeBaseUrl
} from '../../../../frontApps/apps/file-manager/src/views/ApiDocs/composables/useApiDocParser'

describe('useApiDocParser', () => {
  it('normalizes and joins base URL', () => {
    expect(normalizeBaseUrl(' http://internal.test/// ')).toBe('http://internal.test')
    expect(joinApiUrl('http://internal.test/', '/users')).toBe('http://internal.test/users')
  })

  it('reads OpenAPI server URL objects', () => {
    expect(getServerUrl({ servers: [{ url: 'http://service.test/api' }] })).toBe('http://service.test/api')
    expect(getServerUrl({ servers: [{ url: 'http://service.test' }] })).not.toBe('[object Object]')
  })

  it('merges path and operation parameters with operation precedence', () => {
    const parameters = mergeParameters(
      { paths: { '/users/{id}': { parameters: [{ name: 'id', in: 'path', schema: { type: 'string' } }] } } },
      '/users/{id}',
      { parameters: [{ name: 'id', in: 'path', example: '42' }, { name: 'page', in: 'query' }] }
    )
    expect(parameters).toHaveLength(2)
    expect(parameters.find(item => item.name === 'id')?.example).toBe('42')
  })

  it('creates request body examples', () => {
    expect(getRequestBodyExample({ requestBody: { content: { 'application/json': { example: { name: 'demo' } } } } })).toContain('demo')
    expect(getExampleValue({ type: 'boolean' })).toBe('false')
  })
})
