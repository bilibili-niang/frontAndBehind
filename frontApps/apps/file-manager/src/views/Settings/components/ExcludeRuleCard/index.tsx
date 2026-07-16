import { defineComponent, type PropType } from 'vue'
import { Button, Tag, Switch, Empty } from '@pkg/ui'
import type { LocalExcludeRule } from '@/types/settings'

/**
 * 排除规则卡片（本地数据模式）
 * 区别于 components/ExcludeRuleTable 的 API 请求模式，
 * 本组件接收本地 rules 数组 + 回调，由父组件负责数据加载
 */
export default defineComponent({
  name: 'ExcludeRuleCard',
  props: {
    rules: {
      type: Array as PropType<LocalExcludeRule[]>,
      required: true
    },
    maxDisplay: {
      type: Number,
      default: 10
    },
    onAdd: {
      type: Function as PropType<() => void>,
      required: true
    },
    onToggleEnabled: {
      type: Function as PropType<(rule: LocalExcludeRule, enabled: boolean) => void>,
      required: true
    },
    onDelete: {
      type: Function as PropType<(id: number) => void>,
      required: true
    }
  },
  setup(props) {
    return () => {
      const displayRules = props.rules.slice(0, props.maxDisplay)
      return (
        <div class="exclude-rule-card">
          <div class="exclude-rule-card-header">
            <span class="exclude-rule-card-title">索引排除规则</span>
            <Button type="primary" size="small" onClick={props.onAdd}>
              新增规则
            </Button>
          </div>
          <p class="exclude-rule-card-desc">
            支持普通字符串匹配或正则表达式。目录规则匹配目录名，路径模式匹配完整路径。
          </p>
          {displayRules.length === 0 ? (
            <Empty description="暂无排除规则" />
          ) : (
            <ul class="exclude-rule-card-list">
              {displayRules.map((rule) => (
                <li key={rule.id} class="exclude-rule-card-item">
                  <div class="exclude-rule-card-item-main">
                    <Switch
                      checked={!!rule.is_enabled}
                      onChange={(checked: boolean) => props.onToggleEnabled(rule, checked)}
                      size="small"
                    />
                    <Tag color={rule.rule_type === 'directory' ? 'blue' : 'default'}>
                      {rule.rule_type === 'directory' ? '目录' : '路径模式'}
                    </Tag>
                    <Tag color={rule.is_regex ? 'orange' : 'green'}>
                      {rule.is_regex ? '正则' : '普通'}
                    </Tag>
                    <span class="exclude-rule-card-item-pattern">{rule.pattern}</span>
                    {rule.description && (
                      <span class="exclude-rule-card-item-desc">— {rule.description}</span>
                    )}
                  </div>
                  <Button
                    type="text"
                    danger
                    size="small"
                    onClick={() => props.onDelete(rule.id)}
                  >
                    删除
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )
    }
  }
})