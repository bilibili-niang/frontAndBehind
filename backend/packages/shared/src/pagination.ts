/**
 * 将输入归一化为正整数；无效值时使用回退值。
 *
 * @param value 原始输入
 * @param fallback 回退值
 * @returns 正整数结果
 */
export const normalizePositiveInt = (value: unknown, fallback: number): number => {
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return fallback;
  }
  return Math.floor(parsed);
};

/**
 * 归一化分页参数，返回 page 与 size。
 *
 * @param page 页码
 * @param size 每页条数
 * @param defaultSize 默认每页条数
 */
export const normalizePagination = (page?: unknown, size?: unknown, defaultSize = 10) => ({
  page: normalizePositiveInt(page, 1),
  size: normalizePositiveInt(size, defaultSize)
});

/**
 * 归一化查询分页参数，统一返回 page、pageSize 与 offset。
 *
 * @param page 页码
 * @param pageSizeOrSize 每页条数（兼容 pageSize/size 语义）
 * @param defaultSize 默认每页条数
 */
export const normalizePaginationQuery = (
  page?: unknown,
  pageSizeOrSize?: unknown,
  defaultSize = 10
) => {
  const { page: current, size } = normalizePagination(page, pageSizeOrSize, defaultSize);
  return {
    page: current,
    pageSize: size,
    offset: (current - 1) * size
  };
};

/**
 * 构建分页元信息。
 *
 * @param total 总条数
 * @param page 当前页码
 * @param pageSize 每页条数
 */
export const buildPaginationMeta = (total: number, page: number, pageSize: number) => ({
  total,
  page,
  pageSize,
  totalPages: Math.ceil(total / pageSize),
  currentPage: page
});
