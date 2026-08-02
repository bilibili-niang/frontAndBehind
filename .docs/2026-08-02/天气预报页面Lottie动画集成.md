# 天气预报页面 Lottie 动画集成

> 日期：2026-08-02
> 作者：
> 状态：草稿

## 1. 背景

- **现状**：`views/weather/components/WeatherHero/index.scss` 的右温度贴块（`.weather-hero__visual`）目前仅展示「88px WeatherIcon + 32° 数字 + 描述文字」三件套静态内容，**整块除了一个图标外没有动画或插画**，视觉上单调。
- 现有的「雨/雪/雷/晴」场景动画（`.weather-hero__rain-drop` / `__snow-dot` / `__lightning` / `__sun-orb` / `__cloud`）全部位于**整个 hero 容器**的 `__scene` 层（即左主区与右贴块之上），并非聚焦在右贴块。视觉散乱，且：
  - 雨丝是 18 个 2px 半透明白条掉落（线性动画，无插画感）
  - 雪点是 6px 圆点掉落
  - 雷电是 80px 半透明白竖条闪烁
  - 太阳是 radial-gradient + box-shadow
  - 云是 24px 圆角矩形浮动
- **板报风改造后**，右贴块成为视觉焦点，需要一个**有插画感、能讲天气故事的矢量动画**，而非散落的 CSS 粒子。
- **用户选择**：Lottie（Airbnb 开源 JSON 动画方案），资源丰富，矢量可控，体积小。

## 2. 目标

1. 在 `.weather-hero__visual` 内部引入 Lottie 动画作为「天气场景插画」，覆盖右贴块的空白区域，与板报风版式协调。
2. 根据 `weatherCode`（WMO 国际标准编码）+ 程度等级（毛毛雨/小雨/中雨/大雨/雷阵雨）精准匹配动画。
3. 动画配色与项目主色对齐（板报风 `--ice-color-primary` 系列，承接 hero 背景渐变 `#3b82f6 → #1d4ed8`）。
4. 不引入额外运行时依赖构建期外负担（lottie-web ~50KB gzipped，可接受）。
5. 现有 CSS 粒子（rain-drop / snow-dot / sun-orb / cloud / lightning）**保留**作为底层氛围，与 Lottie 插画叠加（视觉层次：底层氛围 + 上层插画）。

## 3. 范围

### 包含

- 引入 `lottie-web` 依赖（pnpm add，`@frontApps/admin/package.json`）
- 新增 `views/weather/components/WeatherHero/LottieScene.tsx` 子组件
- 新增 `assets/lottie/` 目录，存放按场景切分的 JSON 文件
- 改造 `views/weather/components/WeatherHero/index.tsx`，接入 LottieScene 并调整右贴块 DOM 结构
- 改造 `views/weather/components/WeatherHero/index.scss`，为 Lottie 容器预留布局
- `utils/weatherApi.ts` 新增 `weatherSceneMap` 与 `getWeatherScene(code)` 纯函数（**只新增，不改现有类型/接口**）

### 不包含

- 不改 `DailyWeather` / `WeatherResponse` 等现有 TS 类型
- 不动左侧主区标题/温度/单位/样式
- 不动 CitySwitcher / WeatherDayCard / HourlyPreview / detail 页（本次仅 hero 右贴块）
- 不动 LandingHeader
- 不替换现有 CSS 粒子（保留为底层氛围）

### 后续

- 把 Lottie 动画组件抽到 `@pkg/ui` 复用（其它页面用得上的话）
- 详情页 hero 也接入同一套 Lottie（不在本次范围）

## 4. 用户故事

```
作为 终端用户
我想要 天气预报 hero 右贴块展示一个与当前天气匹配的矢量动画
以便 直观感受天气状态（毛毛雨 vs 大雨 vs 雷暴）

作为 前端开发者
我想要 一个 LottieScene 组件 + 一组按场景分类的 JSON 文件
以便 后续接入其它天气页面（详情页 / 小程序 H5）复用同一套动画资源
```

## 5. UI/UX

### 5.1 场景矩阵（天气代码 → 动画 + 程度）

