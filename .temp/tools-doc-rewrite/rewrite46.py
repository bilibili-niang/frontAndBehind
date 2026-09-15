# -*- coding: utf-8 -*-
"""一次性脚本：把需求文档 §4.6 重写为 109 工具实测口径（v4）。执行完即可删除。"""
p = '.docs/09-15/时间计算器与工具箱模块需求.md'
s = open(p, encoding='utf-8').read()

start = s.index('### 4.6 全目录总表')
end_marker = '\n---\n\n## 5. 用户故事'
end = s.index(end_marker)

new_section = '''### 4.6 全目录总表（109 工具 × 实测功能 × 依赖分级 × 波次）

> 依赖分级：**A**=纯前端零依赖 ｜ **B**=纯前端+轻量库/字典数据 ｜ **C**=需外部数据源或后端配合 ｜ **D**=需浏览器权限（摄像头等） ｜ **E**=内容指引页（非交互）。
> 波次：W1~W5（§13）。
> **功能列核验（2026-09-16）**：109/109 工具页已全部逐页浏览器实测（逐页提取标题/功能摘要/控件清单），功能列为**实测口径**；其中时间计算器、房贷、人生、CSV 工具箱、数据脱敏、列表转换、日期时间转换、本地 MAC、汇率、emoji 选择器、MAC 查询 11 个做过交互级深测。W2+ 波次规格附录只需补充控件级交互细节与边界用例，无需再验证功能定位。

#### 备忘录（6 个 · E 类内容页，实测均有「点击代码块一键复制」）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| Excel 备忘录 | `excel-memo` | Excel 常用函数/快捷键/操作速查，代码块点击复制 | E | W3 |
| Word 备忘录 | `word-memo` | Word 排版/快捷键/常用技巧速查，代码块点击复制 | E | W3 |
| PPT 备忘录 | `ppt-memo` | 快捷键/设计技巧/放映操作速查，代码块点击复制 | E | W3 |
| Windows 备忘录 | `windows-memo` | 常用命令/系统设置入口/快捷键备忘，代码块点击复制 | E | W3 |
| Linux 备忘录 | `linux-memo` | 常用命令/权限/包管理速查，代码块点击复制 | E | W3 |
| Git 备忘录 | `git-memo` | Git 命令速查，代码块点击复制（同系列） | E | W3 |

#### 计算器（6 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 时间计算器 | `time-calculator` | 时间差（含工作日/周末/周数/节假日统计）+ 时间加减，本文 §4.2~4.3 详设 | A | **W1** |
| 房贷计算器 | `mortgage-calculator` | 等额本息/等额本金/组合贷款月供与总利息；内置 LPR 默认利率（商贷 3.5%，2026-08-20 公布；公积金首套 5 年以上 2.6%），均可手改（交互级实测） | A | W2 |
| 人生计算器 | `life-calculator` | 出生日期→已活天数/人生进度/关键节点/预计剩余；性别关联退休年龄；预期寿命默认 78 岁可调（交互级实测） | A | W2 |
| 数学计算器 | `math-evaluator` | 数学表达式实时求值：四则/幂/开方/三角（角度 deg）/对数/pi/e | B | W2 |
| 预计到达时间计算器 | `eta-calculator` | 按「N 时间完成 M 个任务」估算全部任务总耗时 | A | W2 |
| 百分比计算器 | `percentage-calculator` | 数值 × 百分比双向换算 | A | W2 |

#### 转换器（26 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 日期时间转换器 | `date-converter` | 日期字符串 → 本地时间/ISO/数据库格式/GMT/时间戳(秒/毫秒)/MongoDB ObjectId/Excel 时间戳互转，逐行复制（交互级实测） | A | W2 |
| 长度转换器 | `length-converter` | 长度单位双栏互换，输入即联动 | A | W2 |
| 质量转换器 | `mass-converter` | 质量单位双栏互换 | A | W2 |
| 面积转换器 | `area-converter` | 面积单位双栏互换 | A | W2 |
| 能量转换器 | `energy-converter` | 能量单位双栏互换 | A | W2 |
| 汇率转换器 | `currency-converter` | 输入金额实时换算全部常用货币；汇率来自腾讯财经日更（页面标注更新时间）+小币种离线参考值，带「刷新汇率」（交互级实测） | **C** | W5 |
| 进制转换器 | `base-converter` | 输入数字+自定义输入进制→各进制输出 | A | W2 |
| 罗马数字转换器 | `roman-numeral-converter` | 数字↔罗马数字双向+复制 | A | W2 |
| Base64 编码/解码 | `base64-string-converter` | 字符串↔Base64 双向 | A | W2 |
| Base64 文件编码 | `base64-file-converter` | 文件↔Base64（识别文件名/后缀） | A | W3 |
| 颜色选择器 | `color-converter` | HEX/RGB 等颜色格式互转 | A | W2 |
| 大小写转换器 | `case-converter` | 大小写/驼峰等多格式一次转换多行输出 | A | W3 |
| 金额大写转换 | `amount-to-words` | 人民币金额→中文大写 | A | W3 |
| 字母代号转换 | `text-to-nato-alphabet` | 文本→NATO 音标字母 | A | W3 |
| 文本转二进制 | `text-to-binary` | 文本↔二进制双向+复制 | A | W3 |
| 文本转 Unicode 编码 | `text-to-unicode` | 文本↔Unicode 转义双向+复制 | A | W3 |
| YAML 转 JSON | `yaml-to-json-converter` | 双栏粘贴互转 | B | W2 |
| JSON 转 YAML | `json-to-yaml-converter` | 双栏粘贴互转 | B | W2 |
| YAML 到 TOML | `yaml-to-toml` | 双栏粘贴互转 | B | W2 |
| JSON 转 TOML | `json-to-toml` | 双栏粘贴互转 | B | W2 |
| TOML 转 JSON | `toml-to-json` | 双栏粘贴互转 | B | W2 |
| TOML 转 YAML | `toml-to-yaml` | 双栏粘贴互转 | B | W2 |
| XML 转 JSON | `xml-to-json` | 双栏粘贴互转 | B | W2 |
| JSON 转 XML | `json-to-xml` | 双栏粘贴互转 | B | W2 |
| 列表格式转换 | `list-converter` | 列表行处理：去空白/去重/排序/大小写/前后缀包裹/分隔符（交互级实测） | A | W2 |
| Markdown 转 HTML | `markdown-to-html` | MD→HTML 双栏+「打印为 PDF」 | B | W3 |

#### 文本（9 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 占位文字生成器 | `lorem-ipsum-generator` | 生成占位段落，复制/刷新 | A | W3 |
| 文本统计 | `text-statistics` | 字数/字符统计+清洗选项（去脏字符/去空格换行/去重复行） | A | W3 |
| 表情符号选择器 | `emoji-picker` | Emoji 搜索+分类网格，每项显示名称/0x 码点/代理对，点击复制（交互级实测） | B | W3 |
| 文字混淆工具 | `string-obfuscator` | 零宽字符混淆，两个数字参数可调 | A | W3 |
| 文本比较 | `text-diff` | 双栏编辑器差异对比（参考站用 Monaco；实现选轻量编辑器+diff 库，路由懒加载） | B | W2 |
| 单词缩写生成器 | `numeronym-generator` | 单词→i18n 式数字缩写 | A | W3 |
| 字符画生成器 | `ascii-text-drawer` | 文本→ASCII 艺术字，可调宽度+复制 | B | W3 |
| 火星文生成器 | `martian-text-generator` | 火星文转换+复制，带说明区 | A | W3 |
| 简繁转换 | `simplified-traditional-converter` | 简↔繁互转，支持台湾/香港用词 | B | W3 |

#### 图片和视频（6 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 图片压缩 | `image-compressor` | 本地图片压缩（选择图片→参数→下载，全程本地） | A | W4 |
| 二维码生成器 | `qrcode-generator` | 文本→二维码+下载 | B | W4 |
| 二维码解析 | `qr-code-reader` | 图片→解析二维码内容 | B | W4 |
| WiFi 二维码生成 | `wifi-qrcode-generator` | SSID/密码/隐藏选项→WiFi 二维码 | A | W4 |
| 图片占位符生成器 | `svg-placeholder-generator` | 宽高/字号/自定义文本→SVG 占位图，复制 SVG/Base64/下载 | A | W4 |
| 摄像头录制 | `camera-recorder` | 摄像头启动与录制（权限拒绝需降级提示） | **D** | W4 |

#### 测量计时（3 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 计时器 | `chronometer` | 秒表 Start/Reset（参考站按钮为英文，实现中文化） | A | W4 |
| 温度转换器 | `temperature-converter` | 摄氏/华氏/开尔文/兰金等多温标并列实时互转（实测 7 输入框联动） | A | W2 |
| 性能测试工具 | `benchmark-builder` | 测试组+多个测量值→统计对比表，组/值可增删（交互级实测） | A | W4 |

#### 加密安全（12 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 令牌生成器 | `token-generator` | 随机令牌生成，复制/刷新 | A | W2 |
| 文本哈希计算 | `hash-text` | 输入文本并行输出 MD5/SHA1/SHA224/SHA256/SHA384/SHA512 六种摘要 | A | W2 |
| 加密 | `bcrypt` | bcrypt 哈希（盐迭代轮数可调，默认 10）+字符串比对校验 | B | W5 |
| 唯一标识生成器 | `uuid-generator` | NIL/v1/v3/v4/v5 多版本，数量批量生成 | A | W2 |
| 排序唯一标识生成器 | `ulid-generator` | 批量 ULID，原始/JSON 两种输出格式，刷新/复制 | A | W2 |
| 加密/解密文本 | `encryption` | 文本+密钥对称加解密双向（AES） | B | W5 |
| 助记词密码生成器 | `bip39-generator` | 熵→BIP39 助记词组（12 词） | B | W5 |
| HMAC 校验码生成器 | `hmac-generator` | 明文+密钥→HMAC（可选哈希算法），复制 | A | W2 |
| RSA 加密密钥生成 | `rsa-key-pair-generator` | RSA 密钥对生成（位数可调，默认 2048），刷新 | A | W5 |
| 密码强度分析仪 | `password-strength-analyser` | 密码强度分析+一键生成强密码 | B | W5 |
| PDF 电子签名检查 | `pdf-signature-checker` | 上传 PDF 校验电子签名 | B | W5 |
| 数据脱敏 | `data-masker` | 手机号/身份证/邮箱/银行卡正则批量打码，支持文件导入（交互级实测） | A | W3 |

#### 网络（8 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 本地 IP 地址 | `local-ip-address` | 枚举本机多个 IPv4/IPv6 地址（WebRTC），带「重新检测」 | **C** | W5 |
| 本地 MAC 地址 | `local-mac-address` | 浏览器不可行→各系统自查 MAC 的方法指引页（参考站同款处理，交互级实测） | E | W3 |
| IP 子网计算器 | `ipv4-subnet-calculator` | IPv4/CIDR 子网全参数计算，上一块/下一块翻块 | A | W2 |
| IP 地址格式转换 | `ipv4-address-converter` | IPv4→十进制/十六进制/二进制/IPv6（含短格式） | A | W2 |
| IP 地址范围展开 | `ipv4-range-expander` | 起止地址→CIDR 范围展开 | A | W2 |
| MAC 地址查询 | `mac-address-lookup` | MAC→OUI 厂商/公司/地址查询+复制厂商信息（交互级实测） | B | W5 |
| MAC 地址生成 | `mac-address-generator` | 批量随机 MAC，可设前缀/大小写/分隔符（`:` 或 `-`） | A | W2 |
| IPv6 私有地址生成器 | `ipv6-ula-generator` | MAC→IPv6 ULA 地址+首末可路由块 | A | W2 |

#### 网页工具（16 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 网址编码/解码 | `url-encoder` | URL 编码/解码双向+复制 | A | W2 |
| HTML 特殊字符转换 | `html-entities` | HTML 实体转义/反转义双向+复制 | A | W3 |
| 网址解析 | `url-parser` | URL→协议/用户名/密码/主机名/端口等字段解析 | A | W2 |
| 设备信息 | `device-information` | 浏览器/屏幕/系统信息自动展示 | A | W4 |
| 登录认证信息生成 | `basic-auth-generator` | 用户名+密码→Basic Auth 请求头，复制请求头 | A | W2 |
| 网页分享卡片生成器 | `og-meta-generator` | 标题/描述/网址/社交图片等字段→OG 标签生成与预览 | B | W5 |
| 动态密码生成器 | `otp-generator` | TOTP 动态码（密钥→多算法 6 位码滚动），支持十六进制密钥/时间戳模式 | B | W5 |
| 文件类型查询 | `mime-types` | MIME 类型速查表 | A | W3 |
| 登录令牌解析 | `jwt-parser` | JWT 解码为 Header/Payload | A | W2 |
| 键盘按键代码查询 | `keycode-info` | 按键监听→key/code/keyCode 展示 | A | W4 |
| 字符串转网址格式 | `slugify-string` | 字符串→slug，复制 | A | **W1** |
| 网页可视化编辑器 | `html-wysiwyg-editor` | 富文本可视化编辑（contenteditable 工具栏） | B | W5 |
| 浏览器版本信息查询 | `user-agent-parser` | UA 字符串→浏览器/引擎/OS 解析 | B | W4 |
| 网页状态码查询 | `http-status-codes` | HTTP 状态码速查表 | A | W3 |
| JSON 差异比较 | `json-diff` | 双栏 JSON 结构化差异 | B | W2 |
| 安全链接解码器 | `safelink-decoder` | Outlook SafeLink 等跳转链还原真实 URL | A | W3 |

#### 开发工具（15 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 随机端口生成器 | `random-port-generator` | 随机端口生成，复制/刷新 | A | **W1** |
| 定时任务表达式生成 | `crontab-generator` | cron 表达式生成/解析（复用 `cronUtils.ts`） | A | W2 |
| JSON 格式化 | `json-prettify` | 缩进可调 JSON 美化 | A | W2 |
| JSON 压缩 | `json-minify` | JSON 压缩单行 | A | W2 |
| JSON 转 CSV | `json-to-csv` | JSON 文件/文本→CSV | A | W2 |
| Markdown 表格转 CSV | `markdown-table-to-csv` | MD 表格→CSV（文件/粘贴双入口） | A | W2 |
| CSV 工具箱 | `csv-tools` | 预览/转 JSON/转 MD/编码转换（UTF-8/GBK/GB18030/Big5）/分割大文件（交互级实测） | B | W2 |
| SQL 格式化 | `sql-prettify` | SQL 美化（缩进可调） | B | W5 |
| 文件权限计算器 | `chmod-calculator` | rwx 勾选→chmod 数字/命令（生成 `chmod 000 path` 样式） | A | W2 |
| Docker 命令转配置文件 | `docker-run-to-docker-compose-converter` | docker run→docker-compose.yml，可下载 | B | W5 |
| XML 格式化 | `xml-formatter` | 缩进可调 XML 美化 | B | W2 |
| YAML 格式化 | `yaml-prettify` | 缩进可调 YAML 美化 | B | W2 |
| 邮箱整理 | `email-normalizer` | 每行邮箱批量规范化，清空/复制 | A | W3 |
| 正则表达式测试 | `regex-tester` | 正则实时匹配，flags 勾选（g/i/m/s/u/v） | A | W2 |
| 正则表达式速查表 | `regex-memo` | 正则语法速查内容页 | E | W3 |

#### 信息查询（2 个）

| 工具 | slug | 功能（实测） | 依赖 | 波次 |
|------|------|------|------|------|
| 电话号码解析 | `phone-parser-and-formatter` | 电话号码→归属/格式/E.164 解析 | B | W5 |
| 国际银行账号校验 | `iban-validator-and-parser` | IBAN 有效性校验+结构解析 | A | W5 |

**波次统计**：W1 = 框架 + 4 个工具（时间计算器详设 + slugify/随机端口/uuid 三个验证工具）；W2 ≈ 41；W3 ≈ 30；W4 ≈ 11；W5 ≈ 16（含 C 类 4 个 + 高复杂 B 类）。全部 109 个的功能定位已实测确认，波次规格附录只需补充控件级交互细节与边界用例。
'''

s = s[:start] + new_section + s[end:]

s = s.replace(
    '- 其余工具的**逐工具详细规格不在本文展开**——每波次启动时对该波工具出一份波次级附录规格（模板沿用本文 FR 编号 + 边界表 + 验收三件套），避免本文膨胀到不可维护',
    '- 其余 105 个工具的**功能定位已全部实测**并写入 §4.6 总表；逐工具的控件级交互规格按波次出附录（复用本文 FR 编号 + 边界表 + 验收三件套），避免本文膨胀到不可维护')

s = s.replace('## 16. 与历史版本的差异（评审反馈落地记录）',
'''## 16. 与历史版本的差异（评审反馈落地记录）

- v4（2026-09-16）：**109/109 工具页全部逐页浏览器实测完成**，§4.6 功能列整体升级为实测口径（此前为名称推断）；交互级深测工具扩至 11 个（新增数学计算器/温度转换器/hash-text/uuid/ulid/bcrypt/OTP/MAC 查询/text-diff 用 Monaco/html 实体系列/备忘录系列一键复制等实测细节）；§3.1 说明同步。文档进入实施阶段（W1 起）。
''')

open(p, 'w', encoding='utf-8').write(s)
print('doc v4 written, length=', len(s))
