/**
 * ShareResourceActions - 分享资源管理员操作按钮组（业务通用组件）
 *
 * 面向单个分享资源的全部管理操作，封装为一个按钮组，任意展示单个资源的场景
 * （C 端详情页 / 后台列表操作列 / 详情弹窗）都可直接接入：
 *   - 仅管理员可见（非 admin 渲染 null，接口侧另有 roleMust 兜底）
 *   - 异步任务（链接检测 / TMDB 刮削）内建 WS 进度与安全超时
 *   - 数据变更后通过 onChanged 通知宿主刷新
 *
 * props:
 *   - record:    ShareItem（至少含 id/status/extractCode/tmdbMeta）
 *   - onChanged: 任一操作成功后的刷新回调
 *   - navigateToWorkAfterAiReview: AI 识别完成后跳转到资源当前归属的作品页
 *     （作品页宿主传 true——识别可能改变作品分组，跳转到正确作品页；列表/详情宿主不传）
 */
import { computed, defineComponent, onBeforeUnmount, ref, type PropType, type VNode } from 'vue'
import { useRouter } from 'vue-router'
import { Button, Menu, message, Modal, Popover } from '@pkg/ui'
import { useModal, usePermissionStore } from '@pkg/core'
import { commonDelete } from '@pkg/utils'
import { realtimeClient } from '@/services/realtimeClient'
import {
  adminBatchShareStatus,
  getShareTagTypes,
  setShareTags,
  type ShareTagItem,
  type ShareTagTypeItem,
  adminLinkCheck,
  adminRefreshFileTree,
  adminRemoveShare,
  adminRestoreShare,
  adminHardDeleteShare,
  adminTmdbEnrichByIds,
  adminMetaEnrichOne,
  adminAiReviewShare,
  adminGetShareDetail,
  adminTmdbUnbind,
  type SearchableMetaSource,
  type ShareItem
} from '@/api/share'
import { SHARE_STATUS, LINK_STATUS, SHARE_MODAL_WIDTH, WS_TOPIC_PREFIX, taskEventKey } from '@/constants/share'
import { useShareAsyncJob } from '@/composables/useShareAsyncJob'
import TmdbManualMatchModal from '@/views/admin/share/list/components/TmdbManualMatchModal'
import './index.scss'