| WMO code | 描述 | 场景 | 程度 | 推荐 Lottie 资源 |
|---|---|---|---|---|
| 0 | 晴 | sun | — | lottiefiles `sun-shine` / `sunny-day` |
| 1, 2 | 大部晴朗 / 多云 | partly-cloudy | — | `partly-cloudy` / `sun-cloud` |
| 3 | 阴天 | overcast | — | `cloudy-day` / `overcast` |
| 45, 48 | 有雾 / 沉积雾凇 | foggy | — | `fog` / `mist` |
| 51, 53, 55 | 毛毛雨（轻/中/大） | rain | **drizzle** | `light-rain` / `drizzle` |
| 56, 57 | 冻毛毛雨 | rain | **freezing** | `freezing-rain` / `sleet` |
| 61, 80 | 小雨 / 小阵雨 | rain | **light** | `light-rain` |
| 63, 81 | 中雨 / 中阵雨 | rain | **moderate** | `rainy-day` / `moderate-rain` |
| 65, 82 | 大雨 / 大阵雨 | rain | **heavy** | `heavy-rain` / `storm-rain` |
| 66, 67 | 冻雨 / 重冻雨 | rain | **freezing** | `freezing-rain` |
| 71, 85 | 小雪 / 小阵雪 | snow | **light** | `light-snow` / `snow-flakes` |
| 73 | 中雪 | snow | **moderate** | `snow-day` |
| 75, 86 | 大雪 / 大阵雪 | snow | **heavy** | `heavy-snow` / `blizzard` |
| 77 | 雪粒 | snow | **light** | `light-snow` |
| 95 | 雷暴 | thunderstorm | **moderate** | `thunder` / `storm` |
| 96, 99 | 雷暴伴冰雹 | thunderstorm | **heavy** | `thunder-storm` / `hail` |

> **程度判定**：直接由 `weatherCode` 数值范围决定（WMO 已分级），无需运行时计算。
> **注**：51/53/55 三个 code 对应「轻/中/大毛毛雨」三级子强度，但 lottie 资源只用一个 `drizzle` 资源（毛毛雨视觉差异极小，单资源已够用）；如需细分可扩展为 3 个文件。
> **降雨强度额外维度**：可选地按 `precipitation_probability` (0-100%) 微调动画速度——小雨时 0.7x，中雨 1x，大雨 1.3x（可选增强，非必须）。

### 5.2 集成方案

#### 5.2.1 新增子组件 `LottieScene.tsx`

```tsx
// 仅 props 接口示意，不写代码
interface LottieSceneProps {
  scene: WeatherSceneType    // sun/partly-cloudy/overcast/foggy/rain/snow/thunderstorm
  intensity?: 'light' | 'moderate' | 'heavy' | 'drizzle' | 'freezing'  // 程度
  color?: string             // 主色（覆盖默认 `--ice-color-primary`）
  loop?: boolean             // 默认 true
  autoplay?: boolean         // 默认 true
}
```

#### 5.2.2 资源管理

- JSON 文件按场景分目录：`assets/lottie/sun/sun-shine.json`、`assets/lottie/rain/rain-light.json`、`assets/lottie/rain/rain-moderate.json` …
- 资源体积预估（每个 8-20KB gzip）：
  - sun / partly-cloudy / overcast / foggy：各 1 个 = 4 文件
  - rain：drizzle / light / moderate / heavy / freezing = 5 文件
  - snow：light / moderate / heavy = 3 文件
  - thunderstorm：moderate / heavy = 2 文件
  - **总计 14 个 JSON, ~150-280KB 总体积**（首屏只加载当前场景的 1 个 ~15KB）
- **懒加载策略**：用 `import()` 动态导入，只在当前 `scene` 变化时加载对应 JSON，**避免首屏加载全部 14 个**
- 备选（若资源紧张）：保留 6 个核心场景（sun / partly-cloudy / rain-light / rain-heavy / snow / thunderstorm），其余降级到最接近的动画（如 drizzle → rain-light）

#### 5.2.3 主色适配

**采用方案 A：JSON 内嵌主色**（已否决方案 B 动态改色）。

理由：
- lottiefiles 资源大多为白色 / 浅蓝色，与 hero 主色块背景（`--ice-color-primary-500 → primary-700` 深蓝渐变）天然高对比
- 动态改色（监听 `DOMLoaded` 改 `fill`）复杂且脆：lottie-web 注入的 SVG 节点可能使用 gradient / stroke / mask 而非纯 fill，部分资源还使用 layer effects，DOM 遍历无法覆盖
- 主色块本身已经是深色，无需 lottie 资源再适配

筛选资源时优先：
- 白色 / 浅色线条风格
- 单色或双色插画
- 避免多色卡通 Q 版角色（与板报风不协调）

#### 5.2.4 渲染容器布局

**TSX DOM 调整**：当前 `.weather-hero__visual` 内部只有 1 个 `__visual-card` 子元素。改造后拆分为 2 个并列子元素：
- `.weather-hero__visual-lottie` —— Lottie 动画容器（占满主体）
- `.weather-hero__visual-text` —— 温度 + 描述（底部对齐）
- **删除**原 `.weather-hero__visual-card` 包装层

**SCSS**：

