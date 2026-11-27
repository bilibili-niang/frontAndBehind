/** 网络类 8 页批量 i18n。锚点未匹配收集警告不中断。 */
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
  src = src.replace(/<ToolPageShell title="[^"]*" description="[^"]*">/g,
    `<ToolPageShell title={t('tools.item.${key}.title')} description={t('tools.item.${key}.desc')}>`)
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('local-ip-address', [
  ["kind: '本地' | 'mDNS 别名'", "kind: string"],
  ["error.value = '未收集到任何候选地址（浏览器限制或网络不可用）'", "error.value = t('tools.ui.ipNoCandidates')"],
  ["pushUnique(address, 'mDNS 别名', 'IPv4')", "pushUnique(address, t('tools.ui.ipKindMdns'), 'IPv4')"],
  ["pushUnique(address, '本地', 'IPv6')", "pushUnique(address, t('tools.ui.ipKindLocal'), 'IPv6')"],
  ["pushUnique(address, '本地', 'IPv4')", "pushUnique(address, t('tools.ui.ipKindLocal'), 'IPv4')"],
  ['error.value = `探测失败：${(e as Error).message}`', "error.value = t('tools.ui.ipDetectFailed', { message: (e as Error).message })"],
  ['<Button type="primary" loading={running.value} onClick={detect}>重新检测</Button>', '<Button type="primary" loading={running.value} onClick={detect}>{t(\'tools.ui.ipRedetect\')}</Button>'],
  ["copyText(c.address, '已复制地址')", "copyText(c.address, t('tools.ui.copiedAddress'))"],
  ['<p class="tool-plain__label">点击「重新检测」开始</p>', '<p class="tool-plain__label">{t(\'tools.ui.ipClickDetect\')}</p>'],
  ['<Tag>公网出口 IP 不在此列</Tag>', '<Tag>{t(\'tools.ui.ipPublicExcluded\')}</Tag>'],
  ['<Tag color="orange">Chrome 默认以 mDNS 别名隐藏本机 IP</Tag>', '<Tag color="orange">{t(\'tools.ui.ipChromeMdns\')}</Tag>'],
  ['说明：现代浏览器出于防追踪默认用 mDNS（xxx.local）替代真实内网 IP；想看真实 IP 需在浏览器设置中放行本站摄像头/网络权限。', "{t('tools.ui.ipNote')}"],
])

edit('local-mac-address', [
  ['note="网页标准出于防追踪考虑不提供 MAC 读取 API，任何声称能读 MAC 的网页都值得怀疑。"', "note={t('tools.ui.macGuideNote')}"],
])

edit('ipv4-subnet-calculator', [
  ["{ label: '网络地址'", "{ label: t('tools.ui.subnetNetwork')"],
  ["{ label: '广播地址'", "{ label: t('tools.ui.subnetBroadcast')"],
  ["{ label: '子网掩码'", "{ label: t('tools.ui.subnetMask')"],
  ["{ label: '反掩码（wildcard）'", "{ label: t('tools.ui.subnetWildcard')"],
  ["{ label: '二进制掩码'", "{ label: t('tools.ui.subnetBinaryMask')"],
  ["{ label: '首个可用主机'", "{ label: t('tools.ui.subnetFirstHost')"],
  ["{ label: '最后一个可用主机'", "{ label: t('tools.ui.subnetLastHost')"],
  ["{ label: '可用主机数'", "{ label: t('tools.ui.subnetUsableHosts')"],
  ["{ label: '地址总数'", "{ label: t('tools.ui.subnetTotalAddresses')"],
  ['placeholder="如 192.168.1.1/24 或 192.168.1.1 255.255.255.0"', "placeholder={t('tools.ui.subnetPlaceholder')}"],
  ['<Button onClick={() => shiftBlock(-1)}>上一块</Button>', '<Button onClick={() => shiftBlock(-1)}>{t(\'tools.ui.subnetPrev\')}</Button>'],
  ['<Button onClick={() => shiftBlock(1)}>下一块</Button>', '<Button onClick={() => shiftBlock(1)}>{t(\'tools.ui.subnetNext\')}</Button>'],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
])

