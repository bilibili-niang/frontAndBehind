/*
* 公共的查询条件,如有需要再加
* */

import { z } from 'koa-swagger-decorator'
import { normalizePositiveInt } from '@behind/common'

/*
* 构建并返回查询条件
* */
export const paginationQuery = (params?: object) => {
  return z.object({
    // 下面两个条件都不是必填的,且有默认值
    size: z.coerce.number().default(10).transform((val) => normalizePositiveInt(val, 10)),
    page: z.coerce.number().default(1).transform((val) => normalizePositiveInt(val, 1)),
    ...params
  })
}

export const headerAuth = 'bladeauth'

/*
* 构建header中的鉴权字段
* */
export const headerParams = () => z.object({
  [headerAuth]: z.string()
})
