/**
 * WorkTmdbRematchModal - 作品卡右键「重新匹配 TMDB」弹窗（2026-12-04）
 *
 * 两步流程：
 *   1. LLM 识别标准片名（adminWorkTmdbIdentify，只识别不写库），结果可人工修正；
 *   2. 用修正后的 query 搜全平台，用户勾选 TMDB 条目 + 字段勾选，提交事务化 metaRebind。
 *
 * 设计纪律：LLM 只产 query，最终 TMDB ID 必须来自真实搜索结果；
 * purgeForeignWorks / manualMatch / 覆盖资源原标题默认关闭，需显式勾选。
 */
import { computed, defineComponent, ref, type PropType } from "vue";
import { Button, Checkbox, Input, message, Radio, Tag } from "@pkg/ui";
import { bridgeT } from "@pkg/utils";
import {
  adminMetaRebind,
  adminTmdbSearchAll,
  adminWorkTmdbIdentify,
  type MetaSearchAllResult,
  type RebindEdgePatch,
  type SearchableMetaSource,
  type ShareItemCard,
  type TmdbSearchItem,
  type WorkTmdbIdentifyResult,
} from "@/api/share";
import { META_SOURCE_OPTIONS } from "@/constants/share";
import MetaResultList from "../TmdbManualMatchModal/components/MetaResultList";
import "./index.scss";

// labelKey 为稳定 i18n key（checked 的键用它，不随语言切换而变）；label 为中文兜底
type FieldDef = { key: string; labelKey: string; label: string; default: boolean };

const ITEM_FIELDS: FieldDef[] = [
  { key: "title", labelKey: "shareAdmin.rematch.field.title", label: "作品标题（重算归并键）", default: false },
  { key: "kind", labelKey: "shareAdmin.rematch.field.kind", label: "作品类型（重算归并键）", default: false },
  { key: "seasonNumber", labelKey: "shareAdmin.rematch.field.seasonNumber", label: "季号（重算归并键）", default: false },
  { key: "externalSource", labelKey: "shareAdmin.rematch.field.externalSource", label: "外部来源（重算归并键）", default: false },
  { key: "externalId", labelKey: "shareAdmin.rematch.field.externalId", label: "外部 ID（重算归并键）", default: false },
  { key: "originalTitle", labelKey: "shareAdmin.rematch.field.originalTitle", label: "原名", default: true },
  { key: "year", labelKey: "shareAdmin.rematch.field.year", label: "年份", default: true },
  { key: "releaseDate", labelKey: "shareAdmin.rematch.field.releaseDate", label: "发行日期", default: true },
  { key: "posterPath", labelKey: "shareAdmin.rematch.field.posterPath", label: "海报", default: true },
  { key: "overview", labelKey: "shareAdmin.rematch.field.overview", label: "简介", default: true },
  { key: "voteAverage", labelKey: "shareAdmin.rematch.field.voteAverage", label: "评分", default: true },
  { key: "genres", labelKey: "shareAdmin.rematch.field.genres", label: "类型标签", default: true },
  { key: "matchStatus", labelKey: "shareAdmin.rematch.field.matchStatus", label: "匹配状态（高级）", default: false },
  { key: "matchConfidence", labelKey: "shareAdmin.rematch.field.matchConfidence", label: "匹配置信度（高级）", default: false },
];

const EDGE_FIELDS: FieldDef[] = [
  { key: "evidence", labelKey: "shareAdmin.rematch.field.evidence", label: "文件树证据路径（整组替换）", default: true },
  { key: "contentConfidence", labelKey: "shareAdmin.rematch.field.contentConfidence", label: "绑定置信度", default: true },
  { key: "status", labelKey: "shareAdmin.rematch.field.status", label: "绑定状态", default: false },
];

const SHARE_FIELDS: FieldDef[] = [
  { key: "tmdbMeta", labelKey: "shareAdmin.rematch.field.tmdbMeta", label: "TMDB 元数据（主绑定）", default: true },
  { key: "manualMatch", labelKey: "shareAdmin.rematch.field.manualMatch", label: "标记为手动匹配（后续自动富化将跳过）", default: false },
  { key: "title", labelKey: "shareAdmin.rematch.field.shareTitle", label: "用 TMDB 标题覆盖资源原标题", default: false },
];

