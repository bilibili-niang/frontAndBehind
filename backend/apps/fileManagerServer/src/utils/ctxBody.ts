export const ctxBody = (requestBody: any) => {
  const hopeResult = {
    code: 500,
    msg: '响应失败',
    success: false,
    data: {}
  };
  return Object.assign(hopeResult, requestBody);
};
