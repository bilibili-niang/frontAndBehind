/**
 * 市场情报展示常量（市场情报自动化 Workflow，需求 §6 / 附录 C.7）
 * 展示层单一来源：文案 + 色板 META（前端专属，后端枚举真源在 MarketService.ts）。
 * ⚠️ 红涨绿跌（A股口径，用户明确要求）：POSITIVE=红、NEGATIVE=绿，勿反。
 */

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

export const DIRECTION_META: Record<string, { label: string; benchmark: string; benchmarkName: string }> = {
  tech: { label: "科技", benchmark: "1.000688", benchmarkName: "科创50指数" },
  bond_dividend_lowvol: { label: "国债&红利低波", benchmark: "2.H30269", benchmarkName: "红利低波指数" },
  // 全景采集方向（2026-11-10 扩收录）：Top 500 ETF 只采行情，无基准锚、无研判
  pan_market: { label: "全市场ETF", benchmark: "", benchmarkName: "" }
};

/** 全景方向判定：只采集不研判（无 benchmark/outlook，研判页该方向恒为空态） */
export const isPanMarket = (direction: string): boolean => direction === "pan_market";

// ============ 红涨绿跌 ============

/** 涨=红（A股口径） */
export const POSITIVE_COLOR = "#f5222d";
/** 跌=绿 */
export const NEGATIVE_COLOR = "#52c41a";
/** 平/无值 */
export const NEUTRAL_COLOR = "#8c8c8c";

export const changeColor = (v: number | null | undefined): string =>
  v === null || v === undefined || v === 0 ? NEUTRAL_COLOR : v > 0 ? POSITIVE_COLOR : NEGATIVE_COLOR;

/** 涨跌幅展示：+0.08% / -1.20%（带符号两位小数） */
export const changeText = (v: number | null | undefined): string =>
  v === null || v === undefined ? "--" : `${v > 0 ? "+" : ""}${v.toFixed(2)}%`;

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

export const HIT_META: Record<string, { label: string; color: string }> = {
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
