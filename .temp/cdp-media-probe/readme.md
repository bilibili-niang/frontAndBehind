# cdp-media-probe

Open It 真机 CDP 断言脚本集（媒体查看器 + 三维模型查看器），2026-10-26 起累积。

## probe.mjs —— 媒体查看器

1. 起 dev 窗口（带 CDP + argv 直开 WAV 样本）：

   ```bash
   cd open-it
   WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 pnpm tauri dev -- -- "C:\Users\andes\AppData\Local\Temp\zcode-media\test-440hz.wav"
   ```

2. 另开终端：`node P:/frontAndBehind/.temp/cdp-media-probe/probe.mjs`

断言组：A 组 WAV 直开（argv 拉取模型 → audio 元素、asset:// 协议、无错误横幅、空格键驱动真实播放）；B 组坏 mp4（video 形态、错误横幅、系统程序打开、切回状态保持）。

样本：`test-440hz.wav`（Node 生成 440Hz 正弦波 PCM）、`fake-corrupt.mp4`（0x41 填充假 mp4）。

## probe-model.mjs —— 三维模型查看器

1. 先生成样本：`node gen-model-samples.mjs`（手写单三角形 glb + 二进制 stl + 损坏 glb + 假 fbx）。
   ⚠️ app 开着对应文件时样本被 mmap 锁定不可重写——先关 app 再生成。
2. 起 dev：`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 pnpm tauri dev -- -- "C:\Users\andes\AppData\Local\Temp\zcode-media\triangle.glb"`
3. `node probe-model.mjs`

断言组：A 组 glb argv 冷启动直开（拉取模型 → canvas WebGL 尺寸非零、parse 成功、顶点统计、loading 消失）；B 组 stl 二开转发（点击标签后读 stats）；C 组损坏 glb 错误横幅 + 系统程序按钮；D 组假 fbx 路由 hex 兜底；E 组切回标签渲染恢复。

坑入档：
- **glTF 规范：JSON chunk pad 必须空格 0x20**（BIN chunk 才允许 0x00），手写 glb 用 0x00 会让 GLTFLoader JSON.parse 报错。
- **vite 新依赖预打包 reload 会冲掉一次性拉取的 argv state**（dev 冷启动 + 新依赖首启窗口）；vite 缓存热后正常。生产无 reload 不受影响。
- Windows 活跃 mmap 文件拒绝重写——改样本前先关 app。
- ViewerHost 只渲染活动标签 viewer——断言非活动标签内容需先点击该标签。

