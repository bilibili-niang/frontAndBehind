import { describe, expect, it } from 'vitest'
import { comparePartItems, parsePartLabel } from '~admin/views/share/detail/utils'

describe('parsePartLabel', () => {
  it('解析第N部（阿拉伯与中文数字）', () => {
    expect(parsePartLabel('第6部：万罚朝中.2009.BluRay.1080p.HEVC.AC3.中英特效.mp4')).toBe('第6部')
    expect(parsePartLabel('第2部：死亡困局.2005.BD1080p.中文字幕.mp4')).toBe('第2部')
    expect(parsePartLabel('第1部.BD1080p.中文字幕.mp4')).toBe('第1部')
    expect(parsePartLabel('第10部.2023.1080p.远鉴字幕组.mp4')).toBe('第10部')
    expect(parsePartLabel('第十二部.收藏版')).toBe('第12部')
    expect(parsePartLabel('第 九 部 修复版')).toBe('第9部')
  })

  it('解析第N季', () => {
    expect(parsePartLabel('绝庙骗局 第 1 季')).toBe('第1季')
    expect(parsePartLabel('实习医生格蕾 第 3 季')).toBe('第3季')
    expect(parsePartLabel('某某 第二季')).toBe('第2季')
  })

  it('解析 Sxx 季标记', () => {
    expect(parsePartLabel('Saw.S02E01.1080p')).toBe('S2')
    expect(parsePartLabel('某剧 S10 E05')).toBe('S10')
    // Saw 本身不是季标记
    expect(parsePartLabel('Saw.2004.BluRay')).toBeNull()
  })

  it('解析集数（第N集 / EPxx / 零填充数字开头）', () => {
    expect(parsePartLabel('第01集.mp4')).toBe('第1集')
    expect(parsePartLabel('EP07.mp4')).toBe('第7集')
    expect(parsePartLabel('E12.mkv')).toBe('第12集')
    expect(parsePartLabel('01.mp4')).toBe('第1集')
    expect(parsePartLabel('08.mp4')).toBe('第8集')
  })

  it('不误伤年份/分辨率/普通标题开头', () => {
    expect(parsePartLabel('2004.BluRay.中字.mp4')).toBeNull()
    expect(parsePartLabel('1080p.HDR. remux')).toBeNull()
    expect(parsePartLabel('12 Monkeys.1995.mp4')).toBeNull()
    expect(parsePartLabel('电锯惊魂')).toBeNull()
    expect(parsePartLabel('四大文明')).toBeNull()
    expect(parsePartLabel('航海王：和之国总集篇')).toBeNull()
  })
})

describe('comparePartItems', () => {
  it('有号按数值排序（第10部排在第九部之后）', () => {
    const items = [
      { name: '第10部.mp4', partLabel: '第10部' },
      { name: '第2部.mp4', partLabel: '第2部' },
      { name: '第9部.mp4', partLabel: '第9部' },
      { name: '第1部.mp4', partLabel: '第1部' },
    ]
    expect([...items].sort(comparePartItems).map((i) => i.partLabel)).toEqual([
      '第1部',
      '第2部',
      '第9部',
      '第10部',
    ])
  })

  it('有号排在前，无号按原名', () => {
    const items = [
      { name: '附加内容.mp4', partLabel: null },
      { name: '01.mp4', partLabel: '第1集' },
      { name: '花絮.mp4', partLabel: null },
    ]
    expect([...items].sort(comparePartItems).map((i) => i.name)).toEqual([
      '01.mp4',
      '附加内容.mp4',
      '花絮.mp4',
    ])
  })
})
