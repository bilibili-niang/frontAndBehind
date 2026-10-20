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
import { computed, defineComponent, onBeforeUnmount, onMounted, reactive, ref } from "vue";
import { CollapseCard, Spin } from "@pkg/ui";
import { useMessageStore } from "@/store/message";
import { fetchTaskLog, MESSAGE_TYPE_LABELS, type TaskLogData, type TaskLogLine, type UserMessageItem } from "@/api/message";
import { getWorkflowRunDetail, type WorkflowRunDetail } from "@/api/workflow";
import { PLATFORM_LABELS } from "@/constants/share";
import { STEP_STATUS_META } from "@/constants/workflow";
import "./index.scss";

/** 工作流通知的 jobId 前缀（notify 节点写入，明细 = 运行步骤结果而非 app_log） */
const WF_RUN_PREFIX = "wf-run:";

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

    // —— 任务明细展开（0930）：点击带 jobId 的消息展开 app_log 执行明细（懒加载 + 按 jobId 缓存）。
    // expanded 记录展开中的消息 id；同一任务「开始/完成」两条消息共用 jobId，明细一致
    const expandedId = ref<string | null>(null);
    const logCache = reactive<Record<string, TaskLogData | "loading" | "empty" | "ok">>({});

    const loadTaskLog = async (jobId: string) => {
      if (logCache[jobId]) return;
      logCache[jobId] = "loading";
      // 工作流通知（wf-run: 前缀）：明细 = 运行步骤结果，非 app_log
      if (jobId.startsWith(WF_RUN_PREFIX)) {
        try {
          const res = await getWorkflowRunDetail(Number(jobId.slice(WF_RUN_PREFIX.length)));
          wfRunCache[jobId] = res?.isSuccess() ? res.getData() : null;
          logCache[jobId] = wfRunCache[jobId]?.steps?.length ? "ok" : "empty";
        } catch {
          logCache[jobId] = "empty";
        }
        return;
      }
      try {
        const res = await fetchTaskLog(jobId);
        const data = res?.isSuccess() ? res.getData() : null;
        logCache[jobId] = data && data.lines.length > 0 ? data : "empty";
      } catch {
        logCache[jobId] = "empty";
      }
    };

    // 工作流运行详情缓存（jobId = wf-run:<runId>）
    const wfRunCache = reactive<Record<string, WorkflowRunDetail | null>>({});

    const onItemClick = (record: UserMessageItem) => {
      if (record.status === 0) void store.markRead([record.id]);
      if (!record.jobId) return;
      if (expandedId.value === record.id) {
        expandedId.value = null;
        return;
      }
      expandedId.value = record.id;
      void loadTaskLog(record.jobId);
    };

    // —— 明细行结构化（0930 用户反馈：裸 id/jobId 可读性差）——
    interface ParsedLine {
      kind: "start" | "finish" | "item" | "raw";
      no?: string;
      id?: string;
      platform?: string;
      updated?: boolean;
      fileCount?: string;
      reason?: string;
      text: string;
    }
    const parseLogLine = (message: string): ParsedLine => {
      if (/任务启动|已开始/.test(message)) {
        return { kind: "start", text: message.replace(/^.*?(任务启动|已开始)\s*/, "").replace(/jobId=\S+\s*/, "").trim() };
      }
      if (/任务完成|导入完成|刮削完成|检测完成|刷新完成/.test(message)) {
        return { kind: "finish", text: message.replace(/^.*?完成\s*/, "").replace(/jobId=\S+\s*/, "").trim() };
      }
      const m = /\[(\d+)\/(\d+)\]\s*(?:id=(\S+)\s*)?(.*)$/.exec(message);
      if (m) {
        const rest = m[4] || "";
        const kv = (key: string) => new RegExp(`${key}=(\\S+)`).exec(rest)?.[1];
        const reason = /reason=(.*)$/.exec(rest)?.[1] ?? "";
        const leftover = rest
          .replace(/platform=\S+/g, "")
          .replace(/updated=\S+/g, "")
          .replace(/fileCount=\S+/g, "")
          .replace(/truncated=\S+/g, "")
          .replace(/reason=.*$/g, "")
          .trim();
        return {
          kind: "item",
          no: `${m[1]}/${m[2]}`,
          id: m[3],
          platform: kv("platform"),
          updated: kv("updated") === "true",
          fileCount: kv("fileCount"),
          reason,
          text: leftover,
        };
      }
      return { kind: "raw", text: message };
    };

    const renderLogLine = (line: TaskLogLine, titles: Record<string, { title: string; platform: string }>) => {
      const parsed = parseLogLine(line.message);
      const time = <span class="message-bell__log-time">{formatMessageTime(line.createdAt)}</span>;
      if (parsed.kind === "start" || parsed.kind === "finish") {
        return (
          <div key={line.id} class="message-bell__log-line">
            {time}
            <div class="message-bell__log-main">
              <div class="message-bell__log-head">
                <span class={`message-bell__log-step ${parsed.kind === "finish" ? "message-bell__log-step--finish" : ""}`}>
                  {parsed.kind === "start" ? "启动" : "完成"}
                </span>
                <span class="message-bell__log-text">{parsed.text}</span>
              </div>
            </div>
          </div>
        );
      }
      if (parsed.kind === "item") {
        const meta = parsed.id ? titles[parsed.id] : undefined;
        const mainText = meta?.title || (parsed.id ? `资源 ${parsed.id.slice(0, 8)}` : "");
        const platformLabel = parsed.platform ? PLATFORM_LABELS[parsed.platform] ?? parsed.platform : "";
        return (
          <div key={line.id} class="message-bell__log-line message-bell__log-line--item">
            {time}
            <div class="message-bell__log-main">
              <div class="message-bell__log-head">
                <span class="message-bell__log-no">第 {parsed.no} 条</span>
                {mainText && <span class="message-bell__log-title" title={mainText}>{mainText}</span>}
              </div>
              {(platformLabel || parsed.updated !== undefined || (parsed.fileCount && parsed.fileCount !== "-" && parsed.fileCount !== "null")) && (
                <div class="message-bell__log-meta">
                  {platformLabel && <span class="message-bell__log-chip">{platformLabel}</span>}
                  {parsed.updated !== undefined && (
                    <span class={parsed.updated ? "message-bell__log-chip message-bell__log-chip--ok" : "message-bell__log-chip"}>
                      {parsed.updated ? "✓ 已建树" : "无树/未变"}
                    </span>
                  )}
                  {parsed.fileCount && parsed.fileCount !== "-" && parsed.fileCount !== "null" && (
                    <span class="message-bell__log-chip">{parsed.fileCount} 个文件</span>
                  )}
                </div>
              )}
              {(parsed.reason && parsed.reason !== "-" || parsed.text) && (
                <div class="message-bell__log-extra">
                  {[parsed.reason && parsed.reason !== "-" ? parsed.reason : "", parsed.text].filter(Boolean).join(" · ")}
                </div>
              )}
            </div>
          </div>
        );
      }
      return (
        <div key={line.id} class="message-bell__log-line">
          {time}
          <span class="message-bell__log-text">{parsed.text}</span>
        </div>
      );
    };

    const renderTaskLog = (record: UserMessageItem) => {
      // 渲染只看懒加载缓存（不随 expandedId 即时清空）：收起时 CollapseCard 的
      // 0fr 折叠动画需要内容在场才能呈现「收拢」，可见性由面板高度裁剪负责
      if (!record.jobId) return null;
      // 工作流通知：明细 = 各步骤「名称 / 状态 / 耗时」
      if (record.jobId.startsWith(WF_RUN_PREFIX)) {
        const runDetail = wfRunCache[record.jobId];
        if (!runDetail || logCache[record.jobId] === "loading") {
          return (
            <div class="message-bell__log">
              <div class="message-bell__log-loading"><Spin /></div>
            </div>
          );
        }
        const steps = runDetail.steps || [];
        if (!steps.length) {
          return (
            <div class="message-bell__log">
              <div class="message-bell__log-empty">该运行没有步骤记录</div>
            </div>
          );
        }
        return (
          <div class="message-bell__log">
            <div class="message-bell__log-lines">
              {steps.map(s => {
                const meta = STEP_STATUS_META[s.status] || { label: s.status, color: "default" };
                return (
                  <div key={s.id} class="message-bell__log-line">
                    <span class="message-bell__log-time">{s.durationMs != null ? (s.durationMs < 1000 ? `${s.durationMs}ms` : `${(s.durationMs / 1000).toFixed(1)}s`) : "-"}</span>
                    <div class="message-bell__log-main">
                      <div class="message-bell__log-head">
                        <span class="message-bell__log-text">{s.nodeName || s.nodeId}</span>
                        <span class="message-bell__log-text" style={{ color: s.status === "error" ? "var(--ice-color-error, #e5484d)" : s.status === "skipped" ? "var(--color-text-secondary)" : undefined }}>
                          {meta.label}
                        </span>
                      </div>
                      {s.error && <div class="message-bell__log-text">{s.error}</div>}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        );
      }
      const data = logCache[record.jobId];
      if (!data) return null;
      if (data === "loading") {
        return (
          <div class="message-bell__log">
            <div class="message-bell__log-loading">
              <Spin />
            </div>
          </div>
        );
      }
      if (data === "empty") {
        return (
          <div class="message-bell__log">
            <div class="message-bell__log-empty">没有可回查的执行明细（日志超出保留期或任务较旧）</div>
          </div>
        );
      }
      return (
        <div class="message-bell__log">
          <div class="message-bell__log-lines">
            {data.lines.map((line) => renderLogLine(line, data.titles ?? {}))}
          </div>
        </div>
      );
    };

    const renderItem = (record: UserMessageItem) => (
      <CollapseCard
        key={record.id}
        class="message-bell__item-wrap"
        expanded={expandedId.value === record.id}
        onToggle={() => onItemClick(record)}
      >
        {{
          default: () => (
            <button
              type="button"
              class={[
                "message-bell__item",
                `message-bell__item--${record.level || "info"}`,
                { "message-bell__item--unread": record.status === 0 },
              ]}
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
                  {record.jobId && (
                    <span class="message-bell__item-toggle">{expandedId.value === record.id ? "收起明细 ▴" : "展开明细 ▾"}</span>
                  )}
                </span>
              </span>
            </button>
          ),
          expand: () => renderTaskLog(record),
        }}
      </CollapseCard>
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
