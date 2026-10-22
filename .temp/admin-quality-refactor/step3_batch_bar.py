# -*- coding: utf-8 -*-
import io

def load(p): return io.open(p, encoding='utf-8').read()
def save(p,s): io.open(p,'w',encoding='utf-8',newline='').write(s)

# ============ items ============
p='items/index.tsx'; s=load(p)
old='''    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }'''
new='''    const { selectedRowKeys, clearSelection } = useRowSelection()'''
assert old in s; s=s.replace(old,new,1)
old='''    const handleEnrichSelected = () => {
      if (!selectedRowKeys.value.length) {
        message.warning('请先勾选要刮削的条目')
        return
      }
      if (selectedRowKeys.value.length > 500) {
        message.warning(`单次最多刮削 500 条，当前已选 ${selectedRowKeys.value.length} 条`)
        return
      }
      itemEnrichJob.run()
      clearSelection()
    }'''
new='''    const handleEnrichSelected = () => {
      const ids = selectedRowKeys.value
      if (!ids.length || !assertBatchLimit(ids, 500, '刮削')) return
      itemEnrichJob.run()
      clearSelection()
    }'''
assert old in s; s=s.replace(old,new,1)
old='''      <div class="admin-share-items-batch-bar">
        {selectedRowKeys.value.length > 0 && (
          <span class="admin-share-items-batch-bar__selection">
            <span class="admin-share-items-batch-bar__count">已选 {selectedRowKeys.value.length} 条</span>
            <Button type="primary" disabled={itemEnrichJob.active.value} onClick={handleEnrichSelected}>
              TMDB 刮削
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}
      </div>'''
new='''      <div class="admin-share-items-batch-bar">
        {selectedRowKeys.value.length > 0 && (
          <BatchSelection count={selectedRowKeys.value.length} onClear={clearSelection}>
            <Button type="primary" disabled={itemEnrichJob.active.value} onClick={handleEnrichSelected}>
              TMDB 刮削
            </Button>
          </BatchSelection>
        )}
      </div>'''
assert old in s; s=s.replace(old,new,1)
s=s.replace("import { useShareAsyncJob } from '@/composables/useShareAsyncJob'",
"import { useShareAsyncJob } from '@/composables/useShareAsyncJob'\nimport { useRowSelection } from '@/composables/useRowSelection'\nimport { assertBatchLimit } from '@/composables/useConfirmAction'\nimport BatchSelection from '../components/BatchSelection'",1)
save(p,s); print('items ok')

p='items/index.scss'; s=load(p)
old='''
// 多选批量操作条（TMDB 刮削）
.admin-share-items-batch-bar {
  display: flex;
  align-items: center;
  min-height: 32px;

  &__selection {
    display: flex;
    align-items: center;
    gap: calc(var(--ice-spacing, 8px) * 1.5);
  }

  &__count {
    font-size: 13px;
    color: var(--ice-color-text-secondary, rgba(0, 0, 0, 0.45));
  }
}
'''
assert old in s; s=s.replace(old,'\n// 选中徽章样式已收敛到 components/BatchSelection（admin-share-batch-selection）\n',1)
save(p,s); print('items scss ok')

# ============ report ============
p='report/index.tsx'; s=load(p)
old='''    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }
    const makeRowSelection = () => ({
      selectedRowKeys: selectedRowKeys.value,
      onChange: (keys: (string | number)[]) => {
        selectedRowKeys.value = keys.map(String)
      }
    })'''
new='''    const { selectedRowKeys, makeRowSelection, clearSelection } = useRowSelection()'''
assert old in s; s=s.replace(old,new,1)
old='''        {selectedRowKeys.value.length > 0 && (
          <span class="share-report-batch-bar__selection">
            <span class="share-report-batch-bar__count">已选 {selectedRowKeys.value.length} 条</span>
            <Button type="primary" onClick={() => openBatchHandleModal(1)}>
              批量已处理
            </Button>
            <Button onClick={() => openBatchHandleModal(2)}>
              批量忽略
            </Button>
            <Button type="text" onClick={clearSelection}>
              取消选择
            </Button>
          </span>
        )}'''
