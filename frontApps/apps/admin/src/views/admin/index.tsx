/**
 * 运营管理父级页（/admin）：为 views/admin 目录下的页面（定时任务/分享健康度/市场行情五页）
 * 提供菜单分组名，进入即跳组内首个子路由（定时任务）。
 */
import { defineComponent } from "vue";
import type { RouteMeta } from "@/router/routeMeta";

export const routeMeta: RouteMeta = {
  title: "运营管理",
  icon: "analysis",
  order: 10,
  requiresAuth: true,
  role: "admin",
  // 留空字符串表示自动跳转到本目录排序最靠前的子路由（auto.ts redirect 机制）
  redirect: ""
};

export default defineComponent({
  name: "AdminIndex",
  setup() {
    return () => null;
  }
});
