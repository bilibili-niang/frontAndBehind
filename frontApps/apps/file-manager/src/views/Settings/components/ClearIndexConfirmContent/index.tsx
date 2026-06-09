import './index.scss'
import { defineComponent } from 'vue'
import { Alert, Button } from '@pkg/ui'
import { Modal } from '@pkg/ui'

interface ClearIndexConfirmContentProps {
  /** 是否显示弹窗 */
  open: boolean
  /** 关闭弹窗 */
  'onUpdate:open': (val: boolean) => void
  /** 确认清除的回调 */
  onConfirm: () => Promise<void>
}

export default defineComponent({
  name: 'ClearIndexConfirmContent',
  props: {
    open: { type: Boolean, default: false }
  },
  emits: ['update:open', 'confirm'],
  setup(props, { emit }) {
    const handleConfirm = async () => {
      emit('update:open', false)
      emit('confirm')
    }

    return () => (
      <Modal
        open={props.open}
        title="确认清除所有索引？"
        footer={null}
        onUpdate:open={(val: boolean) => emit('update:open', val)}
      >
        <div class="clear-index-content">
          <div class="clear-index-warning">
            <p>此操作将：</p>
            <ul>
              <li>删除所有已索引的文件数据</li>
              <li>删除所有文件内容索引</li>
            </ul>
            <p>清除后如需重建索引，请手动点击「开始索引」。</p>
            <Alert message="此操作不可恢复，确定要继续吗？" type="warning" showIcon />
          </div>
          <div class="modal-actions">
            <Button onClick={() => emit('update:open', false)}>取消</Button>
            <Button danger type="primary" onClick={handleConfirm}>确认清除</Button>
          </div>
        </div>
      </Modal>
    )
  }
})
