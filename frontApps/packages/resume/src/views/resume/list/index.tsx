import {computed, defineComponent, ref} from 'vue'
import {useSearchTable} from '@pkg/core'
import {Button, Image} from '@pkg/ui'
import {useRouter} from 'vue-router'
import type {RouteMeta} from '@/router/routeMeta'

export default defineComponent({
  setup() {
    const router = useRouter()
    const unionKeys = ref<string[]>([])
    
    const baseColumns = [
      {dataIndex: 'id', title: 'ID', width: 100},
      {
        dataIndex: 'title',
        title: '标题',
        width: 200
      },
      {
        dataIndex: 'img',
        title: '封面',
        width: 120,
        customRender: ({text}: any) => (text ?
          <Image src={text} width={60}/> : '-')
      },
      {
        dataIndex: 'createdAt',
        title: '创建时间',
        width: 180
      }
    ]
    
    const columns = computed(() => [
      ...baseColumns,
      ...unionKeys.value.map((k) => ({
        dataIndex: `data.${k}`,
        title: k,
        width: 180,
        customRender: ({record}: any) => {
          const v = record?.data?.[k]
          return typeof v === 'object' ? JSON.stringify(v) : (v ?? '-')
        }
      }))
    ])
    
    const {Table} = useSearchTable({
      requestURL: '/api/resume/list',
      title: '简历列表',
      toolbar: (
        <div>
          <Button
            type="primary"
            onClick={() => router.push('/resume/create')}>新建</Button>
        </div>
      ),
      table: computed(() => ({columns: columns.value}))
    })
    
    return () => <Table/>
  }
})

export const routeMeta: RouteMeta = {
  // 是否隐藏侧边菜单
  hideInMenu: true
}
