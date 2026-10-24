/// <reference lib="webworker" />
// Tokenize worker（虚拟文本视图设计 §4）：vscode-textmate + oniguruma 在 Worker 内运行，
// 只 tokenize 视口送来的行；ruleStack 每 500 行存检查点（LRU 40），跳行 = 最近检查点续跑。
import { INITIAL, Registry, type IGrammar, type StateStack } from "vscode-textmate";
import onigPkg from "vscode-oniguruma";
import onigBin from "vscode-oniguruma/release/onig.wasm?arraybuffer";
import darkPlus from "@shikijs/themes/dark-plus";

// vscode-oniguruma 的导出名是 loadWASM（大写）且在 CJS default 命名空间下
const onig = (onigPkg as { default?: typeof onigPkg }).default ?? onigPkg;
const { loadWASM, createOnigScanner, createOnigString } = onig as unknown as {
  loadWASM: (data: ArrayBuffer) => void | Promise<void>;
  createOnigScanner: (sources: string[]) => unknown;
  createOnigString: (s: string) => unknown;
};

export type TokenSpan = [start: number, end: number, color: string, fontStyle: number];

export interface TokenizeResponse {
  type: "tokens";
  startLine: number;
  /** spans[i] 对应 startLine + i 行 */
  spans: TokenSpan[][];
  upTo: number;
}

const CHECKPOINT_EVERY = 500;
const CHECKPOINT_LRU = 40;

const langLoaders: Record<string, () => Promise<{ default: object }>> = {
  typescript: () => import("@shikijs/langs/typescript"),
  javascript: () => import("@shikijs/langs/javascript"),
  json: () => import("@shikijs/langs/json"),
  markdown: () => import("@shikijs/langs/markdown"),
  rust: () => import("@shikijs/langs/rust"),
  python: () => import("@shikijs/langs/python"),
  css: () => import("@shikijs/langs/css"),
  html: () => import("@shikijs/langs/html"),
  yaml: () => import("@shikijs/langs/yaml"),
};

let registry: Registry | null = null;
let rawGrammar: object | null = null;
let grammar: IGrammar | null = null;
let currentLang = "";

// 连续区间：上次 tokenize 的终点行与其 ruleStack（快速路径）
let liveEnd = -1;
let liveStack: StateStack = INITIAL;
// 检查点：行号（500 的倍数）→ 该行处理完的 ruleStack
const checkpoints = new Map<number, StateStack>();

async function ensureRegistry(): Promise<Registry> {
  if (registry) return registry;
  await loadWASM(onigBin as ArrayBuffer);
  registry = new Registry({
    onigLib: Promise.resolve({ createOnigScanner, createOnigString }),
    loadGrammar: async () => rawGrammar as import("vscode-textmate").IRawGrammar | null,
  });
  return registry;
}

async function loadLang(langId: string): Promise<boolean> {
  if (grammar && currentLang === langId) return true;
  const loader = langLoaders[langId];
  if (!loader) return false;
  // shiki v3 的 langs 导出是 [grammar] 数组形态，取 [0]；themes 是直接对象
  const input = (await loader()).default as object | object[];
  rawGrammar = Array.isArray(input) ? (input[0] ?? null) : input;
  grammar = await (await ensureRegistry()).loadGrammar(`scope.${langId}`);
  currentLang = langId;
  liveEnd = -1;
  liveStack = INITIAL;
  checkpoints.clear();
  return grammar !== null;
}

// —— 主题 scope 匹配（M2 切片：末段对齐 + 祖先链前段对齐打分，规则序 tiebreak） ——
interface ThemeRule {
  selectors: string[][];
  color: string;
  fontStyle: number;
}
const FONT_ITALIC = 1;
const FONT_BOLD = 2;
let themeRules: ThemeRule[] = [];

function buildTheme(raw: {
  tokenColors?: { scope?: string | string[]; settings?: { foreground?: string; fontStyle?: string } }[];
}): void {
  themeRules = [];
  for (const entry of raw.tokenColors ?? []) {
    const scopes = typeof entry.scope === "string" ? [entry.scope] : (entry.scope ?? []);
    for (const scope of scopes) {
      themeRules.push({
        selectors: scope.split(",").map((s) => s.trim().split(/\s+/)),
        color: entry.settings?.foreground ?? "",
        fontStyle:
          (entry.settings?.fontStyle?.includes("italic") ? FONT_ITALIC : 0) |
          (entry.settings?.fontStyle?.includes("bold") ? FONT_BOLD : 0),
      });
    }
  }
}

