/** 加密安全类 12 页批量 i18n。锚点未匹配收集警告不中断，逐页写盘。 */
import fs from 'node:fs'
const root = 'Z:/frontAndBehind/frontApps/apps/admin/src/views/tools/'
const missed = []

const edit = (key, replacements) => {
  const p = `${root}${key}/index.tsx`
  let src = fs.readFileSync(p, 'utf8')
  if (src.includes("t('tools.item.")) { console.log('skip (done)', key); return }
  if (!src.includes('useI18n')) {
    src = src.replace(/(import \{[^}]*\} from 'vue'\n)/, `$1import { useI18n } from 'vue-i18n'\n`)
  }
  if (!src.includes('const { t } = useI18n()')) {
    src = src.replace(/(setup\(\)\s*\{\n)/, `$1    const { t } = useI18n()\n`)
  }
  // ToolPageShell 单行或三行形式
  src = src.replace(/<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`)
  src = src.replace(/<ToolPageShell\n\s*title="[^"]*"\n\s*description="[^"]*"\n\s*>/g,
    `<ToolPageShell\n        title={t('tools.item.${key}.title')}\n        description={t('tools.item.${key}.desc')}\n      >`)
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('token-generator', [
  ['<span class="tool-plain__label">长度</span>', "<span class=\"tool-plain__label\">{t('tools.ui.tokenLength')}</span>"],
  ['<span class="tool-plain__label">数量</span>', "<span class=\"tool-plain__label\">{t('tools.ui.tokenCount')}</span>"],
  ['<Button onClick={() => (seed.value += 1)}>刷新</Button>', '<Button onClick={() => (seed.value += 1)}>{t(\'tools.ui.refresh\')}</Button>'],
  ['<span class="tool-plain__label">字符集</span>', "<span class=\"tool-plain__label\">{t('tools.ui.tokenCharset')}</span>"],
  ["['digits', '数字']", "['digits', t('tools.ui.tokenDigits')]"],
  ["['lowercase', '小写字母']", "['lowercase', t('tools.ui.tokenLower')]"],
  ["['uppercase', '大写字母']", "['uppercase', t('tools.ui.tokenUpper')]"],
  ["['symbols', '符号']", "['symbols', t('tools.ui.tokenSymbols')]"],
  ['<span class="tool-plain__label">生成结果（{tokens.value.length} 条）</span>', '<span class="tool-plain__label">{t(\'tools.ui.tokenResults\', { count: tokens.value.length })}</span>'],
  ["copyText(joined.value, '已复制全部令牌')", "copyText(joined.value, t('tools.ui.copiedAllTokens'))"],
  ['复制全部', "{t('tools.ui.copyAll')}"],
])

edit('hash-text', [
  ['<span class="tool-plain__label">输入文本</span>', "<span class=\"tool-plain__label\">{t('tools.ui.hashInputPlaceholder')}</span>"],
  ['placeholder="输入或粘贴文本…"', "placeholder={t('tools.ui.hashInputPlaceholder')}"],
  ['copyText(row.value, `已复制 ${row.label}`)', "copyText(row.value, t('tools.ui.copiedUnit', { name: row.label }))"],
])

edit('bcrypt', [
  ['<TabPane key="hash" tab="生成哈希">', '<TabPane key="hash" tab={t(\'tools.ui.bcryptGenerateHash\')}>'],
  ['<span class="tool-plain__label">明文</span>', "<span class=\"tool-plain__label\">{t('tools.ui.bcryptPlaintext')}</span>"],
  ['placeholder="要哈希的文本"', "placeholder={t('tools.ui.bcryptPlaintextPlaceholder')}"],
  ['<span class="tool-plain__label">成本轮数（4~12）</span>', '<span class="tool-plain__label">{t(\'tools.ui.bcryptRounds\')}</span>'],
  ['\n              生成\n', "\n              {t('tools.ui.bcryptGenerate')}\n"],
  ["copyText(hashOutput.value, '已复制哈希')", "copyText(hashOutput.value, t('tools.ui.copiedHash'))"],
  ["<p class=\"tool-plain__label\">轮数每 +1 耗时翻倍；存储场景建议 10 以上。</p>", "<p class=\"tool-plain__label\">{t('tools.ui.bcryptRoundsNote')}</p>"],
  ['<TabPane key="verify" tab="比对校验">', '<TabPane key="verify" tab={t(\'tools.ui.bcryptVerify\')}>'],
  ['<span class="tool-plain__label">待校验明文</span>', '<span class="tool-plain__label">{t(\'tools.ui.bcryptVerifyPlaintext\')}</span>'],
  ['<span class="tool-plain__label">bcrypt 哈希（$2a$10$…）</span>', '<span class="tool-plain__label">{t(\'tools.ui.bcryptHashPlaceholder\')}</span>'],
  ['\n                校验\n', "\n                {t('tools.ui.bcryptCheck')}\n"],
  ["{verifyResult.value ? '匹配' : '不匹配'}", "{verifyResult.value ? t('tools.ui.bcryptMatch') : t('tools.ui.bcryptNoMatch')}"],
])

edit('uuid-generator', [
  ["copyText(joined.value, '已复制全部标识')", "copyText(joined.value, t('tools.ui.copiedAllIds'))"],
  ['复制全部', "{t('tools.ui.copyAll')}"],
])

edit('ulid-generator', [
  ['<Radio.Button value="raw">原始格式</Radio.Button>', '<Radio.Button value="raw">{t(\'tools.ui.ulidRaw\')}</Radio.Button>'],
  ['<Radio.Button value="json">JSON 数组</Radio.Button>', '<Radio.Button value="json">{t(\'tools.ui.ulidJson\')}</Radio.Button>'],
  ['<Button onClick={() => (seed.value += 1)}>刷新</Button>', '<Button onClick={() => (seed.value += 1)}>{t(\'tools.ui.refresh\')}</Button>'],
  ['<span class="tool-plain__label">生成结果（{ulids.value.length} 条）</span>', '<span class="tool-plain__label">{t(\'tools.ui.tokenResults\', { count: ulids.value.length })}</span>'],
  ["copyText(output.value, '已复制全部 ULID')", "copyText(output.value, t('tools.ui.copiedAllUlid'))"],
  ['复制全部', "{t('tools.ui.copyAll')}"],
])

edit('encryption', [
  ['<Radio.Button value="encrypt">加密</Radio.Button>', '<Radio.Button value="encrypt">{t(\'tools.ui.encrypt\')}</Radio.Button>'],
  ['<Radio.Button value="decrypt">解密</Radio.Button>', '<Radio.Button value="decrypt">{t(\'tools.ui.decrypt\')}</Radio.Button>'],
  ["<span class=\"tool-plain__label\">{mode.value === 'encrypt' ? '明文' : '密文（v1.salt.iv.cipher）'}</span>",
   "<span class=\"tool-plain__label\">{mode.value === 'encrypt' ? t('tools.ui.bcryptPlaintext') : t('tools.ui.ciphertextLabel')}</span>"],
  ['<span class="tool-plain__label">密钥</span>', "<span class=\"tool-plain__label\">{t('tools.ui.secretKey')}</span>"],
  ['placeholder="口令（用于派生密钥）"', "placeholder={t('tools.ui.secretPlaceholder')}"],
  ["{mode.value === 'encrypt' ? '加密' : '解密'}", "{mode.value === 'encrypt' ? t('tools.ui.encrypt') : t('tools.ui.decrypt')}"],
  ["copyText(output.value, '已复制结果')", "copyText(output.value, t('tools.ui.copiedResult'))"],
])

edit('bip39-generator', [
  [`const STRENGTH_WORDS: Record<Strength, string> = {
  128: '12 词',
  160: '15 词',
  192: '18 词',
  224: '21 词',
  256: '24 词'
}`, `const STRENGTH_WORD_KEYS: Record<Strength, string> = {
  128: 'tools.ui.bip39Words12',
  160: 'tools.ui.bip39Words15',
  192: 'tools.ui.bip39Words18',
  224: 'tools.ui.bip39Words21',
  256: 'tools.ui.bip39Words24'
}`],
  ['{STRENGTH_WORDS[s]}（{s} 位熵）', "{t(STRENGTH_WORD_KEYS[s])}（{t('tools.ui.bip39Entropy', { bits: s })}）"],
  ['<Button onClick={generate}>重新生成</Button>', '<Button onClick={generate}>{t(\'tools.ui.bip39Regenerate\')}</Button>'],
  ["copyText(mnemonic.value, '已复制助记词')", "copyText(mnemonic.value, t('tools.ui.copiedMnemonic'))"],
  ['复制助记词', "{t('tools.ui.copyMnemonic')}"],
  ['⚠️ 助记词即资产控制权：离线抄写保管，切勿截图/联网存储。本工具仅供学习演示。', "{t('tools.ui.bip39Warning')}"],
])

edit('hmac-generator', [
  ['<span class="tool-plain__label">消息</span>', "<span class=\"tool-plain__label\">{t('tools.ui.hmacMessage')}</span>"],
  ['placeholder="输入消息内容…"', "placeholder={t('tools.ui.hmacMessagePlaceholder')}"],
  ['<span class="tool-plain__label">密钥</span>', "<span class=\"tool-plain__label\">{t('tools.ui.secretKey')}</span>"],
  ['placeholder="输入密钥…"', "placeholder={t('tools.ui.hmacKeyPlaceholder')}"],
  ['<span class="tool-plain__label">哈希算法</span>', "<span class=\"tool-plain__label\">{t('tools.ui.hmacAlgorithm')}</span>"],
  ['<span class="tool-plain__label">HMAC 结果（hex）</span>', '<span class="tool-plain__label">{t(\'tools.ui.hmacResult\')}</span>'],
  ["copyText(result.value, '已复制 HMAC')", "copyText(result.value, t('tools.ui.copiedHmac'))"],
])

edit('rsa-key-pair-generator', [
  ['<Radio.Button value={2048}>2048 位</Radio.Button>', '<Radio.Button value={2048}>{t(\'tools.ui.rsaBits\', { bits: 2048 })}</Radio.Button>'],
  ['<Radio.Button value={3072}>3072 位</Radio.Button>', '<Radio.Button value={3072}>{t(\'tools.ui.rsaBits\', { bits: 3072 })}</Radio.Button>'],
  ['<Radio.Button value={4096}>4096 位</Radio.Button>', '<Radio.Button value={4096}>{t(\'tools.ui.rsaBits\', { bits: 4096 })}</Radio.Button>'],
  ['<Button type="primary" loading={busy.value} onClick={generate}>生成密钥对</Button>', '<Button type="primary" loading={busy.value} onClick={generate}>{t(\'tools.ui.rsaGenerate\')}</Button>'],
  ['<span class="tool-plain__label">公钥（PEM，{keyPair.value.bits} 位）</span>', '<span class="tool-plain__label">{t(\'tools.ui.rsaPublicKey\', { bits: keyPair.value.bits })}</span>'],
  ['<span class="tool-plain__label">私钥（PEM，请妥善保管）</span>', '<span class="tool-plain__label">{t(\'tools.ui.rsaPrivateKey\')}</span>'],
  ["copyText(keyPair.value?.publicKeyPem ?? '', '已复制公钥')", "copyText(keyPair.value?.publicKeyPem ?? '', t('tools.ui.copiedPublicKey'))"],
  ["copyText(keyPair.value?.privateKeyPem ?? '', '已复制私钥')", "copyText(keyPair.value?.privateKeyPem ?? '', t('tools.ui.copiedPrivateKey'))"],
])

edit('password-strength-analyser', [
  ['<span class="tool-plain__label">密码</span>', "<span class=\"tool-plain__label\">{t('tools.ui.pwdPassword')}</span>"],
  ['placeholder="输入要分析的密码…"', "placeholder={t('tools.ui.pwdPlaceholder')}"],
  ['强度：{analysis.value.label}（{analysis.value.score}/4）· 熵约 {analysis.value.entropyBits} bits',
   "{t('tools.ui.pwdStrength', { label: analysis.value.label, score: analysis.value.score, bits: analysis.value.entropyBits })}"],
  ['<span class="tool-plain__label">发现的问题</span>', '<span class="tool-plain__label">{t(\'tools.ui.pwdIssues\')}</span>'],
  ['<p class="tool-plain__label">输入密码后即时分析</p>', '<p class="tool-plain__label">{t(\'tools.ui.pwdHint\')}</p>'],
  ['<Button type="primary" onClick={generate}>生成 16 位强密码</Button>', '<Button type="primary" onClick={generate}>{t(\'tools.ui.pwdGenerate\')}</Button>'],
  ['<Button disabled={!password.value} onClick={() => copyText(password.value, \'已复制密码\')}>复制当前</Button>', '<Button disabled={!password.value} onClick={() => copyText(password.value, t(\'tools.ui.copiedPassword\'))}>{t(\'tools.ui.pwdCopyCurrent\')}</Button>'],
])

edit('pdf-signature-checker', [
  ["error.value = '请选择 PDF 文件'", "error.value = t('tools.ui.pdfSelectFile')"],
  ['error.value = `解析失败：${(e as Error).message}`', "error.value = t('tools.ui.pdfParseFailed', { message: (e as Error).message })"],
  ["return { color: 'green', text: '含数字签名结构（acrobat 签名域）' }", "return { color: 'green', text: t('tools.ui.pdfSignedAcrobat') }"],
  ["return { color: 'orange', text: '含 ByteRange 签名数据，但缺 /SigFlags 标记' }", "return { color: 'orange', text: t('tools.ui.pdfByteRangeOnly') }"],
  ["return { color: 'red', text: '未检出数字签名结构' }", "return { color: 'red', text: t('tools.ui.pdfNoSignature') }"],
  ['<Tag>签名数据 {result.value.signatureCount} 处</Tag>', '<Tag>{t(\'tools.ui.pdfSignatureData\', { count: result.value.signatureCount })}</Tag>'],
  ["{ label: '/SigFlags（签名标志）', value: result.value.hasSignatureFlag ? '存在' : '不存在' }", "{ label: t('tools.ui.pdfSigFlags'), value: result.value.hasSignatureFlag ? t('tools.ui.pdfPresent') : t('tools.ui.pdfAbsent') }"],
  ["{ label: '/ByteRange（签名覆盖范围）', value: result.value.hasByteRange ? '存在' : '不存在' }", "{ label: t('tools.ui.pdfByteRange'), value: result.value.hasByteRange ? t('tools.ui.pdfPresent') : t('tools.ui.pdfAbsent') }"],
  ["{ label: '证书/外观对象', value: result.value.hasCertificate ? '存在' : '不存在' }", "{ label: t('tools.ui.pdfCertificate'), value: result.value.hasCertificate ? t('tools.ui.pdfPresent') : t('tools.ui.pdfAbsent') }"],
  ["{ label: '文件大小', value: formatFileSize(result.value.size) }", "{ label: t('tools.ui.pdfFileSize'), value: formatFileSize(result.value.size) }"],
  ['说明：本工具只检查签名结构存在性；证书链有效性、文档签署后是否被改动请用 Adobe Acrobat 等完整验证。', "{t('tools.ui.pdfNote')}"],
  ['<p class="tool-plain__label">选择 PDF 后自动检查</p>', '<p class="tool-plain__label">{t(\'tools.ui.pdfHint\')}</p>'],
])

edit('data-masker', [
  ['\n              手机号\n', "\n              {t('tools.ui.maskPhone')}\n"],
  ['\n              身份证\n', "\n              {t('tools.ui.maskId')}\n"],
  ['\n              邮箱\n', "\n              {t('tools.ui.maskEmail')}\n"],
  ['\n              银行卡\n', "\n              {t('tools.ui.maskBank')}\n"],
  ['<span class="tool-plain__label">原文</span>', "<span class=\"tool-plain__label\">{t('tools.ui.maskOriginal')}</span>"],
  ['<span class="tool-plain__label">脱敏结果</span>', "<span class=\"tool-plain__label\">{t('tools.ui.maskResult')}</span>"],
  ["copyText(output.value, '已复制脱敏结果')", "copyText(output.value, t('tools.ui.copiedMasked'))"],
  ['复制结果', "{t('tools.ui.copyResult')}"],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
