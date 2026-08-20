/**
 * ant-design-vue 源码入口类型占位
 * ----------------------------------------------------------------------------
 * 背景：本地 fork `frontApps/packages/ant-design-vue/` 用于二次封装和源码级调试，
 *      实际组件类型从同版本 npm 官方包（ant-design-vue@4.2.6）es/index.d.ts 桥接，
 *      避免 fork 源码里 vue-types / PropTypes 等引发的类型噪音。
 *
 * 运行时仍走 `index.js`（Vite 通过 package.json.main 解析）
 * 类型走 `index.d.ts`（TypeScript 通过 package.json.typings 解析）
 *
 * 文档：项目根 AGENTS.md 第 6.1 节（ICE UI 桥接规则）
 */
export * from '../../node_modules/.pnpm/ant-design-vue@4.2.6_vue@3.5.39_typescript@5.3.3_/node_modules/ant-design-vue/es/index'
