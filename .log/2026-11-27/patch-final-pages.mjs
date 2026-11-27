/** P4 最后一批：图片视频6 + 信息查询2 + 测量计时3 + 剩余转换器2 = 13 页。 */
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
  src = src.replace(/<ToolPageShell\n\s*title="[^"]*"\n\s*description="[^"]*"\n\s*>/g,
    `<ToolPageShell\n        title={t('tools.item.${key}.title')}\n        description={t('tools.item.${key}.desc')}\n      >`)
  for (const [from, to] of replacements) {
    if (!src.includes(from)) { missed.push(`${key}: ${JSON.stringify(from)}`); continue }
    src = src.split(from).join(to)
  }
  fs.writeFileSync(p, src)
  console.log('patched', key)
}

edit('image-compressor', [
  ['<span class="tool-plain__label">质量（0.1~1）</span>', '<span class="tool-plain__label">{t(\'tools.ui.imageQuality\')}</span>'],
  ['<span class="tool-plain__label">最大宽度（0=原尺寸）</span>', '<span class="tool-plain__label">{t(\'tools.ui.imageMaxWidth\')}</span>'],
  ['重新压缩', "{t('tools.ui.imageRecompress')}"],
  ['<Tag>原始 {formatFileSize(result.value.originalSize)}</Tag>', '<Tag>{t(\'tools.ui.imageOriginal\', { size: formatFileSize(result.value.originalSize) })}</Tag>'],
  ['压缩后 {formatFileSize(result.value.compressedSize)}（', "{t('tools.ui.imageCompressed', { size: formatFileSize(result.value.compressedSize) })}（"],
  ['? `省 ${((1 - result.value.compressedSize / result.value.originalSize) * 100).toFixed(1)}%`', "? t('tools.ui.imageSaved', { percent: ((1 - result.value.compressedSize / result.value.originalSize) * 100).toFixed(1) })"],
  [": '反而更大，试试降质量'", ": t('tools.ui.imageLarger')"],
  ['alt="压缩结果预览"', "alt={t('tools.ui.imagePreviewAlt')}"],
  ['<Button type="primary" onClick={download}>下载 WebP</Button>', '<Button type="primary" onClick={download}>{t(\'tools.ui.imageDownloadWebp\')}</Button>'],
])

edit('qrcode-generator', [
  ['<span class="tool-plain__label">内容</span>', "<span class=\"tool-plain__label\">{t('tools.ui.qrContent')}</span>"],
  ['<span class="tool-plain__label">尺寸（px）</span>', '<span class="tool-plain__label">{t(\'tools.ui.qrSize\')}</span>'],
  ['<span class="tool-plain__label">边距（格）</span>', '<span class="tool-plain__label">{t(\'tools.ui.qrMargin\')}</span>'],
  ['alt="二维码预览"', "alt={t('tools.ui.qrPreviewAlt')}"],
  ['<Button type="primary" onClick={download}>下载 PNG</Button>', '<Button type="primary" onClick={download}>{t(\'tools.ui.qrDownloadPng\')}</Button>'],
  ['<p class="tool-plain__label">输入内容后自动生成</p>', '<p class="tool-plain__label">{t(\'tools.ui.qrHint\')}</p>'],
])

edit('qr-code-reader', [
  ["error.value = 'Canvas 初始化失败'", "error.value = t('tools.ui.qrCanvasFailed')"],
  ["error.value = '未在图片中识别到二维码（试试更清晰/更大的图）'", "error.value = t('tools.ui.qrNoDetect')"],
  ["image.onerror = () => (error.value = '图片加载失败')", "image.onerror = () => (error.value = t('tools.ui.qrImageLoadFailed'))"],
  ["reader.onerror = () => (error.value = '文件读取失败')", "reader.onerror = () => (error.value = t('tools.ui.csvReadFailed'))"],
  ['alt="上传的图片"', "alt={t('tools.ui.qrUploadedImageAlt')}"],
  ['<span class="tool-plain__label">解析结果</span>', '<span class="tool-plain__label">{t(\'tools.ui.qrReadResult\')}</span>'],
  ["copyText(result.value, '已复制解析结果')", "copyText(result.value, t('tools.ui.copiedQrResult'))"],
  ['\n                  复制\n', "\n                  {t('tools.ui.copyShort')}\n"],
])

