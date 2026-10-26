# OpenIt 三维模型查看器功能需求

> 日期：2026-10-26 ｜ 作者：icestone + AI ｜ 状态：已实施（2026-10-26 当日落地，验收对照见文末）
> 关系：功能矩阵新增格式族（PRD §3.3 未列 3D——本文档为矩阵扩展），模式对齐 [媒体查看器需求](OpenIt媒体查看器功能需求.md)

---

## 1. 背景

Open It 查看能力矩阵已覆盖代码/文档/表格/图片/媒体/二进制六大族，但 **3D 模型文件**（glb/gltf/stl/obj 等）双击后落入 hex 兜底或未知扩展按文本渲染乱码——这类文件在设计/3D 打印/游戏资产场景高频，且用户同日明确要求支持。

WebView2 基于 Chromium，**WebGL2 原生可用**；three.js 的 GLTFLoader/STLLoader/OBJLoader 是该场景事实标准，纯前端解析渲染，零新增 IPC 命令（延续 asset 直读通路：`fetch(convertFileSrc(path))` → ArrayBuffer → loader.parse）。

## 2. 目标

1. glb/gltf/stl/obj 四格式双击即出 3D 视图：轨道旋转/缩放/平移，打开即自动居中适配视口。
2. 铁律延续：其余 3D 扩展名（fbx/blend/3ds/dae/step/stp/ply/blend1）静态路由 hex 兜底，永不乱码渲染。
3. 安装包增量 ≤ 1MiB（three 按需动态 import 独立 chunk，首屏不载）。

## 3. 范围

### 包含

- `viewers/model/ModelView.vue`：three.js 渲染（WebGLRenderer + OrbitControls），加载态/错误态/自动居中/白底主题跟随（外壳明暗双档背景色）。
- registry：`MODEL_EXTS = glb/gltf/stl/obj` → `model` kind；`KNOWN_BINARY_EXTS` 补 fbx/blend/blend1/3ds/dae/step/stp/ply/usd/usda/usdc/usdz（hex 兜底）。
- 操作栏：适合视图（重置相机）、线框切换、自动旋转开关。
- 快捷键：无新增（ViewerToolbar + 鼠标交互覆盖，OrbitControls 惯例）。
- 文件大小护栏：> 300MB 显式报错（parse 前置检查，不静默）。

### 不包含

- fbx/dae/step 等封闭格式解析（Loader 重且格式封闭，hex 兜底 + 系统程序打开按钮承接）。
- 材质编辑/剖切/测量/爆炸图（工程向功能，非「3 秒查看器」定位）。
- ply/xyz 点云（Loader 有但场景窄，v2 再议）。

### 后续

- FBXLoader（v2 评估）、PLYLoader、模型信息面板（顶点/网格统计）。

## 4. 用户故事

- 作为 用户，我想要 双击 glb 文件立即看到模型并可拖拽旋转，以便 3 秒确认模型内容。
- 作为 用户，我想要 打开 3D 打印用的 stl 时模型自动居中适配，以便 不用调试相机就能看全。
- 作为 用户，我想要 打开 fbx 时看到明确提示并可一键用系统程序打开，以便 知道不是软件坏了。

## 5. UI/UX

- 主体：全视口 WebGL canvas（`devicePixelRatio` 感知），背景色随外壳主题（浅色 `--oi-bg`、深色 `#101114`，与 media-stage 一致）。
- 加载态：fetch + parse 期间 spinner/「解析中」文案；错误态：横幅（格式损坏/超上限）+ 用系统程序打开按钮（同 media 模式）。
- 操作栏（ViewerToolbar）：适合视图 / 线框 / 自动旋转三动作。
- reduced-motion：自动旋转默认关。

## 6. API 契约（IPC / bridge）

**零新增 Rust 命令**。数据通路：`fetch(convertFileSrc(path)) → arrayBuffer → three Loader.parse(buffer)`；registry 静态路由 + `KNOWN_BINARY_EXTS` 兜底，tabs store 复用现有字段。

## 7. 数据模型

无新表无新 settings key（线框/自动旋转为会话内状态）。

## 8. 边界与异常

