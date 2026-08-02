# 天气 Lottie 动画资源下载清单

> 日期：2026-08-02
> 作者：
> 状态：操作指南

## 0. 背景

`frontApps/apps/admin/src/views/weather/components/WeatherHero/LottieScene.tsx` 已写好动态加载逻辑，14 个 lottie JSON 路径已绑定：

```
frontApps/apps/admin/src/assets/lottie/
├── sun/sun.json
├── cloud/partly-cloudy.json
├── cloud/overcast.json
├── fog/foggy.json
├── rain/drizzle.json
├── rain/light.json
├── rain/moderate.json
├── rain/heavy.json
├── rain/freezing.json
├── snow/light.json
├── snow/moderate.json
├── snow/heavy.json
├── thunder/moderate.json
└── thunder/heavy.json
```

当前文件为**空动画占位**（Lottie v5.7.0 格式，零图层）。本清单指导下载真实资源替换占位。

> **命名严格**：`{scene}/{intensity}.json` 必须一一对应，文件名错了动态 import 会报 404。

---

## 1. 资源来源

### 1.1 首选：LottieFiles 官方市场

- URL: [lottiefiles.com/search](https://lottiefiles.com/search)
- 筛选条件：
  - **License** → 选「Free Animations」
  - **Type** → 选「Lottie Animation」（不要选「DotLottie」）
  - **Format** → 默认 JSON 即可

### 1.2 备选

- [IconScout Lottie](https://iconscout.com/lottie-animations) —— 商用许可需付费
- [Lordicon](https://lordicon.com) —— 另一种格式，需转换
- [Lottie Lab](https://www.lottielab.com) —— 在线编辑器，可自制

---

## 2. 资源清单（14 个）

### 2.1 筛选标准

- **颜色**：白 / 浅蓝 / 浅灰为主，避免多色卡通（与板报风冲突）
- **风格**：线条 / 几何 / 极简插画，避开 3D / Q版角色
- **尺寸**：画布 `w * h` 在 200×200 ~ 512×512 最佳（会被容器缩放至 80%）
- **时长**：2-6 秒循环，单帧不要太密
- **license**：

| 标识 | 含义 | 是否能用 |
|---|---|---|
| `Free for commercial use` | 商用免费，无署名 | ✅ 直接用 |
| `Free for personal & commercial use` | 商用免费 | ✅ 直接用 |
| `Free with attribution` | 需署名 | ⚠️ 用前在页脚加「Animation by XXX on LottieFiles」 |
| `Free for personal use only` | 仅个人 | ❌ 不用 |
| `Premium` | 付费 | ❌ 不用 |

### 2.2 14 个资源清单

| # | 路径 | 描述 | lottiefiles 搜索关键词 | 推荐筛选 |
|---|---|---|---|---|
| 1 | `sun/sun.json` | 太阳/晴天 | `sun`, `sunshine`, `sunny day` | 简单圆形/光芒，单色 | ✅ **已对接**（本地用户提供） |
| 2 | `cloud/partly-cloudy.json` | 多云带阳光 | `partly cloudy`, `sun cloud` | 太阳+1 朵云 | ✅ **已对接**（本地用户提供） |
| 3 | `cloud/overcast.json` | 阴天/多云 | `cloudy`, `overcast`, `cloud` | 多云团堆叠 | ✅ **已对接**（Meteocons / Bas Milius） |
| 4 | `fog/foggy.json` | 雾/雾凇 | `fog`, `mist`, `haze` | 半透明白雾流动 | ✅ **已对接**（本地用户提供） |
| 5 | `rain/drizzle.json` | 毛毛雨 | `drizzle`, `light rain` | 稀疏小点下落 | ✅ **已对接**（Meteocons / Bas Milius） |
| 6 | `rain/light.json` | 小雨 | `light rain`, `rain drops` | 中等密度雨滴 | ✅ **已对接**（Meteocons / Bas Milius） |
| 7 | `rain/moderate.json` | 中雨 | `rain`, `rainy day`, `moderate rain` | 较密雨丝 | ✅ **已对接**（本地用户提供） |
| 8 | `rain/heavy.json` | 大雨/暴雨 | `heavy rain`, `downpour`, `storm rain` | 密雨丝/水花 | ❌ 待下载 |
| 9 | `rain/freezing.json` | 冻雨 | `freezing rain`, `sleet` | 雨+冰晶混合 | ❌ 待下载 |
| 10 | `snow/light.json` | 小雪/雪粒 | `light snow`, `snow flakes`, `snow grains` | 稀疏雪点 | ❌ 待下载 |
| 11 | `snow/moderate.json` | 中雪 | `snow`, `snow fall` | 中等密度雪花 | ❌ 待下载 |
| 12 | `snow/heavy.json` | 大雪/暴雪 | `heavy snow`, `blizzard`, `snow storm` | 密雪花飘落 | ❌ 待下载 |
| 13 | `thunder/moderate.json` | 雷暴 | `thunder`, `lightning`, `thunderstorm` | 云+闪电 | ❌ 待下载 |
| 14 | `thunder/heavy.json` | 强雷暴/冰雹 | `thunder storm`, `storm`, `hail` | 雷暴+大风+雨 | ❌ 待下载 |

---

## 3. 下载与替换步骤

### 3.1 单个资源下载

1. 浏览器打开 [lottiefiles.com/search?q=XXX](https://lottiefiles.com/search)
2. 筛选「Free Animations」
3. 点开符合的动画，**确认 License 字段**（重要！）
4. 点「Download」→ 选 `Lottie JSON`（不要选 `GIF` / `MP4`）
5. 得到文件如 `lottie_xxxxx.json`

### 3.2 重命名与放置

下载下来的文件通常命名为 `lottie_xxx.json` 或带 hash 的长名。**必须重命名为清单中的规范名**：

| 下载文件名（示例） | 改为 |
|---|---|
| `lottie_sunshine_abc123.json` | `sun.json` |
| `rain_drop_free.json` | `rain/light.json` |
| `thunder_storm_lottie.json` | `thunder/heavy.json` |

放置位置（一对一覆盖占位）：

```
frontApps/apps/admin/src/assets/lottie/sun/sun.json
frontApps/apps/admin/src/assets/lottie/cloud/partly-cloudy.json
frontApps/apps/admin/src/assets/lottie/cloud/overcast.json
frontApps/apps/admin/src/assets/lottie/fog/foggy.json
frontApps/apps/admin/src/assets/lottie/rain/drizzle.json
frontApps/apps/admin/src/assets/lottie/rain/light.json
frontApps/apps/admin/src/assets/lottie/rain/moderate.json
frontApps/apps/admin/src/assets/lottie/rain/heavy.json
frontApps/apps/admin/src/assets/lottie/rain/freezing.json
frontApps/apps/admin/src/assets/lottie/snow/light.json
frontApps/apps/admin/src/assets/lottie/snow/moderate.json
frontApps/apps/admin/src/assets/lottie/snow/heavy.json
frontApps/apps/admin/src/assets/lottie/thunder/moderate.json
frontApps/apps/admin/src/assets/lottie/thunder/heavy.json
```

### 3.3 覆盖占位

直接覆盖即可，**不需要改任何代码**（路径已绑定）。

---

## 4. 验证清单

下载完成后逐项验证：

- [ ] 文件名与路径严格匹配清单（区分大小写）
- [ ] 每个文件是合法 JSON（用编辑器或 `node -e "JSON.parse(require('fs').readFileSync('path'))"` 验证）
- [ ] 浏览器访问 `/weather`，hero 右贴块 Lottie 区域显示动画
- [ ] 切换城市后 5 秒内，所有 7 类场景（晴/多云/阴/雾/雨/雪/雷）都能渲染对应动画
- [ ] 控制台无 404 / JSON 解析错误
- [ ] 主色块（深蓝渐变背景）上动画可见且对比度 OK

如果某个文件没下载到位，**LottieScene 组件会自动降级**：
- 加载失败 → 静态文字「无动画」显示
- 已在 console.warn 打印失败原因

---

## 5. License 清单（使用后填写）

下载完成后建议在 PR 描述或仓库 `.docs/2026-08-02/天气Lottie动画资源下载清单.md` 末尾追加实际使用资源 URL + License 记录，便于法务/版权审计。

模板：

```markdown
| # | 资源 | 实际 URL | License | 作者署名要求 |
|---|------|---------|---------|------------|
| 1 | sun.json | https://lottiefiles.com/xxx | Free for commercial use | 无 |
| 2 | partly-cloudy.json | ... | ... | ... |
```

---

## 5.1 实际使用资源清单

| # | 资源 | 来源 | License | 作者署名要求 | 备注 |
|---|---|---|---|---|---|
| 1 | `sun/sun.json` | 本地（用户提供，原在 `Z:\frontAndBehind\.log\Summer Vibes.json`） | **待确认**（meta `a/k/d` 字段为空, 原始生成工具 `LottieFiles AE 3.5.6`） | 未知 | v4.8.0, 500×500, 60fps×120 帧, 主色橙黄 `#fba00a` + 浅橙光线; 动画名为 `sun sea` 但内容主要是太阳+光线, 需用户确认版权后再商用 |
| 2 | `cloud/partly-cloudy.json` | 本地（用户提供，原在 `Z:\frontAndBehind\.log\Partly cloudy.json`） | **待确认**（meta `a/k/d` 字段为空, 原始生成工具 `LottieFiles AE 0.1.20`, 与 sun 资源同批次疑似自制） | 未知 | v5.5.7, 400×226 (16:9), 24fps×120 帧 (5s 循环), 主色橙黄 `#f9b341` (Rayos Outlines 8 道光线 + sol 太阳主体) |
| 3 | `cloud/overcast.json` | 本地（用户提供，原在 `C:\Users\admin\Downloads\overcast day-rain.json`） | **Meteocons (Bas Milius)** —— CC BY 4.0 通用, 商用免费需署名 | ✅ 需署名: "Weather icons by Bas Milius" 链接到 [meteocons.com](https://meteocons.com) | v4.8.0, 512×512, 60fps×360 帧 (6s 循环), 主色蓝 `#0a5ad4` (雨滴) + 深灰云 |
| 4 | `fog/foggy.json` | 本地（用户提供，原在 `C:\Users\admin\Downloads\Weather-mist.json`） | **待确认**（meta 字段全空, 无作者信息） | 未知 | v5.1.1, 256×256, 60fps×180 帧 (3s 循环), 主色浅灰 `#d8d8d8` 雾条 + 灰白 `#e8e8e8` 云, 5 个 top layers |
| 5 | `rain/drizzle.json` | 本地（用户提供，原在 `C:\Users\admin\Downloads\overcast drizzle.json`） | **Meteocons (Bas Milius)** —— CC BY 4.0, 商用免费需署名 | ✅ 需署名: "Weather icons by Bas Milius" 链接到 [meteocons.com](https://meteocons.com) | v4.8.0, 512×512, 60fps×360 帧 (6s 循环), 主色蓝 `#0a5ad4` 雨滴 + 深灰云; 用户修正映射为 drizzle (WMO 51/53/55), 之前误标为 light rain |
| 6 | `rain/light.json` | 本地（用户提供，原在 `C:\Users\admin\Downloads\partly cloudy-day-rain.json`） | **Meteocons (Bas Milius)** —— CC BY 4.0, 商用免费需署名 | ✅ 需署名: "Weather icons by Bas Milius" 链接到 [meteocons.com](https://meteocons.com) | v4.8.0, 512×512, 60fps×360 帧 (6s 循环), 主色蓝 `#0a5ad4` 雨滴; 文件名"partly cloudy day rain", 用户映射为 light rain (WMO 61/80) |
| 7 | `rain/moderate.json` | 本地（用户提供，原在 `C:\Users\admin\Downloads\rain.json`） | **待确认**（meta `a/d` 字段空, 原始生成工具 `LottieFiles AE`, 名称 `27 - Rain` 疑似来自某通用 Lottie 套装） | 未知 | v4.8.0, 500×500, 25fps×50 帧 (2s 循环), 主色青 `#33cccc` 雨丝 + 黑色 stroke 描边, 9 个 top layers |
| 8 | `rain/heavy.json` | 待下载 | — | — | — |
| 9 | `rain/freezing.json` | 待下载 | — | — | — |
| 10 | `snow/light.json` | 待下载 | — | — | — |
| 11 | `snow/moderate.json` | 待下载 | — | — | — |
| 12 | `snow/heavy.json` | 待下载 | — | — | — |
| 13 | `thunder/moderate.json` | 待下载 | — | — | — |
| 14 | `thunder/heavy.json` | 待下载 | — | — | — |

> **Sun 资源版权待办**: 建议你确认 `Summer Vibes.json` 的原始来源（是你自己用 LottieFiles AE 插件制作的？下载自公开市场？），填入 License 与署名要求后再上线。

---

## 6. 常见问题

### Q1. 下载的 JSON 含 gradient 渐变怎么办？

Lottie 内的 `gf` (gradient fill) 节点 lottie-web 渲染时会保留原色。如果渐变色与项目主色块（深蓝）不协调，可手动编辑 JSON：
- 全局替换 `c.k` 数组中的色值（如 `0.5,0.5,0.5` 改为 `1,1,1` 变白）
- 或保持原色（白/浅色在深蓝背景上天然高对比，多数 OK）

### Q2. 动画太快/太慢？

lottie-web 加载后可调速：
- `anim.setSpeed(0.7)` —— 慢
- `anim.setSpeed(1.5)` —— 快

如需按程度调速（小雨 0.7x / 中雨 1x / 大雨 1.3x），后续在 `LottieScene.tsx` 的 `loadAndPlay` 内加 `current.setSpeed()` 调用。**当前未实现**，后续可加。

### Q3. DotLottie 格式能否用？

当前 `LottieScene` 只支持 JSON 格式（`animationData` 字段）。DotLottie 是压缩包格式，需额外用 `@lottiefiles/dotlottie-web` 库。**目前未集成**，如需支持需新增依赖。

### Q4. 体积太大影响首屏？

每个 JSON 5-50KB，单场景按需加载（Vite 已自动 code-split）。如某动画 > 80KB：
- 用 [LottieFiles Editor](https://lottiefiles.com/editor) 简化关键帧
- 移除不必要图层（背景、装饰）
- 降到 30 帧以下（默认可能 60 帧）

### Q5. 能否找免费替代源？

如果 lottiefiles 找不到合适的，可搜索：
- GitHub `awesome-lottie` 仓库（社区汇总）
- Figma community → 搜「weather lottie」→ 多数可导出
- `lottiefiles.github.io/lottie-spec/1.0/spec.html` 规范文档

---

## 7. 不在本次范围

- 动画播放速度按程度自动调整（小雨 0.7x / 大雨 1.3x）
- 详请页 hero 也接入 Lottie
- 主题切换时动画主色调整（如深色主题用浅黄背景）
- LottieScene 组件抽到 `@pkg/ui` 复用

这些是后续迭代项。