edit('wifi-qrcode-generator', [
  ['<span class="tool-plain__label">网络名称（SSID）</span>', '<span class="tool-plain__label">{t(\'tools.ui.wifiSsid\')}</span>'],
  ['placeholder="如 zandian-5g"', "placeholder={t('tools.ui.wifiSsidPlaceholder')}"],
  ['<span class="tool-plain__label">密码</span>', '<span class="tool-plain__label">{t(\'tools.ui.wifiPassword\')}</span>'],
  ['placeholder="WiFi 密码"', "placeholder={t('tools.ui.wifiPassword')}"],
  ['<Radio.Button value="nopass">无密码</Radio.Button>', '<Radio.Button value="nopass">{t(\'tools.ui.wifiNoPassword\')}</Radio.Button>'],
  ['隐藏网络', "{t('tools.ui.wifiHidden')}"],
  ['alt="WiFi 二维码"', "alt={t('tools.ui.wifiPreviewAlt')}"],
  ["copyText(payload.value, '已复制 WIFI: 配置串')", "copyText(payload.value, t('tools.ui.copiedWifi'))"],
  ['复制配置串', "{t('tools.ui.wifiCopyPayload')}"],
  ['<p class="tool-plain__label">填写 SSID 后自动生成</p>', '<p class="tool-plain__label">{t(\'tools.ui.wifiHint\')}</p>'],
])

edit('svg-placeholder-generator', [
  ['<span class="tool-plain__label">宽度</span>', "<span class=\"tool-plain__label\">{t('tools.ui.svgWidth')}</span>"],
  ['<span class="tool-plain__label">高度</span>', "<span class=\"tool-plain__label\">{t('tools.ui.svgHeight')}</span>"],
  ['<span class="tool-plain__label">文字（留空显示尺寸）</span>', '<span class="tool-plain__label">{t(\'tools.ui.svgText\')}</span>'],
  ['placeholder="如 头像占位"', "placeholder={t('tools.ui.svgTextPlaceholder')}"],
  ['<span class="tool-plain__label">背景色</span>', '<span class="tool-plain__label">{t(\'tools.ui.svgBgColor\')}</span>'],
  ['<span class="tool-plain__label">文字色</span>', '<span class="tool-plain__label">{t(\'tools.ui.svgTextColor\')}</span>'],
  ['alt="占位图预览"', "alt={t('tools.ui.svgPreviewAlt')}"],
  ["copyText(svg.value, '已复制 SVG 源码')", "copyText(svg.value, t('tools.ui.copiedSvg'))"],
  ['复制 SVG', "{t('tools.ui.copySvg')}"],
  ["copyText(dataUrl.value, '已复制 Base64 URL')", "copyText(dataUrl.value, t('tools.ui.copiedBase64'))"],
  ['复制 Base64', "{t('tools.ui.copyBase64')}"],
  ['<Button onClick={download}>下载 SVG</Button>', '<Button onClick={download}>{t(\'tools.ui.downloadSvg\')}</Button>'],
])

edit('camera-recorder', [
  ["error.value = '摄像头权限被拒绝：请点击地址栏锁图标 → 允许摄像头后重试'", "error.value = t('tools.ui.cameraDenied')"],
  ["error.value = '未检测到摄像头设备'", "error.value = t('tools.ui.cameraNoDevice')"],
  ['error.value = `无法启动摄像头：${err.message}`', "error.value = t('tools.ui.cameraStartFailed', { message: err.message })"],
  ['error.value = `录制启动失败：${(e as Error).message}`', "error.value = t('tools.ui.cameraRecordFailed', { message: (e as Error).message })"],
  ['<Button type="primary" onClick={start}>启动摄像头</Button>', '<Button type="primary" onClick={start}>{t(\'tools.ui.cameraStart\')}</Button>'],
  ['<Button onClick={capturePhoto}>拍照</Button>', '<Button onClick={capturePhoto}>{t(\'tools.ui.cameraCapture\')}</Button>'],
  ["{recording.value ? '停止录制' : '开始录制'}", "{recording.value ? t('tools.ui.cameraStopRec') : t('tools.ui.cameraStartRec')}"],
  ['<Tag color="red">录制中…</Tag>', '<Tag color="red">{t(\'tools.ui.cameraRecording\')}</Tag>'],
  ['<Button onClick={stop}>关闭摄像头</Button>', '<Button onClick={stop}>{t(\'tools.ui.cameraClose\')}</Button>'],
  ['<span class="tool-plain__label">照片</span>', '<span class="tool-plain__label">{t(\'tools.ui.cameraPhoto\')}</span>'],
  ['alt="拍摄照片"', "alt={t('tools.ui.cameraPhotoAlt')}"],
  ['<Button onClick={downloadPhoto}>下载照片</Button>', '<Button onClick={downloadPhoto}>{t(\'tools.ui.cameraDownloadPhoto\')}</Button>'],
  ['<span class="tool-plain__label">录像（WebM）</span>', '<span class="tool-plain__label">{t(\'tools.ui.cameraVideo\')}</span>'],
  ['<Button onClick={downloadVideo}>下载录像</Button>', '<Button onClick={downloadVideo}>{t(\'tools.ui.cameraDownloadVideo\')}</Button>'],
])

