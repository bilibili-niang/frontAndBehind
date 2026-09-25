/**
 * MessageBell - 消息盒子铃铛（0925）
 *
 * 后台顶栏常驻入口：铃铛 + 未读角标；点击弹出消息面板（任务开始/结束回执）。
 * 面板为手写下拉（不套 antd Drawer/Popover）：消息面板强主题相关，
 * 裸透传组件不随主题色联动（AGENTS §7.1），自绘全量走 --ice-color-* 变量。
 *
 * 数据在 useMessageStore（全局常驻 + WS 实时增补），组件只做渲染与交互；
 * onMounted 调 store.init()（WS 常驻订阅 + 未读数，已订阅则幂等跳过）。
 */
import { computed, defineComponent, onBeforeUnmount, onMounted, ref } from "vue";
import { Spin } from "@pkg/ui";
import { useMessageStore } from "@/store/message";
import { MESSAGE_TYPE_LABELS, type UserMessageItem } from "@/api/message";
import "./index.scss";

/** 同天 HH:mm；同年 MM-DD HH:mm；跨年 YYYY-MM-DD */
const formatMessageTime = (value: string | null): string => {
  if (!value) return "";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  const now = new Date();
  const sameDay = date.toDateString() === now.toDateString();
  if (sameDay) return `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  const sameYear = date.getFullYear() === now.getFullYear();
  const md = `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const hm = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
  return sameYear ? `${md} ${hm}` : `${date.getFullYear()}-${md} ${hm}`;
};

export default defineComponent({
  name: "MessageBell",
  setup() {
    const store = useMessageStore();
    const open = ref(false);
    const rootRef = ref<HTMLElement | null>(null);

    onMounted(() => {
      store.init();
      // 点击面板外关闭（含触发按钮自身，避免 toggle 与 outside 冲突）
      document.addEventListener("click", handleOutside);
    });
    onBeforeUnmount(() => {
      document.removeEventListener("click", handleOutside);
    });

    const handleOutside = (e: MouseEvent) => {
      if (!open.value) return;
      if (rootRef.value?.contains(e.target as Node)) return;
      open.value = false;
    };

    const toggle = () => {
      open.value = !open.value;
      if (open.value) void store.fetchList();
    };

    const hasMore = computed(() => store.records.length < store.total);
    const badgeLabel = computed(() => (store.unread > 99 ? "99+" : String(store.unread)));
    const anyRead = computed(() => store.records.some((r) => r.status === 1));

    const onItemClick = (record: UserMessageItem) => {
      if (record.status === 0) void store.markRead([record.id]);
    };

    const renderItem = (record: UserMessageItem) => (
      <button
        key={record.id}
        type="button"
        class={[
          "message-bell__item",
          `message-bell__item--${record.level || "info"}`,
          { "message-bell__item--unread": record.status === 0 },
        ]}
        onClick={() => onItemClick(record)}
      >
        <span class="message-bell__item-stripe" aria-hidden="true" />
        <span class="message-bell__item-body">
          <span class="message-bell__item-title">
            {record.status === 0 && <span class="message-bell__item-dot" aria-hidden="true" />}
            {record.title}
          </span>
          {record.content && <span class="message-bell__item-content">{record.content}</span>}
          <span class="message-bell__item-meta">
            <span class="message-bell__item-type">{MESSAGE_TYPE_LABELS[record.type] ?? record.type}</span>
            <span class="message-bell__item-time">{formatMessageTime(record.createdAt)}</span>
          </span>
        </span>
      </button>
    );

    const renderPanel = () => (
      <div class="message-bell__panel" role="dialog" aria-label="消息通知">
        <div class="message-bell__panel-header">
          <span class="message-bell__panel-title">
            消息通知
            {store.unread > 0 && <span class="message-bell__panel-count">{store.unread} 条未读</span>}
          </span>
          <span class="message-bell__panel-actions">
            {store.unread > 0 && (
              <button type="button" class="message-bell__action" onClick={() => void store.markAllRead()}>
                全部已读
              </button>
            )}
            {anyRead.value && (
              <button type="button" class="message-bell__action" onClick={() => void store.clearRead()}>
                清空已读
              </button>
            )}
          </span>
        </div>
        <div class="message-bell__panel-list">
          {store.loading && !store.loaded ? (
            <div class="message-bell__panel-loading">
              <Spin />
            </div>
          ) : store.records.length === 0 ? (
            <div class="message-bell__panel-empty">暂无消息，任务开始与完成的通知会出现在这里</div>
          ) : (
            store.records.map(renderItem)
          )}
        </div>
        {store.records.length > 0 && (
          <div class="message-bell__panel-footer">
            {hasMore.value ? (
              <button type="button" class="message-bell__action" disabled={store.loading} onClick={() => void store.loadMore()}>
                {store.loading ? "加载中…" : "加载更多"}
              </button>
            ) : (
              <span class="message-bell__panel-end">没有更多了</span>
            )}
          </div>
        )}
      </div>
    );

    return () => (
      <div class="message-bell" ref={rootRef}>
        <button
          type="button"
          class="message-bell__trigger"
          aria-label="消息通知"
          title="消息通知"
          onClick={toggle}
        >
          <svg class="message-bell__icon" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 22.2a2.4 2.4 0 0 0 2.4-2.4H9.6a2.4 2.4 0 0 0 2.4 2.4Zm7.2-5.6v-1.1l-1.7-1.7V10a5.5 5.5 0 0 0-4.4-5.4v-.9a1.1 1.1 0 1 0-2.2 0v.9A5.5 5.5 0 0 0 6.5 10v3.8L4.8 15.5v1.1Z" />
          </svg>
          {store.unread > 0 && <span class="message-bell__badge">{badgeLabel.value}</span>}
        </button>
        {open.value && renderPanel()}
      </div>
    );
  },
});
