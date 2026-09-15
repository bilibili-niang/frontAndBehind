import { describe, expect, it } from 'vitest'
import {
  jsonToYaml,
  jsonToToml,
  jsonToXml,
  tomlToJson,
  tomlToYaml,
  xmlToJson,
  yamlToJson,
  yamlToToml
} from '~admin/views/tools/utils/formatConvert'

const SAMPLE = { name: '攒点', version: 1, tags: ['a', 'b'], nested: { ok: true } }
const SAMPLE_JSON = JSON.stringify(SAMPLE)

describe('格式互转内核 · YAML', () => {
  it('JSON → YAML 输出键值与缩进', () => {
    const out = jsonToYaml(SAMPLE_JSON)
    expect(out).toContain('name: 攒点')
    expect(out).toContain('version: 1')
    expect(out).toContain('ok: true')
  })

  it('YAML → JSON 往返无损', () => {
    const y = jsonToYaml(SAMPLE_JSON)
    const back = JSON.parse(yamlToJson(y))
    expect(back).toEqual(SAMPLE)
  })

  it('YAML → TOML → JSON 往返无损', () => {
    const t = yamlToToml('name: 攒点\nversion: 1\nnested:\n  ok: true\n')
    const back = JSON.parse(tomlToJson(t))
    expect(back.name).toBe('攒点')
    expect(back.version).toBe(1)
    expect(back.nested.ok).toBe(true)
    expect(tomlToYaml(t)).toContain('name: 攒点')
  })
})

describe('格式互转内核 · TOML', () => {
  it('JSON → TOML 顶层键输出', () => {
    const out = jsonToToml('{"name":"攒点","version":1}')
    expect(out).toContain('name = "攒点"')
    expect(out).toContain('version = 1')
  })

  it('TOML → JSON 解析', () => {
    const back = JSON.parse(tomlToJson('name = "x"\nversion = 2\n'))
    expect(back).toEqual({ name: 'x', version: 2 })
  })

  it('非法 TOML 抛错（输出区错误内联）', () => {
    expect(() => tomlToJson('name = ')).toThrow()
  })
})

describe('格式互转内核 · XML', () => {
  it('JSON → XML 含根节点', () => {
    const out = jsonToXml('{"name":"攒点"}')
    expect(out).toContain('<root>')
    expect(out).toContain('<name>攒点</name>')
  })

  it('XML → JSON 解析根节点', () => {
    const back = JSON.parse(xmlToJson('<root><name>x</name><n>3</n></root>'))
    expect(back.root.name).toBe('x')
    expect(back.root.n).toBe(3)
  })

  it('非法 XML 宽松解析（fast-xml-parser 默认不抛错，尽力输出）', () => {
    const out = xmlToJson('<root><unclosed>')
    expect(typeof out).toBe('string')
  })
})

describe('格式互转内核 · 非法 JSON 输入', () => {
  it('所有 JSON 源转换器对坏输入抛错（TransformPane 错误内联兜底）', () => {
    expect(() => jsonToYaml('{bad')).toThrow()
    expect(() => jsonToToml('{bad')).toThrow()
    expect(() => jsonToXml('{bad')).toThrow()
  })
})
