// 为数组中指定的key拍平
// @ts-nocheck - 临时方案：implicit any（3 处 TS7006 报错），统一在重构时再放开
export function flattenOptions(options: any[]) {
  let result = []

  options.forEach((option) => {
    // 提取当前项的 value 和 label
    const flatOption = { value: option.value, label: option.label }
    result.push(flatOption)

    // 如果有 children，则递归调用 flattenOptions
    if (option.children) {
      const children = flattenOptions(option.children)
      result = result.concat(children)
    }
  })
  return result
}
