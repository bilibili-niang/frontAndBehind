/**
 * 定时任务表单弹层（新建 / 编辑）
 *
 * - 通用调度字段：名称/类型/调度规则（cron | interval | once）/随机延迟/启用
 * - 任务配置：按所选类型的 configSchema 动态渲染（string/number/boolean/select/textarea）
 * 来源：.docs/08-26/定时任务系统需求实现文档.md §7.3
 */
import { defineComponent, reactive, type PropType } from 'vue'
import { Button, Input, InputNumber, Select, Switch, message } from '@pkg/ui'
import { useModal } from '@pkg/core'
import {
  createCronJob,
  updateCronJob,
  type CronJob,
  type JobType,
  type ConfigField
} from '@/api/cron'

const SCHEDULE_TYPE_OPTIONS = [
  { value: 'cron', label: 'Cron 表达式' },
  { value: 'interval', label: '固定间隔' },
  { value: 'once', label: '单次执行' }
]

const INTERVAL_UNIT_OPTIONS = [
  { value: 'minute', label: '分钟' },
  { value: 'hour', label: '小时' },
  { value: 'day', label: '天' }
]

export default defineComponent({
  name: 'CronJobForm',
  props: {
    job: { type: Object as () => CronJob | null, default: null },
    jobTypes: { type: Array as () => JobType[], default: () => [] },
    onClose: { type: Function as PropType<(changed?: boolean) => void>, required: true }
  },
  setup(props) {
    const editing = !!props.job
    const state = reactive({
      name: props.job?.name || '',
      description: props.job?.description || '',
      type: props.job?.type || (props.jobTypes[0]?.type ?? ''),
      scheduleType: props.job?.scheduleType || 'cron',
      schedule: props.job?.schedule || '',
      intervalValue: props.job?.intervalValue ?? 30,
      intervalUnit: props.job?.intervalUnit || 'minute',
      randomDelayMin: props.job?.randomDelayMin ?? 0,
      randomDelayMax: props.job?.randomDelayMax ?? 0,
      enabled: props.job?.enabled ?? true,
      config: { ...(props.job?.config || {}) } as Record<string, any>,
      submitting: false
    })

    /** 切换任务类型时，config 重置为新类型的默认值 */
    const handleTypeChange = (type: string) => {
      state.type = type
      const jobType = props.jobTypes.find(t => t.type === type)
      const defaults: Record<string, any> = {}
      jobType?.configSchema.fields.forEach(field => {
        if (field.default !== undefined) defaults[field.key] = field.default
      })
      state.config = defaults
    }

    const currentJobType = () => props.jobTypes.find(t => t.type === state.type)

    const validate = (): string | null => {
      if (!state.name.trim()) return '请填写任务名称'
      if (!state.type) return '请选择任务类型'
      if (state.scheduleType === 'cron' && !state.schedule.trim()) return '请填写 Cron 表达式（如 0 */4 * * *）'
      if (state.scheduleType === 'interval' && (!state.intervalValue || state.intervalValue < 1)) return '请填写有效的间隔值'
      if (state.scheduleType === 'once' && !state.schedule.trim()) return '请填写执行时间（ISO 格式，如 2026-08-27T10:00:00）'
      const schema = currentJobType()?.configSchema
      if (schema) {
        for (const field of schema.fields) {
          const value = state.config[field.key]
          if (field.required && (value === undefined || value === null || value === '')) {
            return `请填写「${field.label}」`
          }
        }
      }
      return null
    }

    const handleSubmit = async () => {
      const invalid = validate()
      if (invalid) {
        message.warning(invalid)
        return
      }

      const payload: any = {
        name: state.name.trim(),
        description: state.description.trim() || undefined,
        scheduleType: state.scheduleType,
        schedule: state.scheduleType === 'interval' ? undefined : state.schedule.trim(),
        intervalValue: state.scheduleType === 'interval' ? state.intervalValue : undefined,
        intervalUnit: state.scheduleType === 'interval' ? state.intervalUnit : undefined,
        randomDelayMin: state.randomDelayMin || 0,
        randomDelayMax: state.randomDelayMax || 0,
        config: state.config,
        enabled: state.enabled
      }

      state.submitting = true
      try {
        if (editing && props.job) {
          await updateCronJob(props.job.id, payload)
        } else {
          await createCronJob({ ...payload, type: state.type })
        }
        modal?.close?.()
        props.onClose?.(true)
      } catch (e: any) {
        message.error(e?.message || '保存失败')
      } finally {
        state.submitting = false
      }
    }

    /** 按类型 configSchema 动态渲染任务配置字段 */
    const renderConfigFields = () => {
      const jobType = currentJobType()
      if (!jobType) return null
      return jobType.configSchema.fields.map((field: ConfigField) => (
        <div class="cron-job-form__field" key={field.key}>
          <label class="cron-job-form__label">
            {field.label}
            {field.required ? <span class="cron-job-form__required">*</span> : null}
          </label>
          {renderConfigField(field)}
        </div>
      ))
    }

    const renderConfigField = (field: ConfigField) => {
      const value = state.config[field.key]
      switch (field.type) {
        case 'number':
          return (
            <InputNumber
              class="cron-job-form__control"
              value={value ?? field.default}
              min={field.min}
              max={field.max}
              placeholder={field.placeholder}
              onUpdate:value={(v: any) => { state.config[field.key] = v }}
            />
          )
        case 'boolean':
          return (
            <Switch
              class="cron-job-form__control"
              checked={value ?? field.default ?? false}
              onUpdate:checked={(v: any) => { state.config[field.key] = v }}
            />
          )
        case 'select':
          return (
            <Select
              class="cron-job-form__control"
              v-model={state.config[field.key]}
              mode={field.multiple ? 'multiple' : undefined}
              options={field.options || []}
              placeholder={field.placeholder || '请选择'}
              allowClear
            />
          )
        case 'textarea':
          return (
            <Input
              class="cron-job-form__control"
              type="textarea"
              rows={3}
              modelValue={value ?? ''}
              placeholder={field.placeholder}
              onUpdate:modelValue={(v: any) => { state.config[field.key] = v }}
            />
          )
        default:
          return (
            <Input
              class="cron-job-form__control"
              modelValue={value ?? ''}
              placeholder={field.placeholder}
              onUpdate:modelValue={(v: any) => { state.config[field.key] = v }}
            />
          )
      }
    }

    let modal: { close?: () => void } | null = null
    modal = useModal({
      title: editing ? '编辑定时任务' : '新建定时任务',
      width: 620,
      rootClassName: 'cron-job-form-modal',
      afterClose: () => props.onClose?.(false),
      content: () => (
        <div class="cron-job-form">
          <div class="cron-job-form__field">
            <label class="cron-job-form__label">
              任务名称<span class="cron-job-form__required">*</span>
            </label>
            <Input
              class="cron-job-form__control"
              modelValue={state.name}
              placeholder="如：网盘资源爬取"
              onUpdate:modelValue={(v: string) => { state.name = v }}
            />
          </div>

          {!editing && (
            <div class="cron-job-form__field">
              <label class="cron-job-form__label">
                任务类型<span class="cron-job-form__required">*</span>
              </label>
              <Select
                class="cron-job-form__control"
                v-model={state.type}
                options={props.jobTypes.map(t => ({ value: t.type, label: `${t.name}（${t.type}）` }))}
                onChange={handleTypeChange}
              />
            </div>
          )}

          <div class="cron-job-form__field">
            <label class="cron-job-form__label">任务描述</label>
            <Input
              class="cron-job-form__control"
              modelValue={state.description}
              placeholder="可选"
              onUpdate:modelValue={(v: string) => { state.description = v }}
            />
          </div>

          <div class="cron-job-form__row">
            <div class="cron-job-form__field">
              <label class="cron-job-form__label">调度类型</label>
              <Select
                class="cron-job-form__control"
                v-model={state.scheduleType}
                options={SCHEDULE_TYPE_OPTIONS}
              />
            </div>

            {state.scheduleType === 'interval' ? (
              <div class="cron-job-form__row cron-job-form__row--interval">
                <div class="cron-job-form__field">
                  <label class="cron-job-form__label">间隔值</label>
                  <InputNumber
                    class="cron-job-form__control"
                    v-model={state.intervalValue}
                    min={1}
                  />
                </div>
                <div class="cron-job-form__field">
                  <label class="cron-job-form__label">单位</label>
                  <Select
                    class="cron-job-form__control"
                    v-model={state.intervalUnit}
                    options={INTERVAL_UNIT_OPTIONS}
                  />
                </div>
              </div>
            ) : (
              <div class="cron-job-form__field">
                <label class="cron-job-form__label">
                  {state.scheduleType === 'cron' ? 'Cron 表达式' : '执行时间'}
                  <span class="cron-job-form__required">*</span>
                </label>
                <Input
                  class="cron-job-form__control"
                  modelValue={state.schedule}
                  placeholder={state.scheduleType === 'cron' ? '如：0 */4 * * *' : '如：2026-08-27T10:00:00'}
                  onUpdate:modelValue={(v: string) => { state.schedule = v }}
                />
              </div>
            )}
          </div>

          <div class="cron-job-form__row">
            <div class="cron-job-form__field">
              <label class="cron-job-form__label">随机延迟下限（分钟）</label>
              <InputNumber
                class="cron-job-form__control"
                v-model={state.randomDelayMin}
                min={0}
              />
            </div>
            <div class="cron-job-form__field">
              <label class="cron-job-form__label">随机延迟上限（分钟）</label>
              <InputNumber
                class="cron-job-form__control"
                v-model={state.randomDelayMax}
                min={0}
              />
            </div>
          </div>

          <div class="cron-job-form__divider">
            <span>任务配置（{currentJobType()?.name || state.type}）</span>
          </div>

          {renderConfigFields()}

          <div class="cron-job-form__field cron-job-form__field--switch">
            <label class="cron-job-form__label">创建后立即启用</label>
            <Switch
              checked={state.enabled}
              onUpdate:checked={(v: any) => { state.enabled = v }}
            />
          </div>
        </div>
      ),
      actions: () => (
        <div class="cron-job-form__actions">
          <Button onClick={() => modal?.close?.()}>取消</Button>
          <Button type="primary" loading={state.submitting} onClick={handleSubmit}>
            保存
          </Button>
        </div>
      )
    })

    return () => null
  }
})