function scopeMatchesSelectorPart(part: string, scope: string): boolean {
  return scope === part || scope.startsWith(`${part}.`);
}

/** 选择器打分：末段对齐 token scopes（自最特异向祖先找），前段沿祖先链对齐；0 = 不匹配 */
function selectorScore(selector: string[], scopes: string[]): number {
  const last = selector[selector.length - 1];
  if (!last) return 0;
  for (let i = scopes.length - 1; i >= 0; i--) {
    if (!scopeMatchesSelectorPart(last, scopes[i] ?? "")) continue;
    let score = selector.length * 10;
    let ancestor = i - 1;
    let matched = true;
    for (let k = selector.length - 2; k >= 0; k--) {
      const part = selector[k];
      let found = false;
      while (ancestor >= 0) {
        if (scopeMatchesSelectorPart(part, scopes[ancestor] ?? "")) {
          found = true;
          ancestor--;
          break;
        }
        ancestor--;
      }
      if (!found) {
        matched = false;
        break;
      }
      score += 1;
    }
    if (matched) return score;
  }
  return 0;
}

function resolveStyle(scopes: string[]): { color: string; fontStyle: number } {
  let best = { score: 0, color: "", fontStyle: 0 };
  for (const rule of themeRules) {
    for (const selector of rule.selectors) {
      const score = selectorScore(selector, scopes);
      if (score > best.score) {
        best = { score, color: rule.color, fontStyle: rule.fontStyle };
      }
    }
  }
  return { color: best.color, fontStyle: best.fontStyle };
}

function tokenSpans(
  tokens: { startIndex: number; endIndex: number; scopes: string[] }[],
): TokenSpan[] {
  const spans: TokenSpan[] = [];
  for (const t of tokens) {
    if (t.endIndex <= t.startIndex) continue;
    const { color, fontStyle } = resolveStyle(t.scopes);
    spans.push([t.startIndex, t.endIndex, color, fontStyle]);
  }
  return spans;
}

async function handleTokenize(startLine: number, lines: string[]): Promise<TokenizeResponse> {
  if (!grammar) throw new Error("grammar not loaded");
  const g = grammar;

  // 栈恢复：快速路径（续区间）→ 最近检查点续跑（≤499 行）→ INITIAL
  let stack: StateStack;
  if (startLine === liveEnd) {
    stack = liveStack;
  } else {
    const bucket = Math.floor(startLine / CHECKPOINT_EVERY) * CHECKPOINT_EVERY;
    const restored = checkpoints.get(bucket);
    stack = restored ?? INITIAL;
    for (let l = bucket; l < startLine; l++) {
      stack = g.tokenizeLine("", stack).ruleStack;
    }
  }

  const spans: TokenSpan[][] = [];
  const stacksAfter: StateStack[] = [];
  let cursor = startLine;
  for (const line of lines) {
    const r = g.tokenizeLine(line, stack);
    stack = r.ruleStack;
    stacksAfter.push(stack);
    spans.push(tokenSpans(r.tokens));
    cursor += 1;
  }

  // 每 500 行边界存检查点（该行处理完的栈）
  for (
    let mark = Math.ceil(startLine / CHECKPOINT_EVERY) * CHECKPOINT_EVERY;
    mark <= cursor;
    mark += CHECKPOINT_EVERY
  ) {
    checkpoints.set(mark, (stacksAfter[mark - 1 - startLine] ?? stack).clone());
  }
  while (checkpoints.size > CHECKPOINT_LRU) {
    const oldest = checkpoints.keys().next().value;
    if (oldest === undefined) break;
    checkpoints.delete(oldest);
  }
  liveEnd = cursor;
  liveStack = stack;

  return { type: "tokens", startLine, spans, upTo: cursor };
}

self.onmessage = async (e: MessageEvent) => {
  const msg = e.data as {
    type: string;
    langId?: string;
    startLine?: number;
    lines?: string[];
    id?: number;
  };
  try {
    if (msg.type === "init" && msg.langId) {
      buildTheme(darkPlus as Parameters<typeof buildTheme>[0]);
      const ok = await loadLang(msg.langId);
      self.postMessage({ type: "ready", langId: msg.langId, ok, id: msg.id });
      return;
    }
    if (msg.type === "tokenize" && typeof msg.startLine === "number" && msg.lines) {
      const resp = await handleTokenize(msg.startLine, msg.lines);
      self.postMessage({ ...resp, id: msg.id });
      return;
    }
    self.postMessage({ type: "error", message: `unknown message type: ${String(msg.type)}`, id: msg.id });
  } catch (err) {
    self.postMessage({ type: "error", message: String(err), id: msg.id });
  }
};
