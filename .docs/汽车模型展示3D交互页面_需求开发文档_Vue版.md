# 🚗 汽车模型展示3D交互页面 — 需求开发文档

> **技术栈**：Vue 3 + TypeScript + Three.js + Vite  
> **版本**：v1.0  
> **日期**：2026-07-14

---

## 目录

1. [项目概述](#一项目概述)
2. [技术栈](#二技术栈)
3. [项目结构](#三项目结构)
4. [页面架构](#四页面架构)
5. [核心交互功能](#五核心交互功能)
6. [扩展交互功能](#六扩展交互功能)
7. [UI/UX 设计规范](#七uiux-设计规范)
8. [性能优化](#八性能优化)
9. [响应式适配](#九响应式适配)
10. [数据接口定义](#十数据接口定义)
11. [组件清单](#十一组件清单)
12. [状态管理设计](#十二状态管理设计)
13. [动画时序规范](#十三动画时序规范)
14. [交付清单](#十四交付清单)

---

## 一、项目概述

开发一个基于 **Vue 3 + Three.js** 的3D汽车模型展示Web应用，提供沉浸式、高保真的汽车浏览体验。支持多车型展示、实时交互操作、环境模拟和动态效果。

### 核心目标
- 首页：车型陈列与3D预览
- 详情页：深度交互（开门、开灯、引擎、气流模拟等）
- 配色定制：实时PBR材质切换
- 多环境场景：展厅/街道/赛道/雨雪天气

---

## 二、技术栈

| 层级 | 技术选型 | 说明 |
|------|---------|------|
| 框架 | Vue 3.4+ | Composition API + `<script setup>` |
| 语言 | TypeScript 5.0+ | 严格模式 |
| 3D渲染 | Three.js r165+ | 核心3D引擎 |
| GLTF加载 | Three.js GLTFLoader | 模型加载 |
| 物理引擎 | Cannon-es | 可选，用于悬挂/碰撞模拟 |
| 动画 | GSAP 3.12+ | 页面过渡、UI动画 |
| 状态管理 | Pinia 2.1+ | 全局状态 |
| UI组件 | Element Plus / Naive UI | 基础组件库 |
| 样式 | Tailwind CSS 3.4+ | 原子化CSS |
| 构建工具 | Vite 5.0+ | 开发服务器与打包 |
| 图标 | @element-plus/icons-vue | 图标库 |

### 依赖安装清单
```bash
# 核心依赖
npm install vue@^3.4.0 vue-router@^4.0.0 pinia@^2.1.0

# 3D相关
npm install three@^0.165.0 @types/three
npm install cannon-es@^0.20.0

# 动画与样式
npm install gsap@^3.12.0 tailwindcss@^3.4.0

# UI组件
npm install element-plus@^2.7.0 @element-plus/icons-vue

# 工具
npm install vite@^5.0.0 @vitejs/plugin-vue typescript
```

---

## 三、项目结构

```
car-showcase/
├── public/
│   ├── models/                    # GLB/GLTF 模型文件
│   │   ├── car-sedan.glb
│   │   ├── car-suv.glb
│   │   └── car-sport.glb
│   ├── textures/                  # 贴图资源
│   │   ├── env/
│   │   │   ├── showroom.hdr
│   │   │   ├── city-dusk.hdr
│   │   │   └── night-rain.hdr
│   │   └── materials/
│   │       ├── paint-metallic/
│   │       ├── paint-matte/
│   │       └── carbon-fiber/
│   └── sounds/                    # 音效文件
│       ├── engine-start.mp3
│       ├── door-open.mp3
│       └── door-close.mp3
│
├── src/
│   ├── main.ts                    # 入口文件
│   ├── App.vue                    # 根组件
│   ├── router/
│   │   └── index.ts               # 路由配置
│   │
│   ├── stores/                    # Pinia 状态管理
│   │   ├── carStore.ts            # 车型数据状态
│   │   ├── sceneStore.ts          # 3D场景状态
│   │   ├── interactionStore.ts    # 交互状态
│   │   └── uiStore.ts             # UI状态
│   │
│   ├── composables/               # 组合式函数
│   │   ├── useThreeScene.ts       # Three.js 场景初始化
│   │   ├── useCarModel.ts         # 模型加载与管理
│   │   ├── useDoorAnimation.ts    # 车门动画
│   │   ├── useLightControl.ts     # 灯光控制
│   │   ├── useAirflowSimulation.ts # 气流模拟
│   │   ├── useCameraControl.ts    # 相机控制
│   │   └── useEnvironment.ts      # 环境切换
│   │
│   ├── components/                # 公共组件
│   │   ├── three/
│   │   │   ├── ThreeCanvas.vue    # 3D画布容器
│   │   │   ├── CarModel.vue       # 汽车模型组件
│   │   │   ├── EnvironmentMap.vue # 环境贴图
│   │   │   ├── ParticleSystem.vue # 粒子系统
│   │   │   └── HotspotMarker.vue  # 热点标注
│   │   ├── ui/
│   │   │   ├── LoadingScreen.vue  # 加载页
│   │   │   ├── NavBar.vue         # 导航栏
│   │   │   ├── ColorPicker.vue    # 配色选择器
│   │   │   ├── ControlPanel.vue   # 控制面板
│   │   │   ├── SpecCard.vue       # 参数卡片
│   │   │   └── CarCard.vue        # 车型卡片
│   │   └── transitions/
│   │       └── PageTransition.vue # 页面过渡
│   │
│   ├── views/                     # 页面视图
│   │   ├── HomeView.vue           # 首页
│   │   └── DetailView.vue         # 详情页
│   │
│   ├── types/                     # TypeScript类型定义
│   │   ├── car.ts
│   │   ├── three.ts
│   │   └── interaction.ts
│   │
│   ├── utils/                     # 工具函数
│   │   ├── threeHelpers.ts        # Three.js辅助函数
│   │   ├── animationHelpers.ts    # 动画辅助
│   │   └── constants.ts           # 常量定义
│   │
│   ├── assets/                    # 静态资源
│   │   └── styles/
│   │       ├── main.css           # 全局样式
│   │       └── variables.css      # CSS变量
│   │
│   └── api/                       # 数据接口（Mock）
│       └── carApi.ts
│
├── index.html
├── vite.config.ts
├── tsconfig.json
├── tailwind.config.js
└── package.json
```

---

## 四、页面架构

### 4.1 首页 (HomeView.vue)

```
┌─────────────────────────────────────────────────────────────┐
│  [导航栏]  Logo │ 车型系列 │ 配置器 │ 关于我们              │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│     ┌─────────────────────────────────────────────────┐    │
│     │                                                 │    │
│     │          3D 汽车展示主视觉区                     │    │
│     │          (自动旋转展示 + 鼠标拖拽)                │    │
│     │                                                 │    │
│     │          [车型名称] [一句话标语]                  │    │
│     │          [立即探索] [预约试驾]                    │    │
│     └─────────────────────────────────────────────────┘    │
│                                                             │
│  [环境切换按钮组] 展厅 │ 街道 │ 夜景 │ 赛道                  │
│                                                             │
│  [车型卡片列表] 横向滑动 / 网格布局                            │
│  ┌─────────┐ ┌─────────┐ ┌─────────┐ ┌─────────┐           │
│  │  轿车   │ │  SUV   │ │  跑车   │ │  概念   │ ...        │
│  │ ¥XX万起 │ │ ¥XX万起 │ │ ¥XX万起 │ │ 即将发布 │           │
│  └─────────┘ └─────────┘ └─────────┘ └─────────┘           │
│                                                             │
│  [底部] 品牌故事 │ 技术参数概览 │ 预约试驾                     │
└─────────────────────────────────────────────────────────────┘
```

**首页交互需求：**

| 功能 | 描述 | 实现方式 |
|------|------|---------|
| 自动旋转 | 默认车型缓慢旋转，5秒/圈 | `OrbitControls.autoRotate = true` |
| 鼠标拖拽 | 360°自由查看 | `OrbitControls` 拖拽事件 |
| 滚轮缩放 | 相机远近调节 | `OrbitControls` 滚轮事件 |
| 车型切换 | 点击卡片切换主视觉模型 | GSAP淡入淡出过渡(0.8s) |
| 环境切换 | 展厅/街道/夜景/赛道 | 切换HDRI环境贴图，1秒过渡 |
| 快速操作 | 旋转开关、自动演示、全屏 | 悬浮按钮组，固定在右下角 |

### 4.2 详情页 (DetailView.vue)

```
┌─────────────────────────────────────────────────────────────┐
│  [←返回] 车型名称 │ [配色选择器] │ [分享] [收藏] [全屏]      │
├─────────────────────────────────────────────────────────────┤
│                                                             │
│  ┌─────────────────────────────────────────────────────┐   │
│  │                                                     │   │
│  │          3D 模型主展示区 (占65%宽度)                   │   │
│  │                                                     │   │
│  │     ◉ [热点1]  发动机舱                              │   │
│  │     ◉ [热点2]  智能大灯                              │   │
│  │     ◉ [热点3]  空气动力学                             │   │
│  │                                                     │   │
│  │     [视角切换] 默认 │ 驾驶位 │ 引擎舱 │ 底盘 │ 爆炸图   │   │
│  │                                                     │   │
│  └─────────────────────────────────────────────────────┘   │
│                                                             │
│  [底部控制面板 — 标签页切换]                                    │
│  ┌────────┬────────┬────────┬────────┬────────┐          │
│  │  车门   │  车灯   │  引擎   │  气流   │  配色   │          │
│  │ 控制   │ 控制   │ 演示   │ 模拟   │ 定制   │          │
│  └────────┴────────┴────────┴────────┴────────┘          │
│                                                             │
│  [参数面板 — 可折叠]                                          │
│  ▼ 尺寸参数  长×宽×高 / 轴距 / 整备质量                         │
│  ▶ 性能参数  最大功率 / 最大扭矩 / 0-100加速 / 最高时速            │
│  ▶ 内饰配置  座椅材质 / 音响系统 / 智能座舱                       │
└─────────────────────────────────────────────────────────────┘
```

**详情页交互需求：**

| 功能 | 描述 |
|------|------|
| 热点标注 | 车身关键部位可点击热点，弹出信息卡片 |
| 视角切换 | 5种预设视角，GSAP平滑过渡(0.6s) |
| 底部标签页 | 车门/灯光/引擎/气流/配色五大交互模块 |
| 参数面板 | 可折叠展开，显示车型详细参数 |
| 返回首页 | 点击返回按钮，页面过渡动画 |

---

## 五、核心交互功能

### 5.1 车门控制系统

```
交互状态机：

    [关闭] --点击"开门"--> [开启中(动画1.2s)] --> [完全开启]
    [完全开启] --点击"关门"--> [关闭中(动画1s)] --> [关闭]

支持车门：前门×2、后门×2、后备箱、引擎盖
```

**详细需求：**

| 属性 | 说明 |
|------|------|
| 动画时长 | 开门1.2s，关门1.0s |
| 动画曲线 | `ease-out-cubic`，带轻微弹簧效果(阻尼0.8) |
| 音效反馈 | 开门/关门时播放对应音效，可选开关 |
| 手势支持 | 3D模型上直接点击车门区域触发 |
| 热区提示 | 鼠标悬停时显示高亮轮廓 + "点击开门"Tooltip |
| 同步状态 | 所有车门状态实时同步到Pinia Store |

**Vue组件设计：**
```vue
<!-- DoorControlPanel.vue -->
<template>
  <div class="door-control-panel">
    <div class="door-grid">
      <DoorButton
        v-for="door in doors"
        :key="door.id"
        :label="door.label"
        :state="door.state"
        :progress="door.animationProgress"
        @toggle="toggleDoor(door.id)"
      />
    </div>
    <el-button @click="openAllDoors">全部开启</el-button>
    <el-button @click="closeAllDoors">全部关闭</el-button>
  </div>
</template>
```

**Pinia Store 状态：**
```typescript
// stores/interactionStore.ts
interface DoorState {
  id: string;           // 'front-left', 'front-right', 'rear-left', 'rear-right', 'trunk', 'hood'
  label: string;        // '左前门'
  state: 'closed' | 'opening' | 'open' | 'closing';
  progress: number;     // 0-1 动画进度
  maxAngle: number;     // 最大开启角度(度)
  pivotAxis: [number, number, number]; // 旋转轴
  pivotPosition: [number, number, number]; // 旋转支点坐标
}

export const useInteractionStore = defineStore('interaction', () => {
  const doors = ref<DoorState[]>([...])

  const toggleDoor = (doorId: string) => { /* ... */ }
  const openAllDoors = () => { /* ... */ }
  const closeAllDoors = () => { /* ... */ }

  return { doors, toggleDoor, openAllDoors, closeAllDoors }
})
```

### 5.2 灯光控制系统

**控制项清单：**

| 控制项 | 选项 | 说明 |
|--------|------|------|
| 大灯 | 关闭 / 近光 / 远光 | 前方体积光效果 |
| 日间行车灯 | 自动 / 常亮 / 关闭 | 根据环境光自动调节 |
| 尾灯/刹车灯 | 开关 | 红色发光材质 |
| 转向灯 | 左 / 右 / 双闪 / 关闭 | 1.5秒周期闪烁 |
| 氛围灯 | 颜色选择器 | 内饰发光材质，支持HEX色值 |
| 迎宾灯 | 开关 | 地面投影logo图案 |
| 全局光照 | 滑块 0-100% | 场景整体亮度调节 |

**交互效果：**
- 开关切换：灯光0.3秒渐亮/渐暗过渡
- 转向灯：正弦波闪烁曲线，`opacity = 0.5 + 0.5 * sin(time * 4.2)`
- 大灯开启：前方出现锥形体积光(Volumetric Light)
- 夜间模式：自动开启大灯，日间模式自动关闭

### 5.3 引擎与动力系统演示

**交互项：**

| 功能 | 效果 |
|------|------|
| 引擎启动/熄火 | 启动序列动画 + 音效 |
| 转速表动画 | 指针随引擎状态实时摆动 |
| 排气系统 | 启动时排气管粒子烟雾效果 |
| 悬挂系统 | 引擎运行时车身细微高频震动 |

**启动序列时序：**
```
0.0s ── 钥匙转动声
0.3s ── 引擎轰鸣声开始
0.5s ── 转速表指针快速升至3000rpm
1.0s ── 指针回落至750rpm(怠速)
1.2s ── 车身开始持续细微震动(振幅0.2-0.5)
1.5s ── 排气管开始持续粒子烟雾
```

**震动实现：**
```typescript
// 引擎运行时的车身震动
const engineVibration = () => {
  if (engineState.value === 'running') {
    const time = clock.getElapsedTime()
    const amplitude = 0.003 // 震动幅度
    const frequency = 20    // 震动频率(Hz)
    carBody.position.y = baseY + Math.sin(time * frequency) * amplitude
    carBody.position.x = baseX + Math.cos(time * frequency * 1.3) * amplitude * 0.5
  }
}
```

### 5.4 气流模拟系统 (风洞效果)

**触发方式：** 点击"气流模拟"标签页

**视觉效果：**

| 元素 | 描述 |
|------|------|
| 流线粒子 | 车身周围半透明流线型粒子流 |
| 流速配色 | 低速(蓝#0066ff) → 中速(青#00ffff) → 高速(白#ffffff) |
| 湍流区域 | 车身底部/尾部显示红色湍流标记 |
| 风阻数值 | 实时显示Cd值(风阻系数) |

**交互控制：**

| 控件 | 范围 | 默认值 |
|------|------|--------|
| 风速滑块 | 0 - 200 km/h | 60 |
| 粒子密度 | 低 / 中 / 高 | 中 |
| 视角切换 | 正面/侧面/顶部/45°斜向 | 正面 |
| 湍流显示 | 开关 | 开 |
| 播放控制 | 暂停/播放 | 播放 |

**粒子系统实现要点：**
```typescript
// 气流粒子沿车身表面流动
// 1. 在车身前方生成粒子
// 2. 粒子沿X轴正方向移动
// 3. 碰撞检测：粒子距离车身表面 < 阈值时，沿表面法线偏转
// 4. 使用Three.js Points + ShaderMaterial实现
// 5. 粒子数量：Desktop 5000+，Mobile 2000
```

---

## 六、扩展交互功能

### 6.1 配色定制器

| 定制项 | 选项数量 | 说明 |
|--------|---------|------|
| 车身漆面 | 10+预设 + 自定义HEX | 实时PBR渲染 |
| 材质类型 | 金属漆/哑光/珠光/碳纤维 | 切换roughness/metalness参数 |
| 轮毂样式 | 3-5种 | 支持独立配色 |
| 内饰配色 | 座椅/仪表盘/门板 | 分别可调 |
| 卡钳颜色 | 红/黄/蓝/绿/银 | 刹车卡钳 |

**PBR材质参数映射：**
```typescript
const materialPresets = {
  metallic: { roughness: 0.2, metalness: 0.9, clearcoat: 1.0 },
  matte:    { roughness: 0.8, metalness: 0.1, clearcoat: 0.0 },
  pearl:    { roughness: 0.3, metalness: 0.7, clearcoat: 1.0, iridescence: 0.5 },
  carbon:   { roughness: 0.4, metalness: 0.3, map: carbonTexture }
}
```

### 6.2 视角系统

| 视角名称 | 描述 | 相机位置 |
|---------|------|---------|
| 默认环绕 | 可360°拖拽的环绕视角 | 距车身5m，高度1.5m |
| 驾驶位第一人称 | 显示方向盘+仪表盘+前挡风玻璃 | 驾驶座位置 |
| 引擎舱特写 | 引擎盖开启后的引擎细节 | 引擎盖正上方0.5m |
| 底盘透视 | 车身半透明显示底盘结构 | 底部仰视 |
| 爆炸图 | 各部件分离展示，带标注线 | 中心点环绕 |
| 行驶视角 | 道路场景，车轮转动动画 | 车尾跟随 |

**过渡动画：** GSAP平滑过渡，时长0.6秒，使用`power3.inOut`缓动

### 6.3 环境模拟系统

| 场景 | 天空盒 | 光照 | 特殊效果 |
|------|--------|------|---------|
| 展厅 | 室内HDRI | 柔和顶光+射灯 | 地面镜面反射 |
| 城市街道(白天) | 城市天空 | 日光+环境光 | 建筑阴影 |
| 城市街道(黄昏) | 黄昏天空 | 暖色侧光 | 长阴影+金色反射 |
| 夜景 | 夜空HDRI | 路灯+车灯 | 车灯体积光 |
| 赛道 | 动态天空 | 强烈直射光 | 运动模糊(可选) |
| 雨天 | 阴云天空 | 漫射光 | 雨滴粒子+车身湿润 |
| 雪地 | 雪景HDRI | 冷色光 | 地面积雪+轮胎痕迹 |
| 隧道 | 隧道贴图 | 动态灯光掠过 | 灯光条纹效果 |

**环境切换过渡：**
- 天空盒/HDRI交叉淡入淡出，1秒过渡
- 光照参数(强度/色温)平滑插值
- 地面材质相应变化

### 6.4 热点标注系统

```
车身热点分布示例：

        [车顶激光雷达] — 智能驾驶
              ◉
    [前大灯] ◉       ◉ [前大灯] — 矩阵LED

    [左前门] ◉       ◉ [右前门] — 无框车门
    [左后门] ◉       ◉ [右后门]

        ◉ [充电口] — 800V快充

    ◉ [轮毂] — 空气动力学设计

        ◉ [扩散器] — 空气动力学
```

**热点交互：**
- 呼吸动画：缩放1.0→1.2→1.0，透明度0.6→1.0→0.6，周期2秒
- 点击弹出：信息卡片(名称/功能/技术参数)
- 导览模式：自动依次高亮各热点，配文字讲解
- 分类筛选：外观/动力/安全/智能科技

---

## 七、UI/UX 设计规范

### 7.1 视觉风格

| 元素 | 规范 |
|------|------|
| 主背景色 | `#0a0a0f` (极深蓝黑) |
| 次背景色 | `#14141c` |
| 强调色 | `#00d4ff` (电光蓝) |
| 强调色hover | `#33ddff` |
| 文字主色 | `#ffffff` |
| 文字次色 | `#8a8a9a` |
| 成功色 | `#00e676` |
| 警告色 | `#ffab00` |
| 危险色 | `#ff5252` |
| 边框色 | `rgba(255,255,255,0.1)` |
| 玻璃面板 | `background: rgba(20,20,28,0.8); backdrop-filter: blur(20px)` |

### 7.2 字体规范

| 用途 | 字体 | 字重 | 大小 |
|------|------|------|------|
| 页面标题 | Montserrat / 思源黑体 Heavy | 900 | 48px |
| 车型名称 | Montserrat / 思源黑体 Bold | 700 | 32px |
| 模块标题 | Inter / 苹方 Medium | 500 | 20px |
| 正文 | Inter / 苹方 Regular | 400 | 14px |
| 标签/辅助 | Inter / 苹方 Regular | 400 | 12px |
| 数字数据 | DIN / Roboto Mono | 700 | 24px |

### 7.3 圆角与阴影

| 元素 | 圆角 | 阴影 |
|------|------|------|
| 卡片 | 12px | `0 4px 24px rgba(0,0,0,0.3)` |
| 按钮 | 8px | 无 / hover时微光 |
| 面板 | 16px | `0 8px 32px rgba(0,0,0,0.4)` |
| 输入框 | 6px | 无 |
| 标签 | 20px (pill) | 无 |

---

## 八、性能优化

### 8.1 3D渲染优化

| 策略 | 实现方式 |
|------|---------|
| LOD系统 | 根据相机距离切换模型精度(高/中/低模) |
| 贴图压缩 | KTX2 / Basis Universal格式 |
| 实例化渲染 | 重复部件使用`InstancedMesh` |
| 阴影优化 | CSM级联阴影贴图，远处降低分辨率 |
| 帧率控制 | 目标60fps，低于45fps时自动降低粒子数 |
| 视锥剔除 | `FrustumCulling`自动启用 |
| 纹理LOD | `texture.generateMipmaps = true` |
| 后处理节制 | 移动端禁用SSAO/ bloom等重型效果 |

### 8.2 加载优化

```
加载流程：

1. [0ms]    显示品牌Logo + 进度条
2. [100ms]  加载Vue应用框架
3. [500ms]  加载Three.js核心 + 基础场景
4. [1000ms] 加载默认车型LOD低精度模型(快速预览)
5. [2000ms] 加载HDRI环境贴图(低分辨率)
6. [3000ms] 加载高精度模型 + PBR贴图
7. [4000ms] 加载音效资源
8. [完成]   播放入场动画(模型从地面升起+旋转)
```

**加载策略：**
- 提供"跳过加载"选项，直接进入低精度模式
- 使用`requestIdleCallback`后台加载非关键资源
- 模型使用Draco压缩，减少70%+传输体积
- 贴图使用WebP格式，按需加载

### 8.3 移动端适配

| 项目 | Desktop | Tablet | Mobile |
|------|---------|--------|--------|
| 模型精度 | 高(100K面+) | 中(50K面) | 低(30K面) |
| 贴图分辨率 | 2048px | 1024px | 512px |
| 粒子数量 | 5000+ | 3000 | 1500 |
| 阴影质量 | 2048×2048 | 1024×1024 | 512×512 |
| 后处理 | 全开 | 简化 | 关闭 |
| 帧率上限 | 60fps | 60fps | 30fps |

---

## 九、响应式适配

### 9.1 断点定义

| 断点 | 宽度 | 设备类型 | 布局 |
|------|------|---------|------|
| `xs` | < 640px | 手机竖屏 | 单列，3D全屏，控制面板底部抽屉 |
| `sm` | 640-767px | 手机横屏 | 单列，控制面板底部抽屉 |
| `md` | 768-1023px | 平板 | 双列，控制面板右侧边栏 |
| `lg` | 1024-1279px | 小笔记本 | 三列，控制面板右侧固定 |
| `xl` | 1280px+ | 桌面 | 完整三列，3D区65%，控制面板右侧 |

### 9.2 移动端交互调整

- **手势操作**：双指缩放、单指旋转、双指平移
- **简化控制**：隐藏次要功能，核心保留车门/灯光/配色
- **气流模拟**：降低粒子密度，固定正面视角
- **热点标注**：点击后全屏弹窗显示详细信息

---

## 十、数据接口定义

### 10.1 核心类型定义

```typescript
// types/car.ts

export interface CarModel {
  id: string
  name: string
  brand: string
  series: string
  year: number
  slogan: string
  basePrice: number
  currency: string
  thumbnail: string
  modelPath: string          // GLB文件路径
  modelLowPath?: string     // 低精度模型路径
  specs: CarSpecs
  colors: CarColor[]
  features: string[]
  hotspots: Hotspot[]
  doors: DoorConfig[]
  lights: LightConfig[]
}

export interface CarSpecs {
  dimensions: {
    length: number          // mm
    width: number
    height: number
    wheelbase: number
    curbWeight: number      // kg
  }
  performance: {
    engine: string
    displacement: string
    power: string           // kW / hp
    torque: string          // N·m
    acceleration: string    // 0-100km/h, s
    topSpeed: string        // km/h
    dragCoefficient: number // Cd值
  }
  battery?: {
    capacity: string        // kWh
    range: string           // km
    chargeTime: string      // 快充时间
  }
  interior: {
    seats: string
    audio: string
    screen: string
    assistant: string
  }
}

export interface CarColor {
  id: string
  name: string
  hex: string
  type: 'metallic' | 'matte' | 'pearl' | 'carbon'
  priceModifier: number
  previewImage: string
}

export interface Hotspot {
  id: string
  position: [number, number, number]  // 3D坐标(x,y,z)
  title: string
  description: string
  category: 'exterior' | 'power' | 'safety' | 'tech'
  icon: string
}

export interface DoorConfig {
  id: string
  label: string
  maxAngle: number          // 最大开启角度
  pivotAxis: [number, number, number]
  pivotPosition: [number, number, number]
  animationDuration: number // 秒
}

export interface LightConfig {
  id: string
  label: string
  type: 'headlight' | 'taillight' | 'turnSignal' | 'daytime' | 'ambient' | 'welcome'
  defaultState: boolean
  color: string             // 默认颜色
  intensity: number
  blinkInterval?: number    // 转向灯闪烁间隔(秒)
}
```

### 10.2 Mock数据示例

```typescript
// api/carApi.ts

export const mockCarModels: CarModel[] = [
  {
    id: 'sedan-luxury-2026',
    name: '星耀 豪华版',
    brand: '星驰汽车',
    series: '星耀系列',
    year: 2026,
    slogan: '驭风而行，定义未来',
    basePrice: 358000,
    currency: 'CNY',
    thumbnail: '/images/cars/sedan-thumb.jpg',
    modelPath: '/models/sedan-luxury.glb',
    modelLowPath: '/models/sedan-luxury-low.glb',
    specs: {
      dimensions: {
        length: 5020,
        width: 1960,
        height: 1475,
        wheelbase: 3100,
        curbWeight: 2150
      },
      performance: {
        engine: '双电机四驱',
        displacement: '-',
        power: '380kW / 517hp',
        torque: '700N·m',
        acceleration: '3.8s',
        topSpeed: '250km/h',
        dragCoefficient: 0.21
      },
      battery: {
        capacity: '100kWh',
        range: '720km(CLTC)',
        chargeTime: '15min(10%-80%)'
      },
      interior: {
        seats: 'Nappa真皮，16向电动调节，加热/通风/按摩',
        audio: '23扬声器杜比全景声',
        screen: '17.3英寸4K中控屏 + 12.3英寸仪表',
        assistant: 'AI语音助手，支持连续对话'
      }
    },
    colors: [
      { id: 'midnight-black', name: '午夜黑', hex: '#0a0a0a', type: 'metallic', priceModifier: 0, previewImage: '/colors/black.jpg' },
      { id: 'pearl-white', name: '珍珠白', hex: '#f5f5f5', type: 'pearl', priceModifier: 8000, previewImage: '/colors/white.jpg' },
      { id: 'racing-red', name: '竞速红', hex: '#c41e3a', type: 'metallic', priceModifier: 10000, previewImage: '/colors/red.jpg' },
      { id: 'tech-silver', name: '科技银', hex: '#a8a8a8', type: 'metallic', priceModifier: 0, previewImage: '/colors/silver.jpg' },
      { id: 'ocean-blue', name: '深海蓝', hex: '#003b6d', type: 'metallic', priceModifier: 8000, previewImage: '/colors/blue.jpg' },
      { id: 'forest-green', name: '森林绿', hex: '#1b4d3e', type: 'metallic', priceModifier: 10000, previewImage: '/colors/green.jpg' }
    ],
    features: ['L3级自动驾驶', '空气悬架', '电吸门', '全景天幕', '数字大灯'],
    hotspots: [
      { id: 'hs-1', position: [1.2, 1.5, 2.0], title: '智能矩阵大灯', description: '采用Micro-LED技术，支持百万级像素投影，可实现路面信息实时标注。', category: 'tech', icon: 'Light' },
      { id: 'hs-2', position: [0, 0.8, 2.2], title: '主动式进气格栅', description: '根据车速和温度自动调节开合角度，优化空气动力学表现。', category: 'exterior', icon: 'WindPower' },
      { id: 'hs-3', position: [-1.0, 0.5, 0], title: '隐藏式门把手', description: '感应式弹出，降低风阻系数0.01Cd。', category: 'exterior', icon: 'Door' },
      { id: 'hs-4', position: [0, 2.0, 0], title: '激光雷达', description: '车顶128线激光雷达，探测距离300米，实现厘米级环境感知。', category: 'tech', icon: 'Radar' },
      { id: 'hs-5', position: [0, 0.3, -2.2], title: '主动式扩散器', description: '高速时自动展开，增加下压力，提升操控稳定性。', category: 'power', icon: 'TrendCharts' }
    ],
    doors: [
      { id: 'front-left', label: '左前门', maxAngle: 70, pivotAxis: [0, 1, 0], pivotPosition: [-0.9, 0.5, 1.2], animationDuration: 1.2 },
      { id: 'front-right', label: '右前门', maxAngle: 70, pivotAxis: [0, 1, 0], pivotPosition: [0.9, 0.5, 1.2], animationDuration: 1.2 },
      { id: 'rear-left', label: '左后门', maxAngle: 65, pivotAxis: [0, 1, 0], pivotPosition: [-0.9, 0.5, -0.3], animationDuration: 1.2 },
      { id: 'rear-right', label: '右后门', maxAngle: 65, pivotAxis: [0, 1, 0], pivotPosition: [0.9, 0.5, -0.3], animationDuration: 1.2 },
      { id: 'trunk', label: '后备箱', maxAngle: 75, pivotAxis: [1, 0, 0], pivotPosition: [0, 1.2, -2.5], animationDuration: 1.0 },
      { id: 'hood', label: '引擎盖', maxAngle: 45, pivotAxis: [1, 0, 0], pivotPosition: [0, 1.0, 2.0], animationDuration: 1.0 }
    ],
    lights: [
      { id: 'headlight', label: '大灯', type: 'headlight', defaultState: false, color: '#ffffff', intensity: 2.0 },
      { id: 'daytime', label: '日间行车灯', type: 'daytime', defaultState: true, color: '#00d4ff', intensity: 1.0 },
      { id: 'taillight', label: '尾灯', type: 'taillight', defaultState: false, color: '#ff0000', intensity: 1.5 },
      { id: 'turn-left', label: '左转向灯', type: 'turnSignal', defaultState: false, color: '#ffaa00', intensity: 2.0, blinkInterval: 1.5 },
      { id: 'turn-right', label: '右转向灯', type: 'turnSignal', defaultState: false, color: '#ffaa00', intensity: 2.0, blinkInterval: 1.5 },
      { id: 'ambient', label: '氛围灯', type: 'ambient', defaultState: false, color: '#00d4ff', intensity: 0.8 },
      { id: 'welcome', label: '迎宾灯', type: 'welcome', defaultState: false, color: '#ffffff', intensity: 1.0 }
    ]
  }
  // ... 更多车型
]

// API函数
export const fetchCarModels = async (): Promise<CarModel[]> => {
  // 实际项目中替换为真实API调用
  return new Promise((resolve) => {
    setTimeout(() => resolve(mockCarModels), 500)
  })
}

export const fetchCarDetail = async (id: string): Promise<CarModel | undefined> => {
  return new Promise((resolve) => {
    setTimeout(() => {
      resolve(mockCarModels.find(car => car.id === id))
    }, 300)
  })
}
```

---

## 十一、组件清单

### 11.1 Three.js 相关组件

| 组件名 | 文件路径 | 职责 |
|--------|---------|------|
| ThreeCanvas | `components/three/ThreeCanvas.vue` | 3D画布容器，管理渲染循环 |
| CarModel | `components/three/CarModel.vue` | 汽车模型加载、材质管理 |
| EnvironmentMap | `components/three/EnvironmentMap.vue` | HDR环境贴图切换 |
| ParticleSystem | `components/three/ParticleSystem.vue` | 气流/排气粒子系统 |
| HotspotMarker | `components/three/HotspotMarker.vue` | 3D热点标注点 |
| VolumetricLight | `components/three/VolumetricLight.vue` | 体积光效果 |

### 11.2 UI 组件

| 组件名 | 文件路径 | 职责 |
|--------|---------|------|
| LoadingScreen | `components/ui/LoadingScreen.vue` | 加载页，进度显示 |
| NavBar | `components/ui/NavBar.vue` | 顶部导航栏 |
| ColorPicker | `components/ui/ColorPicker.vue` | 配色选择器 |
| ControlPanel | `components/ui/ControlPanel.vue` | 底部控制面板容器 |
| DoorControl | `components/ui/DoorControl.vue` | 车门控制面板 |
| LightControl | `components/ui/LightControl.vue` | 灯光控制面板 |
| EngineControl | `components/ui/EngineControl.vue` | 引擎控制面板 |
| AirflowControl | `components/ui/AirflowControl.vue` | 气流控制面板 |
| ColorCustomizer | `components/ui/ColorCustomizer.vue` | 配色定制面板 |
| SpecCard | `components/ui/SpecCard.vue` | 参数展示卡片 |
| CarCard | `components/ui/CarCard.vue` | 首页车型卡片 |
| HotspotPopup | `components/ui/HotspotPopup.vue` | 热点信息弹窗 |
| ViewSelector | `components/ui/ViewSelector.vue` | 视角选择器 |
| EnvironmentSwitcher | `components/ui/EnvironmentSwitcher.vue` | 环境切换器 |

### 11.3 页面视图

| 视图名 | 文件路径 | 路由 |
|--------|---------|------|
| HomeView | `views/HomeView.vue` | `/` |
| DetailView | `views/DetailView.vue` | `/car/:id` |

---

## 十二、状态管理设计

### 12.1 Pinia Store 架构

```typescript
// stores/carStore.ts — 车型数据
export const useCarStore = defineStore('car', () => {
  const carList = ref<CarModel[]>([])
  const currentCar = ref<CarModel | null>(null)
  const selectedColor = ref<CarColor | null>(null)
  const loading = ref(false)

  const fetchCars = async () => { /* ... */ }
  const selectCar = (id: string) => { /* ... */ }
  const selectColor = (color: CarColor) => { /* ... */ }

  return { carList, currentCar, selectedColor, loading, fetchCars, selectCar, selectColor }
})

// stores/sceneStore.ts — 3D场景状态
export const useSceneStore = defineStore('scene', () => {
  const environment = ref<'showroom' | 'city-day' | 'city-dusk' | 'night' | 'track' | 'rain' | 'snow'>('showroom')
  const cameraView = ref<'default' | 'driver' | 'engine' | 'undercarriage' | 'exploded' | 'driving'>('default')
  const isAutoRotate = ref(true)
  const isFullscreen = ref(false)
  const loadingProgress = ref(0)

  const setEnvironment = (env: string) => { /* ... */ }
  const setCameraView = (view: string) => { /* ... */ }

  return { environment, cameraView, isAutoRotate, isFullscreen, loadingProgress, setEnvironment, setCameraView }
})

// stores/interactionStore.ts — 交互状态
export const useInteractionStore = defineStore('interaction', () => {
  // 车门状态
  const doors = ref<DoorState[]>([])
  // 灯光状态
  const lights = ref<LightState[]>([])
  // 引擎状态
  const engineState = ref<'off' | 'starting' | 'running' | 'stopping'>('off')
  const rpm = ref(0)
  // 气流模拟
  const airflowEnabled = ref(false)
  const windSpeed = ref(60)
  const particleDensity = ref<'low' | 'medium' | 'high'>('medium')

  const toggleDoor = (doorId: string) => { /* ... */ }
  const toggleLight = (lightId: string) => { /* ... */ }
  const startEngine = () => { /* ... */ }
  const stopEngine = () => { /* ... */ }
  const toggleAirflow = () => { /* ... */ }

  return { doors, lights, engineState, rpm, airflowEnabled, windSpeed, particleDensity, toggleDoor, toggleLight, startEngine, stopEngine, toggleAirflow }
})

// stores/uiStore.ts — UI状态
export const useUiStore = defineStore('ui', () => {
  const activeTab = ref<'door' | 'light' | 'engine' | 'airflow' | 'color'>('door')
  const isSpecPanelOpen = ref(false)
  const isHotspotTourActive = ref(false)
  const currentHotspotIndex = ref(0)
  const showLoading = ref(true)

  const setActiveTab = (tab: string) => { /* ... */ }
  const toggleSpecPanel = () => { /* ... */ }
  const startHotspotTour = () => { /* ... */ }

  return { activeTab, isSpecPanelOpen, isHotspotTourActive, currentHotspotIndex, showLoading, setActiveTab, toggleSpecPanel, startHotspotTour }
})
```

---

## 十三、动画时序规范

### 13.1 全局动画时长

| 场景 | 时长 | 缓动函数 | 库 |
|------|------|---------|-----|
| 页面切换 | 0.5s | `power2.inOut` | GSAP |
| 模型切换 | 0.8s | `expo.inOut` | GSAP |
| 车门开启 | 1.2s | `ease-out` + 弹簧(阻尼0.8) | GSAP |
| 车门关闭 | 1.0s | `ease-out` | GSAP |
| 灯光渐变 | 0.3s | `linear` | Three.js |
| 视角切换 | 0.6s | `power3.inOut` | GSAP |
| 按钮反馈 | 0.15s | `ease-out` | CSS |
| 热点呼吸 | 2.0s | `sine.inOut` | CSS Animation |
| 环境切换 | 1.0s | `linear` | Three.js |
| 引擎启动序列 | 2.0s | 多段组合 | GSAP Timeline |
| 模型入场 | 1.5s | `back.out(1.2)` | GSAP |
| 卡片hover | 0.3s | `ease-out` | CSS |
| 面板展开 | 0.4s | `power2.out` | GSAP |

### 13.2 引擎启动动画时间线

```typescript
// GSAP Timeline
const engineStartTimeline = gsap.timeline()

engineStartTimeline
  .to(rpmGauge, { value: 3000, duration: 0.5, ease: 'power2.out' })     // 0.0s - 转速飙升
  .to(carBody.position, { y: baseY + 0.002, duration: 0.1, yoyo: true, repeat: 3 }) // 0.3s - 启动震动
  .to(rpmGauge, { value: 750, duration: 0.8, ease: 'power2.inOut' }, '-=0.3') // 0.5s - 回落怠速
  .call(() => { startExhaustParticles() }, null, '-=0.5')               // 1.0s - 开始排气粒子
  .call(() => { startContinuousVibration() }, null, '-=0.3')             // 1.2s - 持续震动
```

---

## 十四、交付清单

### 14.1 代码交付

| 项 | 说明 | 优先级 |
|----|------|--------|
| ✅ 完整Vue3项目源码 | 包含所有组件、页面、Store | P0 |
| ✅ 路由配置 | Vue Router，首页+详情页 | P0 |
| ✅ 状态管理 | Pinia Store完整实现 | P0 |
| ✅ 3D场景初始化 | Three.js场景、相机、渲染器、控制器 | P0 |
| ✅ 模型加载系统 | GLTFLoader + LOD + 加载进度 | P0 |
| ✅ 车门动画系统 | 6门独立控制 + 动画状态机 | P0 |
| ✅ 灯光控制系统 | 7种灯光独立控制 + 体积光 | P0 |
| ✅ 引擎演示系统 | 启动序列 + 震动 + 排气粒子 | P1 |
| ✅ 气流模拟系统 | 粒子流 + 风速控制 + 湍流显示 | P1 |
| ✅ 配色定制器 | 车身/轮毂/内饰/卡钳 | P1 |
| ✅ 视角系统 | 6种预设视角 + 平滑过渡 | P1 |
| ✅ 环境系统 | 8种场景 + HDRI切换 | P1 |
| ✅ 热点标注 | 呼吸动画 + 信息弹窗 + 导览模式 | P2 |
| ✅ 响应式适配 | 5断点完整适配 | P1 |
| ✅ 加载管理 | 进度显示 + 跳过选项 + 错误处理 | P1 |
| ✅ 音效系统 | 引擎/车门/环境音 | P2 |
| ✅ 无障碍支持 | 键盘导航 + ARIA标签 | P2 |
| ✅ 多语言框架 | Vue I18n预留 | P3 |

### 14.2 资源交付

| 项 | 说明 |
|----|------|
| 3D模型文件 | 至少3个车型GLB(高/中/低精度) |
| HDRI环境贴图 | 8种场景HDR文件 |
| PBR材质贴图 | 金属漆/哑光/珠光/碳纤维 |
| 音效文件 | 引擎启动/车门/环境音 |
| UI设计稿 | Figma源文件或标注图 |

### 14.3 文档交付

| 项 | 说明 |
|----|------|
| 项目README | 安装、运行、构建说明 |
| 组件文档 | 各组件Props/Events/Slots说明 |
| API文档 | Mock数据接口说明 |
| 部署文档 | 生产环境部署指南 |

---

## 附录

### A. 关键依赖版本锁定

```json
{
  "dependencies": {
    "vue": "^3.4.21",
    "vue-router": "^4.3.0",
    "pinia": "^2.1.7",
    "three": "^0.165.0",
    "cannon-es": "^0.20.0",
    "gsap": "^3.12.5",
    "element-plus": "^2.7.0",
    "@element-plus/icons-vue": "^2.3.1"
  },
  "devDependencies": {
    "vite": "^5.2.0",
    "@vitejs/plugin-vue": "^5.0.0",
    "typescript": "^5.4.0",
    "vue-tsc": "^2.0.0",
    "tailwindcss": "^3.4.0",
    "@types/three": "^0.165.0"
  }
}
```

### B. 推荐Three.js插件

| 插件 | 用途 |
|------|------|
| `three/examples/jsm/controls/OrbitControls` | 相机轨道控制 |
| `three/examples/jsm/loaders/GLTFLoader` | GLB/GLTF模型加载 |
| `three/examples/jsm/loaders/RGBELoader` | HDR环境贴图加载 |
| `three/examples/jsm/postprocessing/EffectComposer` | 后处理效果 |
| `three/examples/jsm/postprocessing/BloomPass` | 泛光效果 |
| `three/examples/jsm/postprocessing/SSAOPass` | 环境光遮蔽 |

### C. 性能监控指标

| 指标 | 目标值 |
|------|--------|
| 首屏加载时间 | < 3秒 |
| 3D场景初始化 | < 2秒 |
| 模型切换时间 | < 1秒 |
| 帧率(Desktop) | 60fps |
| 帧率(Mobile) | 30fps |
| 内存占用 | < 500MB |
| 总包体积(gzip) | < 2MB |

---

> **文档版本**：v1.0  
> **最后更新**：2026-07-14  
> **作者**：AI Assistant  
> **状态**：待开发