edit('ipv4-address-converter', [
  ["{ label: '点分十进制'", "{ label: t('tools.ui.ipFormatDotted')"],
  ["{ label: '十进制整数'", "{ label: t('tools.ui.ipFormatDecimal')"],
  ["{ label: '十六进制'", "{ label: t('tools.ui.ipFormatHex')"],
  ["{ label: '二进制'", "{ label: t('tools.ui.ipFormatBinary')"],
  ["{ label: 'IPv6 映射（完整）'", "{ label: t('tools.ui.ipFormatIpv6Full')"],
  ["{ label: 'IPv6 映射（十六进制短格式）'", "{ label: t('tools.ui.ipFormatIpv6Short')"],
  ['placeholder="如 192.168.1.1"', "placeholder={t('tools.ui.ipv4Placeholder')}"],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
])

edit('ipv4-range-expander', [
  ['<span class="tool-plain__label">起始地址</span>', "<span class=\"tool-plain__label\">{t('tools.ui.ipStartAddr')}</span>"],
  ['placeholder="如 192.168.0.0"', "placeholder={t('tools.ui.ipStartPlaceholder')}"],
  ['<span class="tool-plain__label">结束地址</span>', "<span class=\"tool-plain__label\">{t('tools.ui.ipEndAddr')}</span>"],
  ['placeholder="如 192.168.0.255"', "placeholder={t('tools.ui.ipEndPlaceholder')}"],
  ['共 {result.value.cidrs.length} 个 CIDR 块 · {result.value.total.toLocaleString(\'zh-CN\')} 个地址',
   "{t('tools.ui.ipRangeSummary', { count: result.value.cidrs.length, total: result.value.total.toLocaleString('zh-CN') })}"],
  ["copyText(joined.value, '已复制全部网段')", "copyText(joined.value, t('tools.ui.copiedAllNetworks'))"],
  ['复制全部', "{t('tools.ui.copyAll')}"],
])

edit('mac-address-lookup', [
  ['placeholder="如 8C:BE:BE 或 00-1A-A1"', "placeholder={t('tools.ui.macLookupPlaceholder')}"],
  ['<p class="tool-plain__label">输入后自动查询</p>', '<p class="tool-plain__label">{t(\'tools.ui.macLookupHint\')}</p>'],
  ['<span class="unit-pane__row-name">OUI 前缀</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.macOuiPrefix\')}</span>'],
  ['<span class="unit-pane__row-name">厂商</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.macVendor\')}</span>'],
  ["{result.value.data.vendor ?? '未命中精选表'}", "{result.value.data.vendor ?? t('tools.ui.macNotInTable')}"],
  ["copyText(result.value?.ok ? (result.value.data.vendor ?? '') : '', '已复制厂商名')", "copyText(result.value?.ok ? (result.value.data.vendor ?? '') : '', t('tools.ui.copiedVendor'))"],
  ['复制厂商', "{t('tools.ui.macCopyVendor')}"],
])

edit('mac-address-generator', [
  ['<span class="tool-plain__label">数量</span>', "<span class=\"tool-plain__label\">{t('tools.ui.tokenCount')}</span>"],
  ['<span class="tool-plain__label">前缀（可空，如 aa:bb:cc）</span>', '<span class="tool-plain__label">{t(\'tools.ui.macPrefixLabel\')}</span>'],
  ['placeholder="留空则完全随机"', "placeholder={t('tools.ui.macPrefixPlaceholder')}"],
  ['<Button onClick={() => (seed.value += 1)}>刷新</Button>', '<Button onClick={() => (seed.value += 1)}>{t(\'tools.ui.refresh\')}</Button>'],
  ['<Radio.Button value="lower">小写</Radio.Button>', '<Radio.Button value="lower">{t(\'tools.ui.macLower\')}</Radio.Button>'],
  ['<Radio.Button value="upper">大写</Radio.Button>', '<Radio.Button value="upper">{t(\'tools.ui.macUpper\')}</Radio.Button>'],
  ['<span class="tool-plain__label">生成结果（{macs.value.length} 条）</span>', '<span class="tool-plain__label">{t(\'tools.ui.tokenResults\', { count: macs.value.length })}</span>'],
  ["copyText(joined.value, '已复制全部 MAC')", "copyText(joined.value, t('tools.ui.copiedAllMac'))"],
  ['复制全部', "{t('tools.ui.copyAll')}"],
])

edit('ipv6-ula-generator', [
  ["{ label: 'ULA 地址'", "{ label: t('tools.ui.ulaAddress')"],
  ["{ label: 'EUI-64 接口标识'", "{ label: t('tools.ui.ulaInterfaceId')"],
  ["{ label: '可路由块'", "{ label: t('tools.ui.ulaRouteBlock')"],
  ['placeholder="如 00:11:22:33:44:55"', "placeholder={t('tools.ui.macLookupPlaceholder')}"],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
