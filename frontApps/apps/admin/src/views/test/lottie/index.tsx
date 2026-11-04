import { defineComponent, ref } from 'vue'
import { Card, Space, Typography, Divider, Input, Button, message } from '@pkg/ui'
import LottieAnimation from '@/components/LottieAnimation'
import type { RouteMeta } from '@/router/routeMeta'
import './index.scss'

// 示例动画数据（简单的加载动画）
const loadingAnimation = {
  v: '5.7.4',
  fr: 30,
  ip: 0,
  op: 60,
  w: 200,
  h: 200,
  nm: 'Loading',
  ddd: 0,
  assets: [],
  layers: [
    {
      ddd: 0,
      ind: 1,
      ty: 4,
      nm: 'Circle',
      sr: 1,
      ks: {
        o: { a: 0, k: 100 },
        r: { a: 1, k: [{ i: { x: [0.833], y: [0.833] }, o: { x: [0.167], y: [0.167] }, t: 0, s: [0] }, { t: 60, s: [360] }] },
        p: { a: 0, k: [100, 100, 0] },
        a: { a: 0, k: [0, 0, 0] },
        s: { a: 0, k: [100, 100, 100] }
      },
      ao: 0,
      shapes: [
        {
          ty: 'el',
          d: 1,
          s: { a: 0, k: [80, 80] },
          p: { a: 0, k: [0, 0] },
          nm: 'Ellipse'
        },
        {
          ty: 'st',
          c: { a: 0, k: [0.231, 0.502, 0.965, 1] },
          o: { a: 0, k: 100 },
          w: { a: 0, k: 6 },
          lc: 2,
          lj: 1,
          ml: 4,
          nm: 'Stroke'
        },
        {
          ty: 'tm',
          s: { a: 0, k: 0 },
          e: { a: 0, k: 25 },
          o: { a: 0, k: 0 },
          m: 1,
          nm: 'Trim Paths'
        }
      ],
      ip: 0,
      op: 60,
      st: 0
    }
  ]
}

// 预设的动画 URL 列表
const presetAnimations = [
  { name: '加载动画', url: '' },
  { name: '成功勾选', url: 'https://lottie.host/2cf24d7f-0ab7-4534-812c-14a2a1c2c9b9/sEp1gZ.json' },
  { name: '错误叉号', url: 'https://lottie.host/4a0d6dd4-9b3e-4c5a-8f0a-1c2b3c4d5e6f/error.json' },
]

