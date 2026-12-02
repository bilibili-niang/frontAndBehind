// Emoji 字典（W3 emoji-picker）：常用分类精选 + 中文关键词，纯数据
// codePoint 输出用 Array.from 处理代理对

export interface EmojiEntry {
  emoji: string
  name: string
  keywords: string
}

export interface EmojiGroup {
  /** i18n key（消费方用 t() 渲染） */
  group: string
  items: EmojiEntry[]
}

export const EMOJI_GROUPS: EmojiGroup[] = [
  {
    group: 'tools.ui.utils.emoji.group.face',
    items: [
      { emoji: '😀', name: 'grinning', keywords: '开心 大笑' },
      { emoji: '😄', name: 'smile', keywords: '笑 高兴' },
      { emoji: '😁', name: 'grin', keywords: '咧嘴' },
      { emoji: '🤣', name: 'rolling on the floor laughing', keywords: '笑翻' },
      { emoji: '😂', name: 'joy', keywords: '笑哭 高兴' },
      { emoji: '🙂', name: 'slightly smiling', keywords: '微笑' },
      { emoji: '😉', name: 'wink', keywords: '眨眼' },
      { emoji: '😊', name: 'blush', keywords: '害羞 微笑' },
      { emoji: '😍', name: 'heart eyes', keywords: '喜爱 花痴' },
      { emoji: '😘', name: 'kissing heart', keywords: '亲亲' },
      { emoji: '😜', name: 'winking tongue', keywords: '调皮' },
      { emoji: '🤔', name: 'thinking', keywords: '思考 想' },
      { emoji: '🤨', name: 'raised eyebrow', keywords: '怀疑' },
      { emoji: '😐', name: 'neutral', keywords: '无语' },
      { emoji: '😴', name: 'sleeping', keywords: '睡觉' },
      { emoji: '😭', name: 'sob', keywords: '哭 大哭' },
      { emoji: '😡', name: 'rage', keywords: '生气 愤怒' },
      { emoji: '🥳', name: 'partying', keywords: '庆祝 派对' },
      { emoji: '😎', name: 'cool', keywords: '酷 墨镜' },
      { emoji: '🤯', name: 'mind blown', keywords: '震惊 爆炸' },
      { emoji: '😷', name: 'mask', keywords: '口罩 生病' },
      { emoji: '🤒', name: 'thermometer', keywords: '发烧' },
      { emoji: '🥺', name: 'pleading', keywords: '恳求 可怜' },
      { emoji: '😅', name: 'sweat smile', keywords: '尴尬 汗' },
      { emoji: '🤐', name: 'zipper mouth', keywords: '闭嘴 保密' },
      { emoji: '🙃', name: 'upside down', keywords: '颠倒' },
      { emoji: '😇', name: 'innocent', keywords: '天使 无辜' },
      { emoji: '🤡', name: 'clown', keywords: '小丑' },
      { emoji: '👻', name: 'ghost', keywords: '鬼 幽灵' },
      { emoji: '💀', name: 'skull', keywords: '骷髅 死' }
    ]
  },
  {
    group: 'tools.ui.utils.emoji.group.people',
    items: [
      { emoji: '👍', name: 'thumbs up', keywords: '赞 好' },
      { emoji: '👎', name: 'thumbs down', keywords: '踩 不好' },
      { emoji: '👌', name: 'ok', keywords: '好 OK' },
      { emoji: '✌️', name: 'victory', keywords: '胜利 耶' },
      { emoji: '🤞', name: 'crossed fingers', keywords: '祈祷 好运' },
      { emoji: '🤝', name: 'handshake', keywords: '握手 合作' },
      { emoji: '🙏', name: 'folded hands', keywords: '感谢 拜托' },
      { emoji: '👏', name: 'clap', keywords: '鼓掌' },
      { emoji: '💪', name: 'muscle', keywords: '力量 强' },
      { emoji: '🫶', name: 'heart hands', keywords: '爱心' },
      { emoji: '👋', name: 'wave', keywords: '你好 打招呼' },
      { emoji: '🤙', name: 'call me', keywords: '打电话' },
      { emoji: '✍️', name: 'writing', keywords: '写' },
      { emoji: '👨‍💻', name: 'technologist', keywords: '程序员 开发' },
      { emoji: '👩‍💻', name: 'woman technologist', keywords: '女程序员' },
      { emoji: '🧑‍🎓', name: 'student', keywords: '学生' },
      { emoji: '👨‍🏫', name: 'teacher', keywords: '老师' },
      { emoji: '🧑‍⚕️', name: 'health worker', keywords: '医生' },
      { emoji: '🏃', name: 'running', keywords: '跑 运动' },
      { emoji: '🧘', name: 'lotus', keywords: '瑜伽 冥想' }
    ]
  },
  {
    group: 'tools.ui.utils.emoji.group.nature',
    items: [
      { emoji: '🐶', name: 'dog', keywords: '狗 汪' },
      { emoji: '🐱', name: 'cat', keywords: '猫 喵' },
      { emoji: '🐭', name: 'mouse', keywords: '老鼠' },
      { emoji: '🐹', name: 'hamster', keywords: '仓鼠' },
      { emoji: '🐰', name: 'rabbit', keywords: '兔子' },
      { emoji: '🦊', name: 'fox', keywords: '狐狸' },
      { emoji: '🐻', name: 'bear', keywords: '熊' },
      { emoji: '🐼', name: 'panda', keywords: '熊猫' },
      { emoji: '🐨', name: 'koala', keywords: '考拉' },
      { emoji: '🐯', name: 'tiger', keywords: '老虎' },
      { emoji: '🦁', name: 'lion', keywords: '狮子' },
      { emoji: '🐮', name: 'cow', keywords: '牛' },
      { emoji: '🐷', name: 'pig', keywords: '猪' },
      { emoji: '🐸', name: 'frog', keywords: '青蛙' },
      { emoji: '🐵', name: 'monkey', keywords: '猴子' },
      { emoji: '🌈', name: 'rainbow', keywords: '彩虹' },
      { emoji: '☀️', name: 'sun', keywords: '太阳 晴' },
      { emoji: '🌙', name: 'moon', keywords: '月亮' },
      { emoji: '⭐', name: 'star', keywords: '星' },
      { emoji: '⚡', name: 'zap', keywords: '闪电 电' },
      { emoji: '🔥', name: 'fire', keywords: '火 热' },
      { emoji: '💧', name: 'drop', keywords: '水滴' },
      { emoji: '🌸', name: 'cherry blossom', keywords: '花 樱花' },
      { emoji: '🌻', name: 'sunflower', keywords: '向日葵' },
      { emoji: '🍀', name: 'clover', keywords: '四叶草 幸运' },
      { emoji: '🌍', name: 'earth', keywords: '地球 世界' }
    ]
  },
  {
    group: 'tools.ui.utils.emoji.group.food',
    items: [
      { emoji: '🍎', name: 'apple', keywords: '苹果' },
      { emoji: '🍌', name: 'banana', keywords: '香蕉' },
      { emoji: '🍇', name: 'grapes', keywords: '葡萄' },
      { emoji: '🍉', name: 'watermelon', keywords: '西瓜' },
      { emoji: '🍊', name: 'tangerine', keywords: '橘子' },
      { emoji: '🍓', name: 'strawberry', keywords: '草莓' },
      { emoji: '🥑', name: 'avocado', keywords: '牛油果' },
      { emoji: '🍔', name: 'burger', keywords: '汉堡' },
      { emoji: '🍟', name: 'fries', keywords: '薯条' },
      { emoji: '🍕', name: 'pizza', keywords: '披萨' },
      { emoji: '🍜', name: 'noodles', keywords: '面 拉面' },
      { emoji: '🍣', name: 'sushi', keywords: '寿司' },
      { emoji: '🍱', name: 'bento', keywords: '便当' },
      { emoji: '🍚', name: 'rice', keywords: '米饭' },
      { emoji: '🥟', name: 'dumpling', keywords: '饺子' },
      { emoji: '☕', name: 'coffee', keywords: '咖啡' },
      { emoji: '🍵', name: 'tea', keywords: '茶' },
      { emoji: '🍺', name: 'beer', keywords: '啤酒' },
      { emoji: '🧋', name: 'bubble tea', keywords: '奶茶' },
      { emoji: '🎂', name: 'cake', keywords: '蛋糕 生日' }
    ]
  },
  {
    group: 'tools.ui.utils.emoji.group.activity',
    items: [
      { emoji: '⚽', name: 'soccer', keywords: '足球' },
      { emoji: '🏀', name: 'basketball', keywords: '篮球' },
      { emoji: '🎮', name: 'game controller', keywords: '游戏 手柄' },
      { emoji: '🎲', name: 'dice', keywords: '骰子' },
      { emoji: '🎯', name: 'dart', keywords: '目标 飞镖' },
      { emoji: '🎸', name: 'guitar', keywords: '吉他' },
      { emoji: '📚', name: 'books', keywords: '书 学习' },
      { emoji: '✏️', name: 'pencil', keywords: '铅笔 写' },
      { emoji: '💻', name: 'laptop', keywords: '电脑 笔记本' },
      { emoji: '🖥️', name: 'desktop', keywords: '台式机 显示器' },
      { emoji: '📱', name: 'phone', keywords: '手机' },
      { emoji: '⌨️', name: 'keyboard', keywords: '键盘' },
      { emoji: '🖱️', name: 'mouse device', keywords: '鼠标' },
      { emoji: '💡', name: 'bulb', keywords: '灯泡 想法' },
      { emoji: '🔒', name: 'lock', keywords: '锁 安全' },
      { emoji: '🔑', name: 'key', keywords: '钥匙' },
      { emoji: '🛠️', name: 'tools', keywords: '工具 维修' },
      { emoji: '📦', name: 'package', keywords: '包 快递' },
      { emoji: '💰', name: 'money bag', keywords: '钱' },
      { emoji: '🎁', name: 'gift', keywords: '礼物' },
      { emoji: '🎉', name: 'tada', keywords: '庆祝 派对' },
      { emoji: '🚀', name: 'rocket', keywords: '火箭 发布' }
    ]
  },
  {
    group: 'tools.ui.utils.emoji.group.symbol',
    items: [
      { emoji: '❤️', name: 'red heart', keywords: '爱 心' },
      { emoji: '🧡', name: 'orange heart', keywords: '橙心' },
      { emoji: '💙', name: 'blue heart', keywords: '蓝心' },
      { emoji: '💚', name: 'green heart', keywords: '绿心' },
      { emoji: '💜', name: 'purple heart', keywords: '紫心' },
      { emoji: '🖤', name: 'black heart', keywords: '黑心' },
      { emoji: '💯', name: 'hundred', keywords: '满分 一百' },
      { emoji: '✅', name: 'check', keywords: '对 完成' },
      { emoji: '❌', name: 'cross', keywords: '错 取消' },
      { emoji: '⚠️', name: 'warning', keywords: '警告 注意' },
      { emoji: '♻️', name: 'recycle', keywords: '循环 环保' },
      { emoji: '🔴', name: 'red circle', keywords: '红圆' },
      { emoji: '🟢', name: 'green circle', keywords: '绿圆' },
      { emoji: '⏰', name: 'alarm clock', keywords: '闹钟 时间' },
      { emoji: '📅', name: 'calendar', keywords: '日历 日期' },
      { emoji: '🔎', name: 'search', keywords: '搜索 查找' },
      { emoji: '📌', name: 'pin', keywords: '钉子 置顶' },
      { emoji: '🔗', name: 'link', keywords: '链接' }
    ]
  }
]

/** 取 emoji 的码点串（如 U+1F600）与 UTF-16 代理对（如 😀） */
export function emojiCodePoints(emoji: string): { codePoints: string; surrogate: string } {
  const codePoints = [...emoji]
    .map((ch) => `U+${ch.codePointAt(0)?.toString(16).toUpperCase()}`)
    .join(' ')
  const surrogate = [...emoji]
    .map((ch) => `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`)
    .join('')
  return { codePoints, surrogate }
}
