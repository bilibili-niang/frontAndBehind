/**
 * 市场情报展示常量（市场情报自动化 Workflow，需求 §6 / 附录 C.7）
 * 展示层单一来源：文案 + 色板 META（前端专属）。
 * 方向键/基准 secid/动作/信心 真源自 2026-11-19 迁入 @zandian/contracts（P1 契约化批次），
 * 此处 re-export 维持既有 import 路径零改动。
 * ⚠️ 红涨绿跌（A股口径，用户明确要求）：POSITIVE=红、NEGATIVE=绿，勿反。
 */
import { DIRECTION_BENCHMARKS, MARKET_DIRECTIONS as DIRECTION_KEYS } from '@zandian/contracts'

// ============ 方向 ============

export interface MarketDirectionOption {
  key: string;
  label: string;
}

export const MARKET_DIRECTIONS: readonly MarketDirectionOption[] = [
  { key: "tech", label: "科技" },
  { key: "bond_dividend_lowvol", label: "国债&红利低波" },
  { key: "pan_market", label: "全市场ETF" }
];

export type MarketDirectionKey = string;

export { DIRECTION_BENCHMARKS }

export const DIRECTION_META: Record<string, { label: string; benchmark: string; benchmarkName: string }> = {
  tech: { label: "科技", benchmark: "1.000688", benchmarkName: "科创50指数" },
  bond_dividend_lowvol: { label: "国债&红利低波", benchmark: "2.H30269", benchmarkName: "红利低波指数" },
  // 全景采集方向（2026-11-10 扩收录）：Top 500 ETF 只采行情，无基准锚、无研判
  pan_market: { label: "全市场ETF", benchmark: "", benchmarkName: "" }
};

// 方向键集哨兵（contracts 真源 vs 前端展示清单——label 属展示层留本地，键集必须一致）
void DIRECTION_KEYS;


// ============ 红涨绿跌 ============
// 色值收敛为 CSS 变量（common.scss :root 的 --market-up/down/flat，A 股口径亮暗同值）；
// DOM 侧经 changeTone 产出 data-change 档位由页面 scss 控色，禁止行内 style 传色
// （.docs/11-12/代码审查问题修复需求.md P5）

export type ChangeTone = "up" | "down" | "flat";

/** 涨跌档位：涨=up红 / 跌=down绿 / 平与无值=flat灰（A股口径） */
export const changeTone = (v: number | null | undefined): ChangeTone =>
  v === null || v === undefined || v === 0 ? "flat" : v > 0 ? "up" : "down";

/** 涨跌幅展示：+0.08% / -1.20%（带符号两位小数） */
export const changeText = (v: number | null | undefined): string =>
  v === null || v === undefined ? "--" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;

/**
 * fundsuggest 候选 → 标的类型（2026-11-16 审查修复 #10）
 * category 实测为粗粒度（东财 ETF 也标「基金」，fixture 20/20）——以代码前缀为主：
 * 5 开头 = 场内基金(etf)；category 含「股」= 股票；其余（0/6 开头股与场外基金无法
 * 按码区分）= fund。type 只驱动持仓穿透白名单（etf）与类型标签——保守漏穿透，
 * 绝不把股票当 ETF 拉持仓（原 watch 页硬编码 etf 即此错）。
 */
export const symbolTypeOf = (code: string, category?: string | null): string => {
  if (code.startsWith("5")) return "etf";
  if (category && category.includes("股")) return "stock";
  return "fund";
};

// ============ 金额档位（§10：单笔几百/几千，上限 3000） ============

export const AMOUNT_LADDER = [500, 1000, 2000, 3000] as const;
export const MAX_AMOUNT = 3000;

// ============ 研判 META ============

export const ACTION_META: Record<string, { label: string; color: string }> = {
  buy: { label: "买入", color: "red" },
  reduce: { label: "减仓", color: "green" },
  hold: { label: "观望", color: "default" }
};

export const CONVICTION_META: Record<string, { label: string; color: string }> = {
  high: { label: "强", color: "red" },
  medium: { label: "中", color: "orange" },
  low: { label: "弱", color: "default" }
};

export const SLOT_META: Record<string, { label: string }> = {
  am: { label: "盘前预测" },
  pm: { label: "晚间复盘" }
};

const HIT_META: Record<string, { label: string; color: string }> = {
  hit: { label: "命中", color: "success" },
  miss: { label: "未中", color: "error" },
  pending: { label: "待回填", color: "default" }
};

export const hitMeta = (hit: boolean | null | undefined): { label: string; color: string } =>
  hit === true ? HIT_META.hit : hit === false ? HIT_META.miss : HIT_META.pending;

// ============ 数据源 META ============

export const SOURCE_NAME_META: Record<string, string> = {
  eastmoney: "东方财富",
  tencent: "腾讯行情",
  sina: "新浪行情",
  fund: "东财基金",
  cls: "财联社",
  wallstreetcn: "华尔街见闻",
  jin10: "金十数据",
  sina7x24: "新浪 7×24"
};

export const sourceName = (key: string | null | undefined): string =>
  (key && SOURCE_NAME_META[key]) || key || "--";
