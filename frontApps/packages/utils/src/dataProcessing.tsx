// 数据处理逻辑
// 注意:为避免与 @pkg/ui / @pkg/core 形成 ESM 循环依赖,
// 这里改为函数内 dynamic import,模块加载时不再触发反向依赖

export const commonUpdate = async (
  recordId: string,
  v: boolean | object,
  requestFunction: Function,
  refresh?: Function
) => {
  const [{ message }, { useRequestErrorMessage }] = await Promise.all([
    import('@pkg/ui'),
    import('@pkg/core')
  ])
  requestFunction(
    recordId,
    typeof v === 'object'
      ? v
      : {
        status: v ? 1 : 0
      }
  )
    .then((res: any) => {
      if (res.success) {
        message.success(res.msg || '操作成功')
      } else {
        message.info(res.msg)
      }
    })
    .catch(useRequestErrorMessage)
    .finally(() => {
      refresh && refresh()
    })
}

/**
 * 通用删除
 * @param record 删除的数据 包含name和id,tip(默认是删除) customContent 可以用来渲染你想展示的页面内容
 * @param deleteRequest 删除请求函数
 * @param refresh 刷新
 */
export const commonDelete = async (
  record: {
    name: string
    id: string
    tip?: string
    customContent?: Function
  },
  deleteRequest: Function,
  refresh: Function
) => {
  const [{ message, Modal }, { useRequestErrorMessage }] = await Promise.all([
    import('@pkg/ui'),
    import('@pkg/core')
  ])
  const tip = record.tip || '删除'
  Modal.confirm({
    title: `是否确认${tip}`,
    // 删除属高危操作：禁点蒙层关闭（防连点误关后误以为无确认），
    // 默认焦点落在「取消」而非「确定」（防弹窗弹出后回车直接删除）
    maskClosable: false,
    autoFocusButton: 'cancel',
    content: record.customContent?.(record) ? (
      record.customContent(record)
    ) : (
      <>
        确定要{tip} <span class="color-warn">{record.name}</span> 吗？
      </>
    ),
    onOk: () => {
      deleteRequest(record.id)
        .then((res: any) => {
          if (res.success) {
            message.success(res.msg || '操作成功')
          } else {
            useRequestErrorMessage(res)
          }
        })
        .catch(useRequestErrorMessage)
        .finally(() => {
          refresh()
        })
    }
  })
}