```scss
.weather-hero__visual {
  position: relative;
  display: flex;
  flex-direction: column;       // 改为 column，原 horizontal flex 改为上下分布
  justify-content: space-between;
  align-items: center;
  padding: clamp(24px, 3vw, 40px);
  background: linear-gradient(160deg, var(--ice-color-primary-500) 0%, var(--ice-color-primary-700) 100%);
  overflow: hidden;
}

.weather-hero__visual-lottie {
  flex: 1;
  width: 100%;
  min-height: 200px;
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  z-index: 1;

  // lottie-web 注入的 svg 容器
  & > svg {
    width: 80% !important;
    height: auto !important;
    max-height: 100%;
  }
}

.weather-hero__visual-text {
  position: relative;
  z-index: 1;
  text-align: center;
  // 现有的温度 + 描述
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: $spacing-lg;
}
```

#### 5.2.5 场景切换与性能

- `weatherScene` 切换时：
  1. `lottie.destroy()` 旧实例
  2. `import()` 动态加载新 JSON
  3. `lottie.loadAnimation()` 启动新实例
- 防抖：用户连续切换城市时，**200ms** 内的多次切换只触发一次销毁/加载
- 缓存：用 `Map<WeatherSceneType, AnimationItem>`（`AnimationItem` 来自 `lottie-web` 类型导出）缓存已加载动画实例，避免反复销毁/重建
- 体积更新：单个 lottie JSON 实际范围 **5-50KB**（部分复杂动画如雷暴带粒子 >30KB），总 14 个 JSON 总体积预估 **200-500KB**；首屏按需加载单场景 5-50KB
- 切换延迟：已缓存场景 < 100ms；首次加载（50KB JSON 解析）约 200-500ms

### 5.3 边界 / 异常

| 场景 | 期望行为 |
|---|---|
| Lottie JSON 404 / 加载失败 | 降级到现有 CSS 粒子（rain-drop / snow-dot / sun-orb / cloud / lightning） |
| lottie-web 包加载失败（npm 缺失 / CDN 失效） | 降级同上；同时记 warning 日志 |
| 动画加载中（首次切换场景） | 显示 skeleton 占位（透明圆形 + pulse 动画） |
| API 返回未知 weatherCode | `getWeatherScene()` 默认返回 `{ scene: 'overcast', intensity: 'light' }` |
| 深色主题切换 | lottie 资源以白色为主，已适配深色 hero 主色块，**无需额外处理** |
| 用户快速连续切换城市 | 200ms 防抖只触发一次销毁/加载 |

## 6. 技术约束

| 约束 | 来源 |
|---|---|
| 颜色必须 `var(--xxx)` | style-writing §1 |
| 透明度必须 `color-mix()` | style-writing §4.1 |
| 无行内样式 | style-writing §8 |
| 类名完整书写（不用 `&__xxx`） | style-writing §10 |
| SCSS 嵌套遵循 DOM | style-writing §11 |
| TSX 业务代码统一 `@pkg/ui`（不要直接 import 'ant-design-vue'） | AGENTS.md §6.1 |
| 新增 pnpm 依赖：`cd frontApps && pnpm --filter @pkg/admin add lottie-web` | CLAUDE.md §2 |

## 7. API 契约

无新增后端接口。Lottie JSON 为静态资源，前端按需加载。

## 8. 数据模型

**无后端数据变更，无 TS 类型扩展**。在 `utils/weatherApi.ts` 中新增纯函数：

```ts
export type WeatherSceneType =
  | 'sun' | 'partly-cloudy' | 'overcast' | 'foggy'
  | 'rain' | 'snow' | 'thunderstorm'

export type WeatherIntensity =
  | 'light' | 'moderate' | 'heavy' | 'drizzle' | 'freezing'

export interface WeatherScene {
  scene: WeatherSceneType
  intensity: WeatherIntensity
}

// WMO code → scene + intensity 映射（覆盖 0-99）
const weatherSceneMap: Record<number, WeatherScene> = {
  0:  { scene: 'sun', intensity: 'light' },
  1:  { scene: 'partly-cloudy', intensity: 'light' },
  2:  { scene: 'partly-cloudy', intensity: 'light' },
  3:  { scene: 'overcast', intensity: 'light' },
  45: { scene: 'foggy', intensity: 'light' },
  48: { scene: 'foggy', intensity: 'light' },
  51: { scene: 'rain', intensity: 'drizzle' },
  53: { scene: 'rain', intensity: 'drizzle' },
  55: { scene: 'rain', intensity: 'drizzle' },
  56: { scene: 'rain', intensity: 'freezing' },
  57: { scene: 'rain', intensity: 'freezing' },
  61: { scene: 'rain', intensity: 'light' },
  63: { scene: 'rain', intensity: 'moderate' },
  65: { scene: 'rain', intensity: 'heavy' },
  66: { scene: 'rain', intensity: 'freezing' },
  67: { scene: 'rain', intensity: 'freezing' },
  71: { scene: 'snow', intensity: 'light' },
  73: { scene: 'snow', intensity: 'moderate' },
  75: { scene: 'snow', intensity: 'heavy' },
  77: { scene: 'snow', intensity: 'light' },
  80: { scene: 'rain', intensity: 'light' },
  81: { scene: 'rain', intensity: 'moderate' },
  82: { scene: 'rain', intensity: 'heavy' },
  85: { scene: 'snow', intensity: 'light' },
  86: { scene: 'snow', intensity: 'heavy' },
  95: { scene: 'thunderstorm', intensity: 'moderate' },
  96: { scene: 'thunderstorm', intensity: 'heavy' },
  99: { scene: 'thunderstorm', intensity: 'heavy' }
}

export function getWeatherScene(code: number): WeatherScene {
  return weatherSceneMap[code] || { scene: 'overcast', intensity: 'light' }
}
```

