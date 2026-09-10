// tsx 加载前挂 @ 别名解析器
import { register } from 'node:module'
register('./alias-loader.mjs', import.meta.url)
