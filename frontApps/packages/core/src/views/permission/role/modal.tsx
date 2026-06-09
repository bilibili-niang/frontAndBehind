import { useCrud } from '../../../../lib'
import type { CreateRoleData } from '../../../api/permission'

const { onCreate, onUpdate } = useCrud<CreateRoleData>({
  title: '角色',
  createTitle: '添加角色',
  updateTitle: '编辑角色',
  defaultValue() {
    return {
      name: '',
      displayName: '',
      description: '',
      status: 1,
      isDefault: false
    }
  },
  retrieve(value) {
    return {
      ...value
    }
  },
  schema: (type) => {
    const isCreate = type === 'create'
    return {
      type: 'object',
      properties: {
        name: {
          title: '角色名称',
          type: 'string',
          required: true,
          config: {
            placeholder: '请输入角色名称，如：admin',
            disabled: !isCreate
          }
        },
        displayName: {
          title: '显示名称',
          type: 'string',
          required: true,
          config: {
            placeholder: isCreate ? '请输入显示名称，如：管理员' : '请输入显示名称'
          }
        },
        description: {
          title: '描述',
          type: 'string',
          widget: 'textarea',
          config: {
            placeholder: '请输入角色描述',
            rows: 3
          }
        },
        status: {
          title: '状态',
          type: 'boolean',
          default: true,
          widget: 'switch',
          config: {
            numberMode: true
          }
        },
        isDefault: {
          title: '默认角色',
          type: 'boolean',
          default: false,
          widget: 'switch'
        }
      },
      required: isCreate ? ['name', 'displayName'] : ['displayName']
    }
  }
})

export { onCreate, onUpdate }