# LottieAnimation 组件

基于 `vue3-lottie` 封装的 Lottie 动画组件。

## 安装依赖

```bash
pnpm add vue3-lottie
```

## 基础用法

```tsx
import LottieAnimation from '@/components/LottieAnimation'

// 方式1：使用 JSON 数据
<LottieAnimation
  animationData={animationJson}
  :width="200"
  :height="200"
  :loop="true"
  :autoplay="true"
/>

// 方式2：使用远程 URL
<LottieAnimation
  animationLink="https://assets2.lottiefiles.com/packages/lf20_usmfx6bp.json"
  :width="300"
  :height="300"
/>
```

## Props

| 属性 | 类型 | 默认值 | 说明 |
|------|------|--------|------|
| animationData | object | - | Lottie JSON 数据 |
| animationLink | string | - | Lottie JSON 远程 URL |
| width | number/string | 200 | 动画宽度 |
| height | number/string | 200 | 动画高度 |
| autoplay | boolean | true | 是否自动播放 |
| loop | boolean | true | 是否循环播放 |
| speed | number | 1 | 播放速度 |
| playOnHover | boolean | false | 鼠标悬停时播放 |
| direction | 1 \| -1 | 1 | 播放方向 |
| mode | 'normal' \| 'bounce' | 'normal' | 播放模式 |

## Events

| 事件名 | 说明 |
|--------|------|
| onAnimationLoaded | 动画加载完成 |
| onAnimationError | 动画加载失败 |

## 暴露方法

通过 ref 可以访问以下方法：

```tsx
const lottieRef = ref()

// 播放
lottieRef.value?.play()

// 暂停
lottieRef.value?.pause()

// 停止
lottieRef.value?.stop()

// 设置速度
lottieRef.value?.setSpeed(2)

// 设置方向
lottieRef.value?.setDirection(-1)
```

## Lottie 资源获取

- [LottieFiles](https://lottiefiles.com/) - 海量免费动画
- [LottieHub](https://hub.lottiefiles.com/) - LottieFiles 官方资源库
- [IconScout](https://iconscout.com/lottie-animations) - 优质动画资源

## 在线编辑器

- [Lottie Editor](https://lottiefiles.com/editor) - 在线编辑 Lottie 动画