`DailyWeather` / `WeatherResponse` 等现有类型**保持不变**，组件通过 `getWeatherScene(today.weatherCode)` 派生。

## 9. 风险

| 风险 | 应对方案 |
|---|---|
| Lottie 资源版权 / 商用授权 | 选用 lottiefiles 明确标注「Free for commercial use」的 JSON，使用前逐个审核 license |
| Lottie 资源视觉效果与板报风不协调（lottie 多数是圆润插画风） | 选用线条 / 几何风格优先；避免卡通 Q 版角色 |
| 首屏引入 lottie-web 增加 ~50KB JS 体积 | 可接受（项目已有 GSAP）；若需极致优化，用动态 `import('lottie-web')` |
| 多个 lottie JSON 同时加载阻塞 | 动态 `import()` + 缓存，单场景只加载 1 个 |
| Lottie 动画在主色块上对比度不足 | 选用白色 / 浅色为主的 JSON；深色主色块背景上天然高对比 |
| 老旧浏览器 lottie-web 兼容性 | `caniuse` 显示 lottie-web 支持到 IE11 / Chrome 33+；项目最低目标 Chrome 90+，无问题 |

## 10. 验收标准

- [ ] hero 右贴块在 5 种典型天气（晴 / 多云 / 毛毛雨 / 中雨 / 雷暴）下显示对应 Lottie 动画
- [ ] 切换城市后，已缓存场景在 100ms 内切换，首次加载场景在 500ms 内完成
- [ ] Lottie 资源按需加载（首屏只加载 1 个 JSON 5-50KB）
- [ ] Lottie 加载失败时降级到 CSS 粒子，无白屏 / 无破图
- [ ] 不引入 `ant-design-vue` 直接 import
- [ ] 颜色全部走 CSS 变量（Lottie 内置白色 OK，无需改色）
- [ ] 浅色 / 深色主题切换不影响动画可见性
- [ ] 移动端（< 640px）Lottie 容器自适应不破布局
- [ ] 静态扫描通过：`rg -n 'rgba\(\s*var\(--'` 无新增命中；`rg -n 'ant-design-vue'` 无新增命中
- [ ] `getWeatherScene` 单元测试覆盖全部 28 个 WMO code（0-99 中已映射的 27 个 + 1 个 fallback）

## 11. 改动文件清单

```
新增:
frontApps/apps/admin/src/views/weather/components/WeatherHero/LottieScene.tsx
frontApps/apps/admin/src/assets/lottie/sun/sun-shine.json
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

改动:
frontApps/apps/admin/package.json                                     # + lottie-web
frontApps/apps/admin/src/utils/weatherApi.ts                         # + weatherSceneMap
frontApps/apps/admin/src/views/weather/components/WeatherHero/index.tsx  # 接入 LottieScene
frontApps/apps/admin/src/views/weather/components/WeatherHero/index.scss  # 容器布局
```

## 12. 实施步骤

1. 在 [lottiefiles.com](https://lottiefiles.com) 筛选每个场景的免费 JSON（注意 license）
2. 下载到 `frontApps/apps/admin/src/assets/lottie/<scene>/<intensity>.json`
3. `cd frontApps && pnpm --filter @pkg/admin add lottie-web`（写 `package.json` + 装包）
4. `utils/weatherApi.ts` 增加 `WeatherSceneType` / `WeatherIntensity` 类型 + `weatherSceneMap` + `getWeatherScene()` 函数
5. 新增 `LottieScene.tsx` 组件（含 `import()` 动态加载 + Map 缓存 + 200ms 防抖 + 失败降级）
6. 改造 `WeatherHero/index.tsx`：引入 LottieScene，**拆分原 __visual-card 为 __visual-lottie + __visual-text**
7. 改造 `WeatherHero/index.scss`：右贴块改为 column 布局，新增 `__visual-lottie` / `__visual-text` 样式
8. 测试切换城市时动画刷新（每个城市场景对应动画）
9. 浏览器对比截图（每个核心场景截一张：晴 / 多云 / 雨 / 雪 / 雷暴）