edit('phone-parser-and-formatter', [
  ['placeholder="如 +8613812345678 / 13812345678 / +852 1234 5678"', "placeholder={t('tools.ui.phonePlaceholder')}"],
  ['<p class="tool-plain__label">输入后自动解析</p>', '<p class="tool-plain__label">{t(\'tools.ui.phoneHint\')}</p>'],
  ["{ label: '国家/地区'", "{ label: t('tools.ui.phoneCountry')"],
  ["{ label: '国内号码'", "{ label: t('tools.ui.phoneNational')"],
  ["{ label: '国内格式'", "{ label: t('tools.ui.phoneNationalFormat')"],
  ["{ label: '运营商'", "{ label: t('tools.ui.phoneCarrier')"],
  ['说明：简化解析（常见国家区号 + 中国号段运营商参考），非 libphonenumber 全量库；携号转网后运营商仅供参考。', "{t('tools.ui.phoneNote')}"],
])

edit('iban-validator-and-parser', [
  ['placeholder="如 DE89 3704 0044 0532 0130 00"', "placeholder={t('tools.ui.ibanPlaceholder')}"],
  ['<p class="tool-plain__label">输入后自动校验</p>', '<p class="tool-plain__label">{t(\'tools.ui.ibanHint\')}</p>'],
  ["{result.value.valid ? '校验通过' : '校验未通过'}", "{result.value.valid ? t('tools.ui.ibanValid') : t('tools.ui.ibanInvalid')}"],
  ["mod-97 {result.value.mod97Ok ? '通过' : '未过'}", "t('tools.ui.ibanMod97', { result: result.value.mod97Ok ? t('tools.ui.ibanPass') : t('tools.ui.ibanFail') })"],
  ["长度 {result.value.lengthOk ? '合规' : '不符'}", "t('tools.ui.ibanLength', { result: result.value.lengthOk ? t('tools.ui.ibanOk') : t('tools.ui.ibanMismatch') })"],
  ['<span class="unit-pane__row-name">格式化</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.ibanFormatted\')}</span>'],
  ['<span class="unit-pane__row-name">国家代码</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.ibanCountryCode\')}</span>'],
  ['<span class="unit-pane__row-name">校验位</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.ibanCheckDigits\')}</span>'],
])

edit('chronometer', [
  ["{running.value ? '暂停' : elapsed.value > 0 ? '继续' : '开始'}", "{running.value ? t('tools.ui.chronoPause') : elapsed.value > 0 ? t('tools.ui.chronoResume') : t('tools.ui.chronoStart')}"],
  ['<Button onClick={lap} disabled={elapsed.value === 0}>计次</Button>', '<Button onClick={lap} disabled={elapsed.value === 0}>{t(\'tools.ui.chronoLap\')}</Button>'],
  ['<Button onClick={reset} disabled={elapsed.value === 0}>重置</Button>', '<Button onClick={reset} disabled={elapsed.value === 0}>{t(\'tools.ui.chronoReset\')}</Button>'],
  ["copyText(formatTime(elapsed.value), '已复制当前计时')", "copyText(formatTime(elapsed.value), t('tools.ui.copiedChrono'))"],
  ['\n              复制当前\n', "\n              {t('tools.ui.chronoCopyCurrent')}\n"],
  ['<span class="tool-plain__label">计次记录</span>', '<span class="tool-plain__label">{t(\'tools.ui.chronoLaps\')}</span>'],
  ['<span class="unit-pane__row-name">第 {laps.value.length - i} 次</span>', '<span class="unit-pane__row-name">{t(\'tools.ui.chronoLapNo\', { n: laps.value.length - i })}</span>'],
])

