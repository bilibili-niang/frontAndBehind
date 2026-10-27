/**
 * Admin Share List - 列表页私有常量与纯函数
 *
 * 自 index.tsx 拆出（纯移动）：提取码派生态 + 表头列筛选工具
 */
import { LINK_STATUS } from "@/constants/share";
import type { ShareItem } from "@/api/share";

/**
 * 提取码状态派生（提取码列展示与表头过滤同构）。
 * 决策树（按序判定，字段全部来自列表现有数据）：
 * 1. extractCode 有值 → 已有码，无需处理
 * 2. hasTree（fileTree.tree 非空，0929 列表瘦列后由后端投影布尔）→ 能拿到资源树 = 分享当前可直接访问（免码分享探测天然建树）→ 免码
 * 3. linkStatus=2 失效 → 链接已死
 * 4. linkStatus=1 且无树无码 → 缺码（活链但被锁：需码未解锁才拿不到树；提码找回功能已下线，仅作数据质量标记）
 * 5. 其余（0 未检测 / 3 检测异常）→ 待检测，先跑链接检测再判
 */
interface CodeStatusView {
  label: string;
  color: string;
}

export const deriveCodeStatus = (record: ShareItem): CodeStatusView => {
  if (record.extractCode)
    return { label: record.extractCode, color: "success" };
  // 0929 瘦列：列表不返回 fileTree 全文，tree 存在性由后端 hasTree 布尔投影（详情仍带完整 fileTree）
  if (record.hasTree || record.fileTree?.tree)
    return { label: "免码", color: "default" };
  if (record.linkStatus === LINK_STATUS.INVALID)
    return { label: "失效", color: "default" };
  if (record.linkStatus === LINK_STATUS.VALID)
    return { label: "缺码", color: "warning" };
  return { label: "待检测", color: "default" };
};

// 提取码列头过滤选项（派生态，与后端 codeStatus 白名单/前端 deriveCodeStatus 三方同构）
export const CODE_STATUS_FILTER_OPTIONS = [
  { value: "has_code", label: "有提取码" },
  { value: "free", label: "免码" },
  { value: "missing", label: "缺码" },
  { value: "invalid", label: "失效" },
  { value: "unchecked", label: "待检测" },
];

export const toColumnFilters = (
  options: { value: string | number; label: string }[],
) => options.map((o) => ({ text: o.label, value: o.value }));
