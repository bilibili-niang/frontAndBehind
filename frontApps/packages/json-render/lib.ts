/**
 * @pkg/json-render
 *
 * @json-render/vue 官方库的统一出口包装包。
 *
 * 职责边界：
 * 1. 【版本隔离】@json-render 尚在 0.x（0.23.x），minor 升级即可能伴随 breaking change。
 *    所有使用方只 import 本包，上游 API 变动统一在此消化，app 层零改动。
 * 2. 【依赖边界收敛】上游 peer 依赖 zod v4，而本仓库 code-scope app 使用 zod v3。
 *    zod v4 只允许出现在本包内部，禁止从出口泄露 zod 类型到公共 API 签名上
 *    （否则使用方会被迫安装 zod v4 类型）。
 * 3. 【约定收敛】后续在此沉淀项目级组件 catalog / schema 约定 / 预设配置。
 *
 * 使用方式：
 * ```ts
 * import { ... } from '@pkg/json-render';
 * ```
 */
export * from '@json-render/vue';
