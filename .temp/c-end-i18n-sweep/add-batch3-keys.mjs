/**
 * 批 3 三语键注入（幂等：域或键已存在即抛）。
 * 四域 JSON 已实测与 JSON.stringify(obj, null, 2) + CRLF 完全一致，故可安全回写。
 * 运行：node .temp/c-end-i18n-sweep/add-batch3-keys.mjs（仓库根）
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const LOCALES = path.resolve(__dirname, '../../frontApps/apps/admin/src/locales')

const ADDITIONS = {
  'zh-CN': {
    common: {
      themeToggle: {
        toastDark: '已切换深色模式',
        toastLight: '已切换浅色模式',
        switchToLight: '切换为浅色模式',
        switchToDark: '切换为深色模式',
        colorTitle: '主题色',
        switchColor: '切换主题色'
      }
    },
    blog: {
      commentUi: { avatarFallback: '游' }
    },
    tools: {
      uiShell: {
        portalName: '工具箱',
        backAria: '返回{label}',
        megaNavAria: '工具箱导航'
      }
    },
    shareAdmin: {
      tagModal: {
        title: '编辑标签',
        save: '保存',
        lockHint: '「{tag}」为爬取资源默认类型，不可取消',
        lockTitle: '爬取资源默认类型，不可取消'
      }
    }
  },
  'en-US': {
    common: {
      themeToggle: {
        toastDark: 'Dark mode enabled',
        toastLight: 'Light mode enabled',
        switchToLight: 'Switch to light mode',
        switchToDark: 'Switch to dark mode',
        colorTitle: 'Theme color',
        switchColor: 'Change theme color'
      }
    },
    blog: {
      commentUi: { avatarFallback: 'G' }
    },
    tools: {
      uiShell: {
        portalName: 'Tools',
        backAria: 'Back to {label}',
        megaNavAria: 'Tools navigation'
      }
    },
    shareAdmin: {
      tagModal: {
        title: 'Edit tags',
        save: 'Save',
        lockHint: '"{tag}" is the default type for crawled resources and cannot be removed',
        lockTitle: 'Default type for crawled resources, cannot be removed'
      }
    }
  },
  'ja-JP': {
    common: {
      themeToggle: {
        toastDark: 'ダークモードに切り替えました',
        toastLight: 'ライトモードに切り替えました',
        switchToLight: 'ライトモードに切り替える',
        switchToDark: 'ダークモードに切り替える',
        colorTitle: 'テーマカラー',
        switchColor: 'テーマカラーを変更'
      }
    },
    blog: {
      commentUi: { avatarFallback: 'ユ' }
    },
    tools: {
      uiShell: {
        portalName: 'ツールボックス',
        backAria: '{label}に戻る',
        megaNavAria: 'ツールナビゲーション'
      }
    },
    shareAdmin: {
      tagModal: {
        title: 'タグを編集',
        save: '保存する',
        lockHint: '「{tag}」はクロールリソースの既定タイプで、解除できません',
        lockTitle: 'クロールリソースの既定タイプのため解除できません'
      }
    }
  }
}

for (const [locale, domains] of Object.entries(ADDITIONS)) {
  for (const [domain, sections] of Object.entries(domains)) {
    const file = path.join(LOCALES, locale, `${domain}.json`)
    const text = fs.readFileSync(file, 'utf8')
    const json = JSON.parse(text)
    for (const [section, values] of Object.entries(sections)) {
      if (json[domain][section]) throw new Error(`${locale}/${domain}: ${section} already exists`)
      for (const key of Object.keys(values)) {
        if (key in json[domain]) throw new Error(`${locale}/${domain}: ${key} already exists`)
      }
      json[domain][section] = values
    }
    const next = JSON.stringify(json, null, 2).replace(/\n/g, '\r\n') + '\r\n'
    fs.writeFileSync(file, next, 'utf8')
    console.log(`${locale}/${domain}: +${Object.values(sections).reduce((n, v) => n + Object.keys(v).length, 0)} keys`)
  }
}