edit('temperature-converter', [
  ["placeholder={isValid.value ? '' : '输入数值'}", "placeholder={isValid.value ? '' : t('tools.ui.valuePlaceholder')}"],
])

edit('benchmark-builder', [
  ["{ id: 1, name: '方案 A', valuesText: '12.5 13.1 12.8' }", "{ id: 1, name: t('tools.ui.benchGroupDefault', { letter: 'A' }), valuesText: '12.5 13.1 12.8' }"],
  ["{ id: 2, name: '方案 B', valuesText: '18.2 17.9 18.5' }", "{ id: 2, name: t('tools.ui.benchGroupDefault', { letter: 'B' }), valuesText: '18.2 17.9 18.5' }"],
  ["name: `方案 ${String.fromCharCode(64 + nextId) || nextId}`", "name: t('tools.ui.benchGroupDefault', { letter: String.fromCharCode(64 + nextId) || nextId })"],
  ['<span class="tool-plain__label">组名</span>', '<span class="tool-plain__label">{t(\'tools.ui.benchGroup\')}</span>'],
  ['<span class="tool-plain__label">测量值（ms，空格/逗号分隔）</span>', '<span class="tool-plain__label">{t(\'tools.ui.benchValues\')}</span>'],
  ['placeholder="如 12.5 13.1 12.8"', "placeholder={t('tools.ui.benchValuesPlaceholder')}"],
  ['\n                  删除\n', "\n                  {t('tools.ui.benchDelete')}\n"],
  ['<Button onClick={addGroup}>+ 添加测试组</Button>', '<Button onClick={addGroup}>{t(\'tools.ui.benchAdd\')}</Button>'],
  ['<th>组名</th><th>次数</th><th>均值 (ms)</th><th>中位数</th><th>最小</th><th>最大</th><th>标准差</th><th>相对速度</th>',
   '<th>{t(\'tools.ui.benchGroup\')}</th><th>{t(\'tools.ui.benchCount\')}</th><th>{t(\'tools.ui.benchMean\')}</th><th>{t(\'tools.ui.benchMedian\')}</th><th>{t(\'tools.ui.benchMin\')}</th><th>{t(\'tools.ui.benchMax\')}</th><th>{t(\'tools.ui.benchStdDev\')}</th><th>{t(\'tools.ui.benchRelative\')}</th>'],
  ['<p class="tool-plain__label">录入测量值后自动统计</p>', '<p class="tool-plain__label">{t(\'tools.ui.benchHint\')}</p>'],
  ['<p class="tool-plain__label">标准差越小数据越稳定；相对速度 ×1 为最快组。</p>', '<p class="tool-plain__label">{t(\'tools.ui.benchNote\')}</p>'],
])

edit('date-converter', [
  ["{ label: '本地时间'", "{ label: t('tools.ui.dateLocal')"],
  ["{ label: '数据库格式'", "{ label: t('tools.ui.dateDatabase')"],
  ["{ label: '时间戳（秒）'", "{ label: t('tools.ui.dateTimestampSec')"],
  ["{ label: '时间戳（毫秒）'", "{ label: t('tools.ui.dateTimestampMs')"],
  ["{ label: 'Excel 日期序列'", "{ label: t('tools.ui.dateExcelSerial')"],
  ['\n              现在\n', "\n              {t('tools.ui.dateNow')}\n"],
  ['识别为 ', "{t('tools.ui.dateRecognized')} "],
  ['，点击行复制：', "，{t('tools.ui.copyResult')}："],
  ['copyText(row.value, `已复制${row.label}`)', "copyText(row.value, t('tools.ui.copiedLabel', { label: row.label }))"],
])

edit('markdown-to-html', [
  ['<span class="tool-plain__label">HTML 源码</span>', '<span class="tool-plain__label">{t(\'tools.ui.mdHtmlSource\')}</span>'],
  ["copyText(html.value, '已复制 HTML')", "copyText(html.value, t('tools.ui.copiedHtml'))"],
  ['复制 HTML', "{t('tools.ui.mdCopyHtml')}"],
  ['打印为 PDF', "{t('tools.ui.mdPrintPdf')}"],
  ['<span class="tool-plain__label">预览</span>', '<span class="tool-plain__label">{t(\'tools.ui.mdPreview\')}</span>'],
])

if (missed.length) {
  console.log('\n=== 未匹配锚点 ' + missed.length + ' 处 ===')
  missed.forEach((m) => console.log('  ' + m))
}