export default defineComponent({
  name: 'ShareResourceActions',
  props: {
    record: { type: Object as PropType<ShareItem>, required: true },
    onChanged: { type: Function as PropType<() => void>, default: undefined },
    navigateToWorkAfterAiReview: { type: Boolean, default: false },
    /** 硬删除入口（物理删除不可恢复）：仅单资源详情页开启；删除成功后回调 onPurged 由宿主导航 */
    enableHardDelete: { type: Boolean, default: false },
    onPurged: { type: Function as PropType<() => void>, default: undefined },
    /** 保存到网盘入口（仅夸克资源显示；宿主打开保存弹窗） */
    onQuarkSave: { type: Function as PropType<() => void>, default: undefined },
    /** 紧凑形态（表格操作列内嵌）：隐藏「管理员操作」标签条 */
    compact: { type: Boolean, default: false },
    /** dropdown 形态（表格操作列）：操作收进「更多」下拉，展开才渲染菜单——
     *  1000 行 × 全量按钮的 vdom 压力场景用（buttons 形态每行 8-10 个按钮组件） */
    mode: { type: String as PropType<'buttons' | 'dropdown'>, default: 'buttons' }
  },
  setup(props) {
    const permissionStore = usePermissionStore()
    const router = useRouter()
    const emitChanged = () => props.onChanged?.()

    // C 端接口只回线上资源，status 缺省视为 ONLINE
    const status = computed(() => props.record.status ?? SHARE_STATUS.ONLINE)
    const isOnline = computed(() => status.value === SHARE_STATUS.ONLINE)
    const isOffline = computed(() => status.value === SHARE_STATUS.OFFLINE)

    // ---- 链接检测：直接执行 ----
    const linkJob = useShareAsyncJob<{
      valid: number; invalid: number; error: number
    }, { total: number; valid: number; invalid: number; error: number }>({
      msgKey: 'share-resource-actions:link-check',
      emptyMessage: '没有待检测的链接',
      runningLabel: '链接检测中',
      start: () => adminLinkCheck({ ids: [props.record.id], limit: 1 }),
      topicPrefix: WS_TOPIC_PREFIX.linkCheck,
      estimateMsPerItem: 15_000,
      bufferMs: 30_000,
      formatProgress: (s, c, t) =>
        `链接检测中 ${c}/${t}（有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}）…`,
      formatDone: (s, t) => `检测完成：有效 ${s.valid} / 失效 ${s.invalid} / 异常 ${s.error}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- 文件树刷新：直接执行（只更新 fileTree 列，不触碰链接健康字段） ----
    const fileTreeJob = useShareAsyncJob<
      { updated: number; unchanged: number; failed: number },
      { total: number; updated: number; unchanged: number; failed: number }
    >({
      msgKey: 'share-resource-actions:file-tree-refresh',
      emptyMessage: '没有可刷新的资源',
      runningLabel: '文件树刷新中',
      start: () => adminRefreshFileTree([props.record.id]),
      topicPrefix: WS_TOPIC_PREFIX.fileTreeRefresh,
      estimateMsPerItem: 20_000,
      bufferMs: 30_000,
      formatProgress: (s, c, t) =>
        `文件树刷新中 ${c}/${t}（更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}）…`,
      formatDone: (s, t) =>
        `文件树刷新完成：更新 ${s.updated} / 无树 ${s.unchanged} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- TMDB 刮削：确认后执行（会覆盖现有元数据） ----
    const tmdbJob = useShareAsyncJob<{
      enriched: number; notFound: number; failed: number
    }, { total: number; enriched: number; notFound: number; failed: number }>({
      msgKey: 'share-resource-actions:tmdb-enrich',
      emptyMessage: '没有可匹配的记录',
      runningLabel: 'TMDB 匹配中',
      start: () => adminTmdbEnrichByIds([props.record.id]),
      topicPrefix: WS_TOPIC_PREFIX.tmdbEnrich,
      estimateMsPerItem: 20_000,
      bufferMs: 60_000,
      formatProgress: (s, c, t, step) =>
        `TMDB 匹配中 ${c}/${t}${step?.stepLabel ? `：${step.stepLabel}` : ""}（成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}）…`,
      formatDone: (s, t) => `TMDB 匹配完成：成功 ${s.enriched} / 未匹配 ${s.notFound} / 失败 ${s.failed}，共 ${t} 条`,
      onFinished: emitChanged
    })

    // ---- 上下架 / 恢复 / 删除 ----
    const doSetStatus = async (next: number) => {
      const label = next === SHARE_STATUS.OFFLINE ? '下架' : '上架'
      const res = await adminBatchShareStatus({ ids: [props.record.id], status: next })
      if (res?.isSuccess()) message.success(`已${label}`)
      emitChanged()
    }

    const setStatus = (next: number) => {
      // 下架对 C 端可见性影响大，需二次确认；上架为低风险动作直接执行
      if (next === SHARE_STATUS.OFFLINE) {
        confirmAction(
          '确认下架',
          <div class="share-resource-actions__confirm">
            下架后该资源将从资源广场隐藏，已获知的链接仍可访问。
            <br />
            <span class="share-resource-actions__confirm-warn">
              可随时通过「上架」重新发布。
            </span>
          </div>,
          '确认下架',
          () => doSetStatus(next)
        )
        return
      }
      doSetStatus(next)
    }

    const handleRestore = async () => {
      const res = await adminRestoreShare(props.record.id)
      if (res?.isSuccess()) message.success('已恢复')
      emitChanged()
    }

    const handleRemove = () => {
      commonDelete(
        { id: props.record.id, name: props.record.title || props.record.id },
        (id: string) => adminRemoveShare(id),
        emitChanged
      )
    }

    // ---- 硬删除：物理清除不可恢复（详情页管理员显式操作）。onPurged 由宿主接管后续导航
    // （资源已不存在，宿主刷新反而会打出 404）；未传时按列表语义刷新
    const handleHardDelete = () => {
      confirmAction(
        '确认硬删除',
        <div class="share-resource-actions__confirm">
          将对「{props.record.title || props.record.id}」执行<b>物理删除</b>，资源行、文件树、
          条目与标签关联一并清除，<span class="share-resource-actions__confirm-warn">不可恢复</span>。
          <br />
          被其他资源共用的条目与全局影片元数据缓存会保留，投诉记录留存审计。
        </div>,
        '彻底删除',
        async () => {
          await adminHardDeleteShare(props.record.id)
          if (props.onPurged) props.onPurged()
          else emitChanged()
        }
      )
    }

    // ---- 确认弹窗（统一走 @pkg/ui Modal.confirm，与 commonDelete/useCrud 同款） ----
    const confirmAction = (title: string, content: VNode, okText: string, onOk: () => unknown) => {
      Modal.confirm({
        title,
        content,
        okText,
        cancelText: '取消',
        // 与 commonDelete 同款高危防线：禁蒙层误关 + 焦点默认落在「取消」
        maskClosable: false,
        autoFocusButton: 'cancel',
        onOk: () => onOk()
      })
    }

    const confirmEnrich = () =>
      confirmAction(
        '重新匹配 TMDB',
        <div class="share-resource-actions__confirm">
          将重新探测该资源的网盘真实标题/文件树，并用真实标题匹配 TMDB 官方条目。
          <br />
          <span class="share-resource-actions__confirm-warn">
            注意：会覆盖现有影片元数据，已正确匹配的记录也会被重新匹配。
          </span>
        </div>,
        '开始匹配',
        tmdbJob.run
      )

    // ---- 多来源刮削：AniList / Bangumi / 豆瓣等同步刮削（标题取首条结果） ----
    const metaEnrichLoading = ref(false)
    const runMetaEnrich = async (source: Exclude<SearchableMetaSource, 'tmdb'>, label: string) => {
      metaEnrichLoading.value = true
      try {
        const res = await adminMetaEnrichOne(props.record.id, source)
        if (res?.isSuccess()) {
          message.success(`${label} 刮削完成`)
          emitChanged()
        }
      } finally {
        metaEnrichLoading.value = false
      }
    }

    /** 刮削来源清单（取值域=SearchableMetaSource；tmdb 走异步任务，其余同步取首条） */
    const META_ENRICH_SOURCES: { source: SearchableMetaSource; label: string; desc: string }[] = [
      { source: 'tmdb', label: 'TMDB', desc: '影视/动漫覆盖最全，按标题精细匹配（推荐）' },
      { source: 'anilist', label: 'AniList', desc: '动漫条目优先，按标题取首个结果' },
      { source: 'bangumi', label: 'Bangumi', desc: 'Bangumi 词条（含漫画/轻小说），需已配置反向代理' },
      { source: 'game', label: 'RAWG', desc: '游戏资源元数据库（The Last of Us 等）' },
      { source: 'douban', label: '豆瓣', desc: '中文书籍/漫画覆盖天花板，按标题取首个结果' },
      { source: 'googlebooks', label: 'Google Books', desc: '国际书籍库，按标题取首个结果' }
    ]

    /** 「刮削」入口：先选来源；TMDB 走原异步任务，其余同步刮削 */
    const openEnrichSource = () => {
      let modal: { close?: () => void } | null = null
      const pick = (source: SearchableMetaSource, label: string) => {
        modal?.close?.()
        if (source === 'tmdb') {
          confirmEnrich()
          return
        }
        confirmAction(
          `${label} 刮削`,
          <div class="share-resource-actions__confirm">
            将用资源标题在 {label} 搜索并采用首个匹配结果。
            <br />
            <span class="share-resource-actions__confirm-warn">
              注意：会覆盖现有影片元数据；自动匹配可能出错，可随时改用「手动匹配」纠正。
            </span>
          </div>,
          '开始刮削',
          () => runMetaEnrich(source, label)
        )
      }
      modal = useModal({
        title: '选择刮削来源',
        width: 420,
        content: () => (
          <div class="share-resource-actions__enrich-sources">
            {META_ENRICH_SOURCES.map((s) => (
              <button
                key={s.source}
                type="button"
                class="share-resource-actions__enrich-source"
                disabled={metaEnrichLoading.value}
                onClick={() => pick(s.source, s.label)}
              >
                <span class="share-resource-actions__enrich-source-label">{s.label}</span>
                <span class="share-resource-actions__enrich-source-desc">{s.desc}</span>
              </button>
            ))}
          </div>
        )
      })
    }

    // ---- AI 识别（2026-10-05）：定向触发 LLM 审查（GLM/StepFun 等通道，后端 env 决定）----
    // 异步任务：WS share:ai-review:<runId>:finished 汇总（识别内容类型/works 收录/证据落 aiReviewResult）
    const aiReviewing = ref(false)
    let aiReviewUnsubFinished: (() => void) | null = null
    let aiReviewUnsubProgress: (() => void) | null = null
    let aiReviewTimer: ReturnType<typeof setTimeout> | undefined

    const teardownAiReviewWs = () => {
      aiReviewUnsubFinished?.()
      aiReviewUnsubProgress?.()
      aiReviewUnsubFinished = null
      aiReviewUnsubProgress = null
      clearTimeout(aiReviewTimer)
    }

    const openAiReview = () => {
      if (aiReviewing.value) return
      aiReviewing.value = true
      const key = `share-resource-actions:ai-review:${props.record.id}`
      message.loading({ content: 'AI 识别中（LLM 后台分析内容并收录作品信息）…', key, duration: 0 })
      // 安全超时：单资源 LLM 审查正常 1-3 分钟，5 分钟兜底解除占用
      aiReviewTimer = setTimeout(() => {
        message.error({ content: 'AI 识别超时未完成，请稍后查看审查状态或重试', key })
        teardownAiReviewWs()
        aiReviewing.value = false
      }, 5 * 60 * 1000)

      adminAiReviewShare(props.record.id)
        .then((res) => {
          if (!res?.isSuccess()) {
            message.error({ content: res?.msg || 'AI 识别触发失败', key })
            teardownAiReviewWs()
            aiReviewing.value = false
            return
          }
          const runId = res.getData()?.runId
          if (!runId) {
            message.info({ content: '没有需要识别的内容', key })
            teardownAiReviewWs()
            aiReviewing.value = false
            return
          }
          const unsub = realtimeClient.subscribe(taskEventKey.aiReview(runId, 'finished'), (event: any) => {
            const s = event?.data ?? event
            const parts: string[] = []
            for (const [k, v] of Object.entries(s?.stats ?? {})) parts.push(`${k} ${v}`)
            message.success({
              content: `AI 识别完成（共 ${s?.total ?? 1} 条${parts.length ? '：' + parts.join('，') : ''}）`,
              key,
              duration: 4
            })
            teardownAiReviewWs()
            emitChanged()
            // 识别可能改变作品分组（误配纠正/works 收录）——作品页宿主跳转到资源当前归属的作品页
            if (props.navigateToWorkAfterAiReview) {
              void (async () => {
                try {
                  const detail = await adminGetShareDetail(props.record.id)
                  const gk = (detail?.isSuccess() ? detail.getData()?.shareItems ?? [] : [])[0]?.groupKey
                  if (gk) void router.push(`/share/work/${encodeURIComponent(gk)}`)
                } catch { /* 跳转失败静默（宿主已有刷新兜底） */ }
              })()
            }
          })
          aiReviewUnsubFinished = unsub
        })
        .catch((e) => {
          message.error({ content: `AI 识别触发失败：${e?.message || e}`, key })
          teardownAiReviewWs()
          aiReviewing.value = false
        })
    }

    onBeforeUnmount(() => {
      teardownAiReviewWs()
    })

    const openManualMatch = () => {
      let modal: { close?: () => void } | null = null
      modal = useModal({
        title: '手动匹配媒体信息',
        width: SHARE_MODAL_WIDTH.TMDB_MANUAL_MATCH,
        rootClassName: 'tmdb-manual-match-modal-wrapper',
        centered: true,
        content: () => (
          <TmdbManualMatchModal
            share={props.record}
            onSuccess={() => {
              // 2026-10-03 起弹窗内操作后原地刷新自身列表，不再自动关闭——宿主只刷新数据
              emitChanged()
            }}
            onClose={() => modal?.close?.()}
          />
        )
      })
    }

    // ---- 自动匹配（2026-10-03）：手动匹配错了之后一键恢复自动链路 ----
    // 后端富化管线对 manualMatch 行一律拒绝（enrichShareNow/批量任务同守卫），
    // 恢复自动 = 先解除手动绑定（清主绑定与标记）再触发 TMDB 富化异步任务；
    // 手动添加的附加作品边（evidence.manual）不受解除影响
    const openAutoMatch = () => {
      confirmAction(
        '恢复自动匹配',
        <div class="share-resource-actions__confirm">
          将清除该资源的手动匹配主绑定，随后按网盘真实标题重新自动匹配 TMDB（后台任务，进度见消息提示）。
          <br />
          <span class="share-resource-actions__confirm-warn">
            手动添加的其它作品关联会保留；自动匹配基于网盘标题，标题党资源可能不准，可再次手动匹配纠正。
          </span>
        </div>,
        '开始匹配',
        async () => {
          const res = await adminTmdbUnbind({ shareId: props.record.id })
          if (res?.isSuccess()) tmdbJob.run()
        }
      )
    }

    // ---- 编辑标签：弹窗内按类型分组勾选，覆盖式保存 ----
    const showTagModal = ref(false)
    const savingTags = ref(false)
    const tagTypes = ref<ShareTagTypeItem[]>([])
    const selectedTagIds = ref<string[]>([])
    // 爬取来源的「网盘资源」是默认类型，前端禁止取消（后端 setShareTags 亦有守卫）
    const isCrawlSource = computed(() => props.record.sourceType === 'crawl')
    const isTagLocked = (tag: ShareTagItem) => isCrawlSource.value && tag.name === '网盘资源'

    const openTagModal = async () => {
      selectedTagIds.value = (props.record.tags ?? []).map(t => t.id)
      const res = await getShareTagTypes()
      if (res?.isSuccess()) tagTypes.value = res.getData() ?? []
      showTagModal.value = true
    }

    const toggleTag = (tag: ShareTagItem) => {
      if (isTagLocked(tag)) return
      const index = selectedTagIds.value.indexOf(tag.id)
      if (index > -1) selectedTagIds.value.splice(index, 1)
      else selectedTagIds.value.push(tag.id)
    }

    const saveTags = async () => {
      savingTags.value = true
      try {
        const res = await setShareTags(props.record.id, selectedTagIds.value)
        if (res?.isSuccess()) {
          message.success('标签已保存')
          showTagModal.value = false
          emitChanged()
        } else {
          // 保存失败（如资源已不存在）必须给出提示，不能静默留在弹窗里
          message.error('标签保存失败，请刷新页面后重试')
        }
      } finally {
        savingTags.value = false
      }
    }

    return () => {
      if (!permissionStore.isAdmin) return null

      // ---- 状态化操作：链接死亡（失效/异常）时，刷树/刮削/匹配/AI 识别均为无意义操作 → 隐藏；
      //     失效行主推「硬删除」（死链清理一键化，Modal.confirm 二次确认防误点）
      const linkStatus = props.record.linkStatus ?? LINK_STATUS.UNCHECKED
      const isLinkInvalid = linkStatus === LINK_STATUS.INVALID
      const isLinkError = linkStatus === LINK_STATUS.ERROR
      const linkDead = isLinkInvalid || isLinkError
      // 保存到网盘：仅夸克资源（树节点 fid 是夸克体系主键，其他平台未接入转存）
      const canQuarkSave = props.record.platform === 'QUARK' && !!props.onQuarkSave && !linkDead

      // ---- dropdown 形态：操作收进「更多」菜单（items 复用状态变量/handler，展开才渲染）----
      if (props.mode === 'dropdown') {
        const runCheck = () => linkJob.run()
        const menuItems: any[] = [
          { key: 'check', label: isLinkInvalid ? '复活验证' : '检测链接', disabled: linkJob.active.value },
          ...(linkDead
            ? []
            : [
                { key: 'tree', label: '更新文件树', disabled: fileTreeJob.active.value },
                { key: 'enrich', label: '刮削', disabled: tmdbJob.active.value || metaEnrichLoading.value },
                { key: 'match', label: props.record.manualMatch ? '重新手动匹配' : '手动匹配' },
                { key: 'ai', label: aiReviewing.value ? 'AI 识别中' : 'AI 识别', disabled: aiReviewing.value },
                ...(props.record.manualMatch ? [{ key: 'automatch', label: '自动匹配', disabled: tmdbJob.active.value }] : []),
                ...(canQuarkSave ? [{ key: 'quarksave', label: '保存到网盘' }] : []),
              ]),
          { type: 'divider' },
          { key: 'tags', label: '编辑标签' },
          ...(isOffline.value ? [{ key: 'restore', label: '恢复' }, { key: 'remove', label: '删除', danger: true }] : []),
          ...(isLinkInvalid && props.enableHardDelete ? [{ key: 'harddel', label: '硬删除', danger: true }] : [])
        ]
        const onMenuClick = ({ key }: { key: string }) => {
          switch (key) {
            case 'check': runCheck(); break
            case 'tree': fileTreeJob.run(); break
            case 'enrich': openEnrichSource(); break
            case 'match': openManualMatch(); break
            case 'ai': openAiReview(); break
            case 'automatch': openAutoMatch(); break
            case 'quarksave': props.onQuarkSave?.(); break
            case 'tags': openTagModal(); break
            case 'restore': handleRestore(); break
            case 'remove': handleRemove(); break
            case 'harddel': handleHardDelete(); break
          }
        }
        return (
          <div class={['share-resource-actions', 'share-resource-actions--dropdown']}>
            <Popover trigger="click" placement="bottomRight">
              {{
                default: () => <Button size="small">更多操作</Button>,
                content: () => <Menu items={menuItems as any} onClick={onMenuClick} class="share-resource-actions__menu" />,
              }}
            </Popover>
          </div>
        )
      }

      return (
        <div class={['share-resource-actions', { 'share-resource-actions--compact': props.compact }]}>
          {!props.compact && <span class="share-resource-actions__label">管理员操作</span>}
          <div class="share-resource-actions__group">
            <Button size="small" disabled={linkJob.active.value} onClick={() => linkJob.run()}>
              {isLinkInvalid ? '复活验证' : '检测链接'}
            </Button>
            {!linkDead && (
              <Button size="small" disabled={fileTreeJob.active.value} onClick={() => fileTreeJob.run()}>
                更新文件树
              </Button>
            )}
            {isOnline.value && (
              <Button size="small" danger onClick={() => setStatus(SHARE_STATUS.OFFLINE)}>
                下架
              </Button>
            )}
            {canQuarkSave && (
              <Button size="small" onClick={props.onQuarkSave}>
                保存到网盘
              </Button>
            )}
            {isOffline.value && (
              <Button size="small" type="primary" ghost onClick={() => setStatus(SHARE_STATUS.ONLINE)}>
                上架
              </Button>
            )}
            {!linkDead && (
              <Button
                size="small"
                disabled={tmdbJob.active.value || metaEnrichLoading.value}
                onClick={openEnrichSource}
              >
                刮削
              </Button>
            )}
            {!linkDead && (
              <Button size="small" onClick={openManualMatch}>
                {props.record.manualMatch ? '重新手动匹配' : '手动匹配'}
              </Button>
            )}
            {!linkDead && (
              <Button
                size="small"
                disabled={aiReviewing.value}
                onClick={openAiReview}
              >
                {aiReviewing.value ? 'AI 识别中' : 'AI 识别'}
              </Button>
            )}
            {props.record.manualMatch && (
              <Button
                size="small"
                disabled={tmdbJob.active.value}
                onClick={openAutoMatch}
              >
                自动匹配
              </Button>
            )}
            <Button size="small" onClick={openTagModal}>编辑标签</Button>
            {isOffline.value && (
              <Button size="small" onClick={handleRestore}>
                恢复
              </Button>
            )}
            {isOffline.value && (
              <Button size="small" danger onClick={handleRemove}>
                删除
              </Button>
            )}
            {isLinkInvalid && props.enableHardDelete && (
              <Button size="small" danger type="primary" onClick={handleHardDelete}>
                硬删除
              </Button>
            )}
          </div>

          <Modal
            open={showTagModal.value}
            title="编辑标签"
            width={560}
            okText="保存"
            cancelText="取消"
            confirmLoading={savingTags.value}
            onOk={saveTags}
            onCancel={() => (showTagModal.value = false)}
          >
            <div class="share-resource-actions__tag-groups">
              {isCrawlSource.value && (
                <p class="share-resource-actions__tag-lock-hint">
                  「网盘资源」为爬取资源默认类型，不可取消
                </p>
              )}
              {tagTypes.value.map(type => (
                <div key={type.id} class="share-resource-actions__tag-group">
                  <div class="share-resource-actions__tag-group-name">{type.name}</div>
                  <div class="share-resource-actions__tag-options">
                    {type.tags.map(tag => {
                      const locked = isTagLocked(tag)
                      return (
                        <button
                          type="button"
                          key={tag.id}
                          class={[
                            'share-resource-actions__tag-option',
                            {
                              'share-resource-actions__tag-option--active': locked || selectedTagIds.value.includes(tag.id),
                              'share-resource-actions__tag-option--locked': locked
                            }
                          ]}
                          disabled={locked}
                          title={locked ? '爬取资源默认类型，不可取消' : undefined}
                          onClick={() => toggleTag(tag)}
                        >
                          {tag.name}
                        </button>
                      )
                    })}
                  </div>
                </div>
              ))}
            </div>
          </Modal>
        </div>
      )
    }
  }
})