export default defineComponent({
  name: "WorkTmdbRematchModal",
  props: {
    work: { type: Object as PropType<ShareItemCard>, required: true },
    onSuccess: { type: Function as PropType<() => void>, default: undefined },
    onClose: { type: Function as PropType<() => void>, default: undefined },
  },
  setup(props) {
    const identifying = ref(false);
    const searching = ref(false);
    const submitting = ref(false);
    const identified = ref<WorkTmdbIdentifyResult | null>(null);
    const query = ref("");
    const allResult = ref<MetaSearchAllResult | null>(null);
    const activeSource = ref<SearchableMetaSource>("tmdb");
    const selectedResults = ref<TmdbSearchItem[]>([]);
    const checked = ref<Record<string, boolean>>({});
    const selectedEdgeIds = ref<string[]>([]);
    const selectedShareIds = ref<string[]>([]);
    const scopeMode = ref<"representative" | "all" | "selected">("representative");
    const purgeForeignWorks = ref(false);

    // 默认用作品卡标题作为搜索词、代表资源作为选中项：
    // AI 识别是可选辅助，用户不点识别也应能直接搜 TMDB 并应用匹配。
    query.value = props.work.title || "";
    // 作品卡 id 是代表条目 id（share_item.id），写回资源要用代表资源 share.id
    selectedShareIds.value = [props.work.shareId];

    for (const group of [ITEM_FIELDS, EDGE_FIELDS, SHARE_FIELDS]) {
      for (const f of group) checked.value[`${f.labelKey}:${f.key}`] = f.default;
    }

    const hasResultOf = (source: SearchableMetaSource) =>
      Boolean(allResult.value?.sources[source]?.results.length);

    const runIdentify = async () => {
      identifying.value = true;
      try {
        // groupKey 与 shareId 双传：作品组解析失败时用卡面代表资源兜底，避免识别接口整体失败。
        const res = await adminWorkTmdbIdentify({
          groupKey: props.work.groupKey || undefined,
          shareId: props.work.shareId,
        });
        const data = res?.getData();
        if (!data) return;
        identified.value = data;
        query.value = data.identification?.query || props.work.title || "";
        selectedEdgeIds.value = data.edges.map((e) => e.id);
        selectedShareIds.value = [...data.shareIds];
        if (data.identification?.source === "fallback") {
          message.warning(bridgeT("shareAdmin.rematch.msgIdentifyFallback", "AI 识别不可用，已按标题清洗，请人工修正搜索词"));
        }
        void handleSearch();
      } finally {
        identifying.value = false;
      }
    };

    const handleSearch = async () => {
      if (!query.value.trim()) {
        message.warning(bridgeT("shareAdmin.rematch.msgInputQuery", "请输入搜索词"));
        return;
      }
      searching.value = true;
      try {
        const res = await adminTmdbSearchAll({ query: query.value.trim() });
        const data = res?.getData();
        if (data) {
          allResult.value = data;
          const firstHit = META_SOURCE_OPTIONS.find((opt) => hasResultOf(opt.value));
          activeSource.value = firstHit?.value ?? "tmdb";
        }
      } finally {
        searching.value = false;
      }
    };

    const handleToggle = (item: TmdbSearchItem) => {
      const key = `${item.source}:${item.externalId}`;
      const index = selectedResults.value.findIndex(
        (s) => `${s.source}:${s.externalId}` === key,
      );
      if (index > -1) selectedResults.value.splice(index, 1);
      else selectedResults.value.push(item);
    };

    const toggleEdge = (edgeId: string) => {
      const i = selectedEdgeIds.value.indexOf(edgeId);
      if (i > -1) selectedEdgeIds.value.splice(i, 1);
      else selectedEdgeIds.value.push(edgeId);
    };

    const maskOf = (fields: FieldDef[]) =>
      fields.filter((f) => checked.value[`${f.labelKey}:${f.key}`]).map((f) => f.key);

    // 卡面 shareId 是代表资源 share.id（32 位十六进制），与条目 id 不同源；
    // 识别失败时用它兜底，保证「手动输入 query → 搜索 → 勾选 TMDB → 应用」最短路径可用。
    const effectiveShareId = computed(
      () => identified.value?.shareId || props.work.shareId,
    );
    const effectiveShareIds = computed(
      () => identified.value?.shareIds?.length ? identified.value.shareIds : [props.work.shareId],
    );

    const targetShareIds = computed(() => {
      if (scopeMode.value === "all") return effectiveShareIds.value;
      if (scopeMode.value === "selected") {
        return effectiveShareIds.value.filter((id) => selectedShareIds.value.includes(id));
      }
      return [effectiveShareId.value];
    });

    const toggleShare = (shareId: string) => {
      const i = selectedShareIds.value.indexOf(shareId);
      if (i > -1) selectedShareIds.value.splice(i, 1);
      else selectedShareIds.value.push(shareId);
    };

    const submit = async () => {
      // AI 识别只是辅助手段，不再是应用匹配的硬前置：
      // 用户手动搜到正确 TMDB 条目并勾选后，即使识别未跑/失败也必须能写回。
      const data = identified.value;
      if (!selectedResults.value.length) {
        message.warning(bridgeT("shareAdmin.rematch.msgSelectResult", "请至少勾选一个 TMDB 结果"));
        return;
      }
      if (!targetShareIds.value.length) {
        message.warning(bridgeT("shareAdmin.rematch.msgSelectResource", "请至少选择一个网盘资源"));
        return;
      }
      submitting.value = true;
      try {
        // 未跑 AI 识别时没有绑定边信息：不下发 edge mask，避免提交一个无法应用的勾选
        const edgeMask = data?.edges?.length ? maskOf(EDGE_FIELDS) : [];
        const edgePatches: RebindEdgePatch[] = edgeMask.length
          ? (data?.edges ?? [])
              .filter(
                (edge) =>
                  selectedEdgeIds.value.includes(edge.id) &&
                  targetShareIds.value.includes(edge.shareId),
              )
              .map((edge) => ({
                edgeId: edge.id,
                shareId: edge.shareId,
                evidence: { paths: data?.identification?.evidence ?? [] },
                contentConfidence: data?.identification?.confidence ?? null,
              }))
          : [];
        const shareMask = maskOf(SHARE_FIELDS);
        const res = await adminMetaRebind({
          shareIds: targetShareIds.value,
          items: selectedResults.value.map((item) => ({
            source: item.source as SearchableMetaSource,
            externalId: item.externalId,
            mediaType: item.mediaType,
          })),
          fieldMask: {
            item: maskOf(ITEM_FIELDS),
            edge: edgeMask,
            share: shareMask,
          },
          edgePatches,
          purgeForeignWorks: purgeForeignWorks.value,
          // 危险项必须与 fieldMask.share 同步透传，否则后端 rebindWithMask 收到勾选也不写
          manualMatch: shareMask.includes("manualMatch"),
          overwriteShareTitle: shareMask.includes("title"),
          searchQuery: query.value.trim(),
        });
        if (res?.isSuccess()) {
          props.onSuccess?.();
          props.onClose?.();
        }
      } finally {
        submitting.value = false;
      }
    };

    const renderFields = (title: string, fields: FieldDef[]) => (
      <div class="work-rematch__field-group">
        <div class="work-rematch__section-title">{title}</div>
        <div class="work-rematch__fields">
          {fields.map((f) => (
            <Checkbox
              key={f.key}
              class="work-rematch__field"
              checked={checked.value[`${f.labelKey}:${f.key}`]}
              onChange={(e: { target: { checked: boolean } }) => {
                checked.value[`${f.labelKey}:${f.key}`] = e.target.checked;
              }}
            >
              {bridgeT(f.labelKey, f.label)}
            </Checkbox>
          ))}
        </div>
      </div>
    );

    const identification = computed(() => identified.value?.identification ?? null);

    return () => (
      <div class="work-rematch">
        <div class="work-rematch__head">
          <div>
            <div class="work-rematch__title">
              {bridgeT("shareAdmin.rematch.title", "重新匹配 TMDB")}
            </div>
            <div class="work-rematch__subtitle">{props.work.title}</div>
          </div>
          <Button size="small" type="text" onClick={() => props.onClose?.()}>
            {bridgeT("common.close", "关闭")}
          </Button>
        </div>

        <div class="work-rematch__body">
          {/* 步骤 1：AI 识别，只产 query，用户可改 */}
          <section class="work-rematch__step">
            <div class="work-rematch__section-title">
              {bridgeT("shareAdmin.rematch.stepIdentify", "1. AI 识别片名")}
            </div>
            <div class="work-rematch__search">
              <Input
                value={query.value}
                onUpdate:value={(val: string) => (query.value = val)}
                placeholder={bridgeT("shareAdmin.rematch.queryPlaceholder", "搜索词（可人工修正）")}
                onPressEnter={handleSearch}
              />
              <Button size="small" loading={identifying.value} onClick={runIdentify}>
                {bridgeT("shareAdmin.rematch.aiIdentify", "AI 识别")}
              </Button>
              <Button size="small" type="primary" loading={searching.value} onClick={handleSearch}>
                {bridgeT("shareAdmin.rematch.search", "搜索")}
              </Button>
            </div>
            {identification.value && (
              <div class="work-rematch__evidence">
                <Tag color={identification.value.source === "llm" ? "success" : "warning"}>
                  {identification.value.source === "llm"
                    ? bridgeT("shareAdmin.rematch.llmSource", "AI 识别")
                    : bridgeT("shareAdmin.rematch.fallbackSource", "本地降级")}
                </Tag>
                <span>
                  {bridgeT("shareAdmin.rematch.mediaType", "类型")}：
                  {identification.value.mediaType === "tv" ? "TV" : "Movie"}
                  {" · "}
                  {bridgeT("shareAdmin.rematch.confidence", "置信度")}
                  {Number(identification.value.confidence).toFixed(2)}
                </span>
                <span>{identification.value.reason}</span>
                {identification.value.evidence.length > 0 && (
                  <span class="work-rematch__paths">
                    {bridgeT("shareAdmin.rematch.evidence", "依据")}：
                    {identification.value.evidence.join(" / ")}
                  </span>
                )}
              </div>
            )}
            <div class="work-rematch__scope">
              <span>{bridgeT("shareAdmin.rematch.scope", "作用范围")}：</span>
              <Radio.Group
                value={scopeMode.value}
                onChange={(e: { target: { value: "representative" | "all" | "selected" } }) =>
                  (scopeMode.value = e.target.value)
                }
              >
                <Radio.Button value="representative">
                  {bridgeT("shareAdmin.rematch.scopeOne", "仅代表资源")}
                </Radio.Button>
                <Radio.Button value="all">
                  {bridgeT("shareAdmin.rematch.scopeAll", "全部资源")}
                </Radio.Button>
                <Radio.Button value="selected">
                  {bridgeT("shareAdmin.rematch.scopeSelected", "指定资源")}
                </Radio.Button>
              </Radio.Group>
              <span>
                {targetShareIds.value.length} / {effectiveShareIds.value.length}{" "}
                {bridgeT("shareAdmin.rematch.resourceCount", "个网盘资源")}
              </span>
            </div>
            {scopeMode.value === "selected" && (
              <div class="work-rematch__fields">
                {effectiveShareIds.value.map((shareId) => (
                  <Checkbox
                    key={shareId}
                    class="work-rematch__field"
                    checked={selectedShareIds.value.includes(shareId)}
                    onChange={() => toggleShare(shareId)}
                  >
                    {shareId.slice(0, 8)}
                  </Checkbox>
                ))}
              </div>
            )}
          </section>

          {/* 步骤 2：勾选真实 TMDB 候选 */}
          <section class="work-rematch__step">
            <div class="work-rematch__section-title">
              {bridgeT("shareAdmin.rematch.stepCandidates", "2. 勾选 TMDB 结果（首位为主匹配）")}
            </div>
            {allResult.value && (
              <div class="work-rematch__sources">
                {META_SOURCE_OPTIONS.map((opt) => {
                  const outcome = allResult.value?.sources[opt.value];
                  return (
                    <Tag
                      key={opt.value}
                      color={activeSource.value === opt.value ? "primary" : undefined}
                      class="work-rematch__source-tag"
                      title={outcome && !outcome.ok ? outcome.error ?? undefined : undefined}
                      onClick={() => (activeSource.value = opt.value)}
                    >
                      {opt.label}
                      {hasResultOf(opt.value) ? " •" : ""}
                    </Tag>
                  );
                })}
              </div>
            )}
            <MetaResultList
              results={allResult.value?.sources[activeSource.value]?.results ?? []}
              selected={selectedResults.value}
              loading={searching.value}
              error={allResult.value?.sources[activeSource.value]?.error ?? null}
              onToggle={handleToggle}
            />
          </section>

          {/* 轻量 diff 预览：让用户看到主匹配会写入什么，再决定勾选哪些字段 */}
          {selectedResults.value.length > 0 && (
            <div class="work-rematch__preview">
              <div class="work-rematch__section-title">
                {bridgeT("shareAdmin.rematch.preview", "将写入的 TMDB 信息（主匹配）")}
              </div>
              <div>
                {bridgeT("shareAdmin.rematch.titleCompare", "片名")}：
                {selectedResults.value[0].title}
                {" ← "}
                {props.work.title}
              </div>
              <div>
                {bridgeT("shareAdmin.rematch.typeCompare", "类型/年份")}：
                {selectedResults.value[0].mediaType} / {selectedResults.value[0].year ?? "-"}
              </div>
            </div>
          )}

          {/* 步骤 3：字段勾选 */}
          <section class="work-rematch__step">
            <div class="work-rematch__section-title">
              {bridgeT("shareAdmin.rematch.stepFields", "3. 勾选要替换的字段（未勾选保持原值）")}
            </div>
            {renderFields(bridgeT("shareAdmin.rematch.workFields", "作品信息"), ITEM_FIELDS)}
            {renderFields(bridgeT("shareAdmin.rematch.bindFields", "网盘资源绑定"), EDGE_FIELDS)}
            {renderFields(bridgeT("shareAdmin.rematch.shareFields", "资源主绑定"), SHARE_FIELDS)}
            {identified.value && identified.value.edges.length > 0 && (
              <div class="work-rematch__field-group">
                <div class="work-rematch__section-title">
                  {bridgeT("shareAdmin.rematch.edgeTargets", "参与替换的绑定边")}
                </div>
                <div class="work-rematch__fields">
                  {(identified.value?.edges ?? []).map((edge) => (
                    <Checkbox
                      key={edge.id}
                      class="work-rematch__field"
                      checked={selectedEdgeIds.value.includes(edge.id)}
                      onChange={() => toggleEdge(edge.id)}
                    >
                      {edge.shareId.slice(0, 8)} · {edge.itemId.slice(0, 8)}
                      {edge.evidence === null ? bridgeT("shareAdmin.rematch.primaryEdge", "（主绑定）") : ""}
                    </Checkbox>
                  ))}
                </div>
              </div>
            )}
            <div class="work-rematch__field-group work-rematch__danger">
              <div class="work-rematch__section-title">
                {bridgeT("shareAdmin.rematch.danger", "危险选项（默认关闭）")}
              </div>
              <Checkbox
                class="work-rematch__field"
                checked={purgeForeignWorks.value}
                onChange={(e: { target: { checked: boolean } }) => {
                  purgeForeignWorks.value = e.target.checked;
                }}
              >
                {bridgeT("shareAdmin.rematch.purge", "清除未选中的全部绑定边（误配纠正时用）")}
              </Checkbox>
            </div>
          </section>
        </div>

        <div class="work-rematch__footer">
          <Button type="primary" loading={submitting.value} onClick={submit}>
            {bridgeT("shareAdmin.rematch.apply", "应用匹配")}
          </Button>
        </div>
      </div>
    );
  },
});