| 场景 | 期望行为 |
|------|---------|
| 损坏/非法格式文件 | parse 抛错 → 错误横幅 + 系统程序打开 |
| 文件 > 300MB | 前置显式报错（横幅），不进 parse |
| gltf 引用外部 bin/贴图（拆分文件） | parse 报缺资源 → 错误横幅（v1 不做外部资源解析，提示「建议使用 glb 单文件格式」） |
| 标签切走再切回 | ViewerHost 按 tab remount（现有语义），重新加载 |
| 关标签 | WebGL 资源释放（renderer.dispose + geometry/material 递归 dispose），GPU 内存不泄漏 |
| 无 WebGL2 环境 | renderer 创建失败 → 错误横幅 |

## 9. 风险

| 风险 | 等级 | 缓解 |
|------|------|------|
| three 体积增量超预算 | 低 | 动态 import 独立 chunk；打包实测核体积 |
| 大模型 parse 阻塞主线程 | 中 | v1 接受（查看器场景模型多为轻量）；卡顿反馈再上 worker（v2） |
| jsdom 无 WebGL | 已知 | 组件测试 mock three 渲染层，真机探针验证 WebGL 实路径 |
| 本机无 3D 样本文件 | 已知 | 手写生成最小 glb（单三角形）+ 二进制 stl 样本（脚本入 .temp），真机断言渲染 |

## 10. 验收标准

| # | 标准 | 结果（2026-10-26） |
|---|------|-------------------|
| 1 | registry 分流 vitest 钉死 | ✅ glb/gltf/stl/obj → model，fbx/blend/step/ply/usdz 等 → binary（hex） |
| 2 | 真机 CDP 探针 | ✅ **10/10**：手写 glb argv 直开 → canvas WebGL 尺寸非零 + parse 成功 + 顶点统计；stl parse 统计「3 顶点」；损坏 glb 错误横幅 + 系统程序按钮；假 fbx 路由 hex；切回标签渲染恢复（`.temp/cdp-media-probe/probe-model.mjs`） |
| 3 | vitest ≥4 + cargo 不回归 | ✅ 实际新增 8 用例（modelView 7 + registry 补充分流），vitest **129 全绿**；Rust 零改动 |
| 4 | NSIS ≤5.5MiB | ✅ **4.11MiB**（three 动态 import 独立 chunk，增量仅 +0.19MiB） |

### 实施进度（2026-10-26）

- `viewers/model/ModelView.vue`：three 0.186 动态 import 独立 chunk；fetch(asset.localhost) → ArrayBuffer → GLTFLoader/STLLoader/OBJLoader.parse 三分流（obj 文本 TextDecoder）；Box3 居中自适应相机、OrbitControls（阻尼+自动旋转）、线框切换、顶点统计指示、300MB 前置护栏、错误横幅 + plugin-opener 兜底、卸载全链 dispose（geometry/material/renderer/forceContextLoss）、loadSeq 代际号防旧 parse 回调竞态。
- registry：`MODEL_EXTS` 四格式 + `KNOWN_MODEL_BINARY_EXTS` 12 格式入 hex 兜底。
- 探针 `probe-model.mjs` + 样本生成 `gen-model-samples.mjs`（手写 glb/stl——本机无 3D 资产）。

### 实测坑（入档）

- **glTF 规范：JSON chunk pad 必须空格 0x20**（BIN chunk 才允许 0x00）——手写 glb 用 0x00 会让 GLTFLoader 报「Unexpected non-whitespace character after JSON」。
- **vite 新依赖预打包 reload 冲掉一次性 argv 拉取**：dev 冷启动 + 新依赖（three）首启窗口，页面 reload 使 take() 已消费的 state 丢失；vite 缓存热后正常，生产无 reload 不受影响。
- Windows 活跃 mmap 文件拒绝重写——app 开着模型文件时样本脚本重写会 UNKNOWN 错误，先关 app。
- ViewerHost 只渲染活动标签 viewer——探针断言非活动标签内容需先点击该标签。

## 11. 后续行动

1. ~~实施 + 测试 + 真机探针~~ ✅ 2026-10-26 当轮完成（10/10）。
2. ~~打包核体积~~ ✅ 4.11MiB。
3. 真实设计资产模型复跑探针（家用机如有 fbx/复杂 glb 可追加验证 FBXLoader 需求紧迫度）。
4. 文档索引台账回写 ✅。
