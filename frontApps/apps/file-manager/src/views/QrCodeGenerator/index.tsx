import {defineComponent} from 'vue'
import {
  QrcodeOutlined,
  CopyOutlined,
  DeleteOutlined,
  ReloadOutlined,
  DownloadOutlined,
  HistoryOutlined
} from '@ant-design/icons-vue'
import {
  Button,
  Input
} from '@pkg/ui'
import {
  useQrCodeGenerator
} from '@/composables/useQrCodeGenerator'
import type {QrCodeHistoryItem} from './types'
import './index.scss'

/**
 * 二维码生成器页面组件
 */
export default defineComponent({
  name: 'QrCodeGenerator',
  setup() {
    const {
      baseUrl,
      qrSize,
      errorCorrectionLevel,
      appendTime,
      qrDataUrl,
      generatedUrl,
      isLoading,
      errorMessage,
      history,
      showClearDialog,
      downloadQrCode,
      copyUrl,
      loadFromHistory,
      deleteHistoryItem,
      confirmClear,
      copyHistoryUrl,
      formatHistoryTime,
      handleManualGenerate
    } = useQrCodeGenerator()
    
    /**
     * 渲染配置表单区域
     */
    function renderConfigForm() {
      return (
        <a-form layout="vertical">
          <a-form-item label="基础链接">
            <Input
              value={baseUrl.value}
              onChange={(e: Event) => {
                baseUrl.value = (e.target as HTMLInputElement).value
              }}
              placeholder="http://172.19.102.166:8000/#/indexApp"
              autocomplete="url"
            />
          </a-form-item>
          
          <a-form-item>
            <a-switch
              checked={appendTime.value}
              onUpdate:checked={(val: boolean) => {
                appendTime.value = val
              }}
            />
            <span class="ml-2">拼接时间参数</span>
          </a-form-item>
          
          <a-row gutter={8}>
            <a-col span={12}>
              <a-form-item label="二维码大小(px)">
                <a-input-number
                  value={qrSize.value}
                  onUpdate:value={(val: number) => {
                    qrSize.value = val
                  }}
                  min={100}
                  max={1000}
                  class="w-full"
                />
              </a-form-item>
            </a-col>
            <a-col span={12}>
              <a-form-item label="纠错级别">
                <a-select
                  value={errorCorrectionLevel.value}
                  onUpdate:value={(val: string) => {
                    errorCorrectionLevel.value = val
                  }}
                >
                  <a-select-option value="L">低
                    (L)
                  </a-select-option>
                  <a-select-option value="M">中
                    (M)
                  </a-select-option>
                  <a-select-option value="Q">高
                    (Q)
                  </a-select-option>
                  <a-select-option value="H">最高
                    (H)
                  </a-select-option>
                </a-select>
              </a-form-item>
            </a-col>
          </a-row>
        </a-form>
      )
    }
    
    /**
     * 渲染二维码预览区域
     */
    function renderQrPreview() {
      return (
        <div class="qr-preview">
          {qrDataUrl.value ? (
            <div class="qr-preview__container">
              <img
                src={qrDataUrl.value}
                width={qrSize.value}
                height={qrSize.value}
                alt="二维码"
                class="qr-preview__image"
              />
            </div>
          ) : (
            <div class="qr-preview__placeholder">
              <QrcodeOutlined
                class="preview-icon"/>
              <p
                class="qr-preview__text">点击生成按钮创建二维码</p>
            </div>
          )}
        </div>
      )
    }
    
    /**
     * 渲染生成的URL显示区域
     */
    function renderGeneratedUrl() {
      if (!generatedUrl.value) return null
      
      return (
        <div class="qr-url">
          <Input
            value={generatedUrl.value}
            disabled
            class="generated-url-input"
            autocomplete="off"
          />
          <Button type="primary"
                  onClick={copyUrl}>
            复制
          </Button>
        </div>
      )
    }
    
    /**
     * 渲染错误提示
     */
    function renderErrorAlert() {
      if (!errorMessage.value) return null
      
      return (
        <a-alert
          type="error"
          show-icon
          closable
          class="mt-2"
          message={errorMessage.value}
          onClose={() => {
            errorMessage.value = ''
          }}
        />
      )
    }
    
    /**
     * 渲染操作按钮区域
     */
    function renderActionButtons() {
      return (
        <a-space class="mt-3">
          <Button
            type="primary"
            loading={isLoading.value}
            onClick={handleManualGenerate}
          >
            <ReloadOutlined/>
            生成二维码
          </Button>
          <Button
            disabled={!qrDataUrl.value}
            onClick={downloadQrCode}>
            <DownloadOutlined/>
            下载二维码
          </Button>
        </a-space>
      )
    }
    
    /**
     * 渲染历史记录标题
     */
    function renderHistoryTitle() {
      return (
        <div class="history-title">
          <span>生成历史</span>
          {history.value.length > 0 && (
            <Button
              danger
              size="small"
              onClick={() => {
                showClearDialog.value = true
              }}
            >
              <DeleteOutlined/>
            </Button>
          )}
        </div>
      )
    }
    
    /**
     * 渲染历史记录列表项
     */
    function renderHistoryItem(item: QrCodeHistoryItem) {
      return (
        <a-list-item
          v-slots={{
            actions: () => (
              <>
                <Button
                  type="text"
                  size="small"
                  onClick={() => copyHistoryUrl(item.generated_url)}
                >
                  <CopyOutlined/>
                </Button>
                <Button
                  type="text"
                  size="small"
                  onClick={() => loadFromHistory(item)}
                >
                  <ReloadOutlined/>
                </Button>
                <Button
                  type="text"
                  danger
                  size="small"
                  onClick={() => deleteHistoryItem(item.id)}
                >
                  <DeleteOutlined/>
                </Button>
              </>
            )
          }}
        >
          <div class="history-content">
            <div
              class="history-time">{formatHistoryTime(item.created_at)}</div>
            <div class="history-url"
                 title={item.generated_url}>
              {item.generated_url}
            </div>
          </div>
        </a-list-item>
      )
    }
    
    /**
     * 渲染历史记录区域
     */
    function renderHistory() {
      return (
        <a-card
          class="history-card"
          title={renderHistoryTitle()}
          bodyStyle={{
            height: '100%',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          {history.value.length === 0 ? (
            <div class="history-empty">
              <HistoryOutlined
                class="history-empty-icon"/>
              <p
                class="history-empty-text">暂无生成历史</p>
            </div>
          ) : (
            <a-list
              data-source={history.value}
              class="history-list"
              v-slots={{
                renderItem: ({item}: {
                  item: QrCodeHistoryItem
                }) => renderHistoryItem(item)
              }}
            />
          )}
        </a-card>
      )
    }
    
    /**
     * 渲染清空确认对话框
     */
    function renderClearDialog() {
      return (
        <a-modal
          open={showClearDialog.value}
          title="确认清空"
          footer={null}
          onCancel={() => {
            showClearDialog.value = false
          }}
        >
          <p>确定要清空所有生成历史吗？此操作无法撤销。</p>
          <div class="dialog-footer">
            <Button onClick={() => {
              showClearDialog.value = false
            }}>
              取消
            </Button>
            <Button danger type="primary"
                    onClick={confirmClear}>
              清空
            </Button>
          </div>
        </a-modal>
      )
    }
    
    return () => (
      <div class="qr-code-generator">
        <a-row gutter={[16, 16]}>
          {/* 左侧：配置和预览 */}
          <a-col xs={24} md={12} lg={10}>
            <a-card class="qr-card">
              {renderConfigForm()}
              {renderQrPreview()}
              {renderGeneratedUrl()}
              {renderErrorAlert()}
            </a-card>
            {renderActionButtons()}
          </a-col>
          
          {/* 右侧：历史记录 */}
          <a-col xs={24} md={12} lg={14} class="col-right">
            {renderHistory()}
          </a-col>
        </a-row>
        {renderClearDialog()}
      </div>
    )
  }
})
