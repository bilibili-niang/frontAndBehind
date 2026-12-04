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
import { computed, defineComponent, ref, watch, type PropType } from "vue";
import { Button, Input, message, Tag } from "@pkg/ui";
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

    for (const group of [ITEM_FIELDS, EDGE_FIELDS, SHARE_FIELDS]) {
      for (const f of group) checked.value[`${f.labelKey}:${f.key}`] = f.default;
    }

    const hasResultOf = (source: SearchableMetaSource) =>
      Boolean(allResult.value?.sources[source]?.results.length);

    const runIdentify = async () => {
      identifying.value = true;
      try {
        const res = await adminWorkTmdbIdentify({
          groupKey: props.work.groupKey || props.work.id,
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

    const targetShareIds = computed(() => {
      const data = identified.value;
      if (!data) return [] as string[];
      if (scopeMode.value === "all") return data.shareIds;
      if (scopeMode.value === "selected") {
        return data.shareIds.filter((id) => selectedShareIds.value.includes(id));
      }
      return [data.shareId];
    });

    const toggleShare = (shareId: string) => {
      const i = selectedShareIds.value.indexOf(shareId);
      if (i > -1) selectedShareIds.value.splice(i, 1);
      else selectedShareIds.value.push(shareId);
    };

    const submit = async () => {
      const data = identified.value;
      if (!data) {
        message.warning(bridgeT("shareAdmin.rematch.msgIdentifyFirst", "请先识别片名"));
        return;
      }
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
        const edgeMask = maskOf(EDGE_FIELDS);
        const edgePatches: RebindEdgePatch[] = edgeMask.length
          ? data.edges
              .filter(
                (edge) =>
                  selectedEdgeIds.value.includes(edge.id) &&
                  targetShareIds.value.includes(edge.shareId),
              )
              .map((edge) => ({
                edgeId: edge.id,
                shareId: edge.shareId,
                evidence: { paths: data.identification.evidence ?? [] },
                contentConfidence: data.identification.confidence ?? null,
              }))
          : [];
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
            share: maskOf(SHARE_FIELDS),
          },
          edgePatches,
          purgeForeignWorks: purgeForeignWorks.value,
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
            <label key={f.key} class="work-rematch__field">
              <input
                type="checkbox"
                checked={checked.value[`${f.labelKey}:${f.key}`]}
                onChange={(e: Event) => {
                  checked.value[`${f.labelKey}:${f.key}`] = (e.target as HTMLInputElement).checked;
                }}
              />
              <span>{bridgeT(f.labelKey, f.label)}</span>
            </label>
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
            {identified.value && (
              <div class="work-rematch__scope">
                <span>{bridgeT("shareAdmin.rematch.scope", "作用范围")}：</span>
                {(["representative", "all", "selected"] as const).map((mode) => (
                  <label key={mode} class="work-rematch__field">
                    <input
                      type="radio"
                      name="rematch-scope"
                      checked={scopeMode.value === mode}
                      onChange={() => (scopeMode.value = mode)}
                    />
                    <span>
                      {mode === "representative"
                        ? bridgeT("shareAdmin.rematch.scopeOne", "仅代表资源")
                        : mode === "all"
                          ? bridgeT("shareAdmin.rematch.scopeAll", "全部资源")
                          : bridgeT("shareAdmin.rematch.scopeSelected", "指定资源")}
                    </span>
                  </label>
                ))}
                <span>
                  {targetShareIds.value.length} / {identified.value.shareIds.length}{" "}
                  {bridgeT("shareAdmin.rematch.resourceCount", "个网盘资源")}
                </span>
              </div>
            )}
            {identified.value && scopeMode.value === "selected" && (
              <div class="work-rematch__fields">
                {identified.value.shareIds.map((shareId) => (
                  <label key={shareId} class="work-rematch__field">
                    <input
                      type="checkbox"
                      checked={selectedShareIds.value.includes(shareId)}
                      onChange={() => toggleShare(shareId)}
                    />
                    <span>{shareId.slice(0, 8)}</span>
                  </label>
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
                  {identified.value.edges.map((edge) => (
                    <label key={edge.id} class="work-rematch__field">
                      <input
                        type="checkbox"
                        checked={selectedEdgeIds.value.includes(edge.id)}
                        onChange={() => toggleEdge(edge.id)}
                      />
                      <span>
                        {edge.shareId.slice(0, 8)} · {edge.itemId.slice(0, 8)}
                        {edge.evidence === null ? bridgeT("shareAdmin.rematch.primaryEdge", "（主绑定）") : ""}
                      </span>
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div class="work-rematch__field-group work-rematch__danger">
              <div class="work-rematch__section-title">
                {bridgeT("shareAdmin.rematch.danger", "危险选项（默认关闭）")}
              </div>
              <label class="work-rematch__field">
                <input
                  type="checkbox"
                  checked={purgeForeignWorks.value}
                  onChange={(e: Event) => {
                    purgeForeignWorks.value = (e.target as HTMLInputElement).checked;
                  }}
                />
                <span>
                  {bridgeT("shareAdmin.rematch.purge", "清除未选中的全部绑定边（误配纠正时用）")}
                </span>
              </label>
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
