# format-matrix

Open It 全格式矩阵自测脚本：从用户电脑收罗真实文件（collect.mjs）→ 单实例转发逐个打开 → CDP 断言 viewer 渲染（run.mjs）。

## 用法

1. 家用机（有真实文件环境）：`node collect.mjs` 收集样本生成 manifest（样本库本地保存，不入库）。
2. 起 app（release 或 dev，带 CDP）：`WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS=--remote-debugging-port=9222 pnpm tauri dev`（或直接跑 release exe 前设同环境变量）。
3. `node run.mjs` 逐格式断言。

## 断言表现状（2026-10-26 同步）

- media 族（mp4/mp3）：`.media-view` + video/audio 元素（已从 pending 占位升级）
- model 族新增：glb/stl/obj → `.model-view`（canvas + 顶点统计）；fbx → hex 兜底
- ico：`.image-view`（image 查看器六格式已兑现）

## 已知断言注意

- 矩阵读活动标签视图（ViewerHost 只渲染活动标签）——单实例转发下标签按打开顺序激活，最后一个文件的视图即断言对象。
- 无 3D 样本机器：collect.mjs 不会收罗 glb/stl/obj，model 行会显示「无断言定义」跳过；可用 `.temp/cdp-media-probe/gen-model-samples.mjs` 生成的样本补进 manifest。
