// Worker 客户端：模块级单例（worker 只起一个），promise 按 id 配对。
// 语法包懒加载语义：init 返回 ok=false 表示该语言无语法包 → 前端走纯文本渲染。
import type { TokenSpan } from "./worker";

export type { TokenSpan };

type Pending = {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
};

let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, Pending>();

function ensureWorker(): Worker {
  if (worker) return worker;
  worker = new Worker(new URL("./worker.ts", import.meta.url), { type: "module" });
  worker.onmessage = (e: MessageEvent) => {
    const msg = e.data as { id?: number };
    if (typeof msg.id !== "number") return;
    const p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    p.resolve(msg);
  };
  worker.onerror = (e) => {
    for (const p of pending.values()) p.reject(new Error(e.message));
    pending.clear();
  };
  return worker;
}

function call<T>(payload: Record<string, unknown>): Promise<T> {
  const w = ensureWorker();
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (value: unknown) => void, reject });
    w.postMessage({ ...payload, id });
  });
}

export interface TokenizeResult {
  type: "tokens";
  startLine: number;
  spans: TokenSpan[][];
  upTo: number;
}

export async function initTokenizer(langId: string): Promise<boolean> {
  const msg = await call<{ type: string; ok?: boolean }>({ type: "init", langId });
  return msg.type === "ready" && msg.ok === true;
}

export async function tokenizeLines(startLine: number, lines: string[]): Promise<TokenizeResult | null> {
  const msg = await call<TokenizeResult & { type: string }>({ type: "tokenize", startLine, lines });
  if (msg.type !== "tokens") return null;
  return msg;
}

// 扩展名 → 语言 id（缺失 = 纯文本，不发 worker）
export const LANG_BY_EXT: Record<string, string> = {
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  cts: "typescript",
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  json: "json",
  md: "markdown",
  rs: "rust",
  py: "python",
  css: "css",
  html: "html",
  yml: "yaml",
  yaml: "yaml",
};

export function langByPath(path: string): string | null {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return LANG_BY_EXT[ext] ?? null;
}
