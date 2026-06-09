import { ctxBody } from './ctxBody';
import { buildPaginationMeta } from '@behind/common';

export const paginationMiddleware = async (
  ctx: any,
  model: any,
  msg?: string,
  options?: any
) => {
  const { size, page } = ctx.parsed?.query || ctx.query;
  const normalizedPage = parseInt(page) || 1;
  const normalizedSize = Math.min(parseInt(size) || 20, 100);
  const offset = (normalizedPage - 1) * normalizedSize;

  await model
    .findAndCountAll({
      limit: normalizedSize,
      offset,
      ...options
    })
    .then((result: { rows: any[]; count: number }) => {
      const meta = buildPaginationMeta(result.count, normalizedPage, normalizedSize);
      ctx.body = ctxBody({
        success: true,
        code: 200,
        msg: `查询${msg}成功`,
        data: {
          ...meta,
          records: result.rows
        }
      });
    })
    .catch((e: any) => {
      ctx.body = ctxBody({
        success: false,
        code: 500,
        msg: `查询${msg}失败`,
        data: e
      });
    });
};

export const deleteByIdMiddleware = async (
  ctx: any,
  model: any,
  msg?: string
) => {
  const { id } = ctx.parsed?.query || ctx.query;

  if (!id) {
    ctx.status = 400;
    ctx.body = ctxBody({
      success: false,
      code: 400,
      msg: '缺少必需的 id 参数'
    });
    return;
  }

  await model
    .destroy({ where: { id } })
    .then(() => {
      ctx.body = ctxBody({
        success: true,
        code: 200,
        msg: `删除${msg}成功`,
        data: { id }
      });
    })
    .catch((e: any) => {
      ctx.body = ctxBody({
        success: false,
        code: 500,
        msg: `删除${msg}失败`,
        data: e
      });
    });
};
