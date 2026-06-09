import { defineComponent, computed } from 'vue'
import { Card, Button, Tag } from '@pkg/ui'
import useModal from '@pkg/core/src/hooks/useModal'
import { createExcludeRuleTable, type ExcludeRule } from '@/components/ExcludeRuleTable'
import './index.scss'

/**
 * 索引排除规则卡片组件属性接口
 * @interface ExcludeRuleCardProps
 */
interface ExcludeRuleCardProps {
  /** 排除规则列表 */
  rules: ExcludeRule[]
  /** 卡片默认展示的最大规则数量，超过则显示"查看详情"按钮 */
  maxDisplay?: number
  /** 点击新增规则按钮的回调函数 */
  onAdd?: () => void
  /** 切换规则启用状态的回调函数 */
  onToggleEnabled?: (rule: ExcludeRule, enabled: boolean) => void
  /** 删除规则的回调函数 */
  onDelete?: (id: number) => void
}

/**
 * 索引排除规则卡片组件
 *
 * 功能说明：
 * - 以卡片形式展示索引排除规则列表（标签形式）
 * - 默认最多展示10条规则，超出显示"查看详情"按钮
 * - 点击"查看详情"通过 useModal 打开全屏弹窗
 * - 弹窗内使用 createExcludeRuleTable（基于 useSearchTable）展示完整表格，含搜索、分页、增删改操作
 *
 * 使用示例：
 * ```tsx
 * <ExcludeRuleCard
 *   rules={excludeRules}
 *   maxDisplay={10}
 *   onAdd={openAddDialog}
 *   onToggleEnabled={handleToggleEnabled}
 *   onDelete={handleDeleteRule}
 * />
 * ```
 *
 * @component
 */
export default defineComponent({
  name: 'ExcludeRuleCard',
  props: {
    /** 排除规则列表 */
    rules: {
      type: Array as () => ExcludeRule[],
      required: true
    },
    /** 卡片默认展示的最大规则数量 */
    maxDisplay: {
      type: Number,
      default: 10
    },
    /** 点击新增规则按钮的回调函数 */
    onAdd: Function as () => (() => void),
    /** 切换规则启用状态的回调函数 */
    onToggleEnabled: Function as () => ((rule: ExcludeRule, enabled: boolean) => void),
    /** 删除规则的回调函数 */
    onDelete: Function as () => ((id: number) => void)
  },
  setup(props: ExcludeRuleCardProps) {
    /**
     * 计算属性：卡片中展示的规则列表（截取前maxDisplay条）
     * @returns {ExcludeRule[]} 截取后的规则列表
     */
    const displayRules = computed(() => {
      return props.rules.slice(0, props.maxDisplay)
    })

    /**
     * 获取规则类型的显示标签
     * @param {string} ruleType - 规则类型（directory/path_pattern）
     * @returns {string} 显示标签（目录/路径模式）
     */
    const getRuleTypeLabel = (ruleType: string) => {
      return ruleType === 'directory' ? '目录' : '路径模式'
    }

    /**
     * 获取规则类型的标签颜色
     * @param {string} ruleType - 规则类型
     * @returns {string} 标签颜色（blue/default）
     */
    const getRuleTypeColor = (ruleType: string) => {
      return ruleType === 'directory' ? 'blue' : 'default'
    }

    /**
     * 获取匹配方式的显示标签
     * @param {boolean} isRegex - 是否为正则匹配
     * @returns {string} 显示标签（正则/普通）
     */
    const getMatchTypeLabel = (isRegex: boolean) => {
      return isRegex ? '正则' : '普通'
    }

    /**
     * 获取匹配方式的标签颜色
     * @param {boolean} isRegex - 是否为正则匹配
     * @returns {string} 标签颜色（orange/green）
     */
    const getMatchTypeColor = (isRegex: boolean) => {
      return isRegex ? 'orange' : 'green'
    }

    /**
     * 打开全屏详情弹窗
     * 使用 useModal Hook 创建全屏弹窗，内容为 createExcludeRuleTable 生成的完整搜索表格
     * 表格自带搜索过滤、分页、新增按钮、启用开关、删除操作
     */
    const openModal = () => {
      const { Table } = createExcludeRuleTable({
        data: () => props.rules,
        onToggleEnabled: (rule, enabled) => props.onToggleEnabled?.(rule, enabled),
        onDelete: (id) => props.onDelete?.(id),
        onAdd: props.onAdd
      })

      useModal({
        title: null,
        fullScreen: true,
        footer: null,
        closable: true,
        maskClosable: true,
        content: <Table />
      })
    }

    return {
      displayRules,
      getRuleTypeLabel,
      getRuleTypeColor,
      getMatchTypeLabel,
      getMatchTypeColor,
      openModal
    }
  },
  render() {
    const {
      displayRules,
      rules,
      getRuleTypeLabel,
      getRuleTypeColor,
      getMatchTypeLabel,
      getMatchTypeColor
    } = this

    return (
      <Card
        class="exclude-rule-card"
        bordered={false}
        title={
          <div class="exclude-rule-card-header">
            <span class="exclude-rule-card-title">索引排除规则</span>
            {rules.length > 0 && (
              <Button size="small" onClick={this.openModal}>
                查看详情 ({rules.length} 条)
              </Button>
            )}
          </div>
        }
      >
        <div class="exclude-rule-content">
          {displayRules.length === 0 ? (
            <div class="exclude-rule-empty">暂无排除规则</div>
          ) : (
            <div class="exclude-rule-grid">
              {displayRules.map((rule) => (
                <div key={rule.id} class="exclude-rule-tag-wrapper">
                  <div class="exclude-rule-tag">
                    <Tag color={getRuleTypeColor(rule.rule_type)} size="small">
                      {getRuleTypeLabel(rule.rule_type)}
                    </Tag>
                    <span class="exclude-rule-pattern" title={rule.pattern}>
                      {rule.pattern}
                    </span>
                    <Tag color={getMatchTypeColor(rule.is_regex)} size="small">
                      {getMatchTypeLabel(rule.is_regex)}
                    </Tag>
                  </div>
                  {rule.description && (
                    <div class="exclude-rule-desc">{rule.description}</div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </Card>
    )
  }
})