new='''        {selectedRowKeys.value.length > 0 && (
          <BatchSelection count={selectedRowKeys.value.length} onClear={clearSelection}>
            <Button type="primary" onClick={() => openBatchHandleModal(1)}>
              批量已处理
            </Button>
            <Button onClick={() => openBatchHandleModal(2)}>
              批量忽略
            </Button>
          </BatchSelection>
        )}'''
assert old in s; s=s.replace(old,new,1)
s=s.replace("import { REPORT_STATUS_LABEL, REPORT_STATUS_TAG_CONFIG, REPORT_STATUS_TAG_OPTIONS } from '@/constants/share'",
"import { useRowSelection } from '@/composables/useRowSelection'\nimport BatchSelection from '../components/BatchSelection'\nimport { REPORT_STATUS_LABEL, REPORT_STATUS_TAG_CONFIG, REPORT_STATUS_TAG_OPTIONS } from '@/constants/share'",1)
save(p,s); print('report ok')

p='report/index.scss'; s=load(p)
old='''.share-report-batch-bar__selection {
  display: inline-flex;
  align-items: center;
  gap: var(--ice-spacing-sm);
  padding: 2px var(--ice-spacing-sm);
  border-radius: var(--radius-md);
  background: var(--ice-color-primary-01);
  // 移动端不换行会被表格 overflow 裁掉尾部按钮（同资源列表 2026-10-09 移动端审查教训）
  flex-wrap: wrap;

  @media (max-width: 768px) {
    > .ice-btn {
      flex: 1 1 auto;
    }
  }
}

.share-report-batch-bar__count {
  color: var(--ice-color-primary);
  font-size: 13px;
  font-weight: 500;
  white-space: nowrap;
}

'''
assert old in s; s=s.replace(old,'// 选中徽章样式已收敛到 components/BatchSelection（admin-share-batch-selection）\n',1)
save(p,s); print('report scss ok')

# ============ review ============
p='review/index.tsx'; s=load(p)
old='''    const selectedRowKeys = ref<string[]>([])
    const clearSelection = () => {
      selectedRowKeys.value = []
    }'''
new='''    const { selectedRowKeys, clearSelection } = useRowSelection()'''
assert old in s; s=s.replace(old,new,1)
old='''            {count > 0 && (
              <span class="admin-share-review-batch-bar__selection">
                <span class="admin-share-review-batch-bar__count">已选 {count} 条</span>
                {conf.canRecheck && (
                  <Button loading={recheckJob.active.value} onClick={handleRecheckSelected}>
                    复检选中
                  </Button>
                )}
                {conf.canHardDelete && (
                  <Button type="primary" danger onClick={handleHardDeleteSelected}>
                    批量硬删
                  </Button>
                )}
                <Button type="text" onClick={clearSelection}>
                  取消选择
                </Button>
              </span>
            )}'''
new='''            {count > 0 && (
              <BatchSelection count={count} onClear={clearSelection}>
                {conf.canRecheck && (
                  <Button loading={recheckJob.active.value} onClick={handleRecheckSelected}>
                    复检选中
                  </Button>
                )}
                {conf.canHardDelete && (
                  <Button type="primary" danger onClick={handleHardDeleteSelected}>
                    批量硬删
                  </Button>
                )}
              </BatchSelection>
            )}'''
assert old in s; s=s.replace(old,new,1)
s=s.replace("import { useShareAsyncJob } from '@/composables/useShareAsyncJob'",
"import { useShareAsyncJob } from '@/composables/useShareAsyncJob'\nimport { useRowSelection } from '@/composables/useRowSelection'\nimport BatchSelection from '../components/BatchSelection'",1)
save(p,s); print('review ok')

p='review/index.scss'; s=load(p)
old='''// ========== 批量操作栏 ==========
.admin-share-review-batch-bar {
  display: flex;
  min-height: 32px;

  &__selection {
    display: flex;
    align-items: center;
    gap: var(--ice-spacing-xs, 8px);
  }

  &__count {
    font-size: 13px;
    color: var(--ice-color-text-secondary, rgba(0, 0, 0, 0.55));
  }
}'''
assert old in s
s=s.replace(old,'''// ========== 批量操作栏（选中徽章样式已收敛到 components/BatchSelection） ==========
.admin-share-review-batch-bar {
  display: flex;
  min-height: 32px;
}''',1)
save(p,s); print('review scss ok')