export default defineComponent({
  name: 'LottieDemo',
  setup() {
    const lottieRef = ref()
    const currentSpeed = ref(1)
    const customUrl = ref('')
    const activeUrl = ref('')

    const handlePlay = () => {
      lottieRef.value?.play()
      message.success('播放动画')
    }

    const handlePause = () => {
      lottieRef.value?.pause()
      message.info('暂停动画')
    }

    const handleStop = () => {
      lottieRef.value?.stop()
      message.info('停止动画')
    }

    const handleSpeedChange = (speed: number) => {
      currentSpeed.value = speed
      lottieRef.value?.setSpeed(speed)
      message.info(`速度设置为 ${speed}x`)
    }

    const handleLoadCustom = () => {
      if (customUrl.value.trim()) {
        activeUrl.value = customUrl.value.trim()
        message.success('加载自定义动画')
      }
    }

    const handleLoadPreset = (url: string) => {
      if (url) {
        activeUrl.value = url
        customUrl.value = url
        message.success('加载预设动画')
      }
    }

    return () => (
      <div class="lottie-demo-page">
        <div class="lottie-demo-page__header">
          <h1 class="lottie-demo-page__title">Lottie 动画演示</h1>
          <p class="lottie-demo-page__subtitle">
            基于 vue3-lottie 封装的动画组件示例
          </p>
        </div>

        <div class="lottie-demo-page__content">
          {/* 基础示例 - 本地 JSON */}
          <Card title="基础用法（本地 JSON）" class="lottie-demo-page__card">
            <div class="lottie-demo-page__demo">
              <LottieAnimation
                animationData={loadingAnimation}
                width={150}
                height={150}
                loop={true}
                autoplay={true}
              />
            </div>
            <Typography.Paragraph type="secondary">
              使用内联 JSON 数据的加载动画
            </Typography.Paragraph>
          </Card>

          {/* 自定义 URL 加载 */}
          <Card title="自定义 URL 加载" class="lottie-demo-page__card">
            <div class="lottie-demo-page__demo">
              {activeUrl.value ? (
                <LottieAnimation
                  key={activeUrl.value}
                  animationLink={activeUrl.value}
                  width={150}
                  height={150}
                  loop={true}
                  autoplay={true}
                />
              ) : (
                <div class="lottie-demo-page__placeholder">
                  请输入 Lottie JSON URL
                </div>
              )}
            </div>
            <Space direction="vertical" class="lottie-demo-page__stack">
              <Input
                v-model={customUrl.value}
                placeholder="粘贴 Lottie JSON URL..."
                onPressEnter={handleLoadCustom}
              />
              <Button type="primary" block onClick={handleLoadCustom}>
                加载动画
              </Button>
            </Space>
            {/* Typography.Paragraph 类型不吃 class（antd 透传组件未合入 ReservedProps），class 外移包裹层，margin 视觉等价 */}
            <div class="lottie-demo-page__tip">
              <Typography.Paragraph type="secondary">
                从 <a href="https://lottiefiles.com/" target="_blank">LottieFiles</a> 复制动画 URL
              </Typography.Paragraph>
            </div>
          </Card>

          {/* 控制面板 */}
          <Card title="动画控制" class="lottie-demo-page__card lottie-demo-page__card--full">
            <div class="lottie-demo-page__controls">
              <div class="lottie-demo-page__player">
                <LottieAnimation
                  ref={lottieRef}
                  animationData={loadingAnimation}
                  width={200}
                  height={200}
                  loop={true}
                  autoplay={true}
                />
              </div>

              <div class="lottie-demo-page__buttons">
                <Space direction="vertical" size="middle">
                  <Space>
                    <Button type="primary" onClick={handlePlay}>播放</Button>
                    <Button onClick={handlePause}>暂停</Button>
                    <Button danger onClick={handleStop}>停止</Button>
                  </Space>

                  <Divider />

                  <div class="lottie-demo-page__speed">
                    <Typography.Text>播放速度：</Typography.Text>
                    <Space>
                      <Button
                        type={currentSpeed.value === 0.5 ? 'primary' : 'default'}
                        size="small"
                        onClick={() => handleSpeedChange(0.5)}
                      >
                        0.5x
                      </Button>
                      <Button
                        type={currentSpeed.value === 1 ? 'primary' : 'default'}
                        size="small"
                        onClick={() => handleSpeedChange(1)}
                      >
                        1x
                      </Button>
                      <Button
                        type={currentSpeed.value === 2 ? 'primary' : 'default'}
                        size="small"
                        onClick={() => handleSpeedChange(2)}
                      >
                        2x
                      </Button>
                    </Space>
                  </div>
                </Space>
              </div>
            </div>
          </Card>

          {/* 使用说明 */}
          <Card title="使用说明" class="lottie-demo-page__card lottie-demo-page__card--full">
            <div class="lottie-demo-page__code">
              <pre>{`import LottieAnimation from '@/components/LottieAnimation'

// 方式1：使用本地 JSON 数据
<LottieAnimation
  animationData={animationJson}
  width={200}
  height={200}
  loop={true}
  autoplay={true}
/>

// 方式2：使用远程 URL
<LottieAnimation
  animationLink="https://lottie.host/xxx.json"
  width={300}
  height={300}
/>

// 通过 ref 控制动画
const lottieRef = ref()
lottieRef.value?.play()
lottieRef.value?.pause()
lottieRef.value?.setSpeed(2)

// 获取动画 JSON
// 访问 https://lottiefiles.com/ 搜索喜欢的动画
// 点击动画 → Download → Lottie JSON → 复制 URL`}</pre>
            </div>
          </Card>
        </div>
      </div>
    )
  }
})

export const routeMeta: RouteMeta = {
  title: 'Lottie 动画演示',
  hideInMenu: true,
  hideInProd: true,
  requiresAuth: false,
  purePage: true,
}
