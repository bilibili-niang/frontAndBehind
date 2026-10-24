// 主题通路（OpenIt主题与外观系统.md §2.4）：跟随系统/浅色/深色三态走同一
// data-theme 属性，媒体查询只作为「跟随系统」档的事件源，不直接控样式。

export type ThemeMode = "system" | "light" | "dark";
export type ResolvedTheme = "light" | "dark";

const prefersDark = window.matchMedia("(prefers-color-scheme: dark)");

let currentMode: ThemeMode = "system";

export function resolveTheme(mode: ThemeMode): ResolvedTheme {
  return mode === "system" ? (prefersDark.matches ? "dark" : "light") : mode;
}

export function applyTheme(mode: ThemeMode): ResolvedTheme {
  currentMode = mode;
  document.documentElement.dataset.mode = mode;
  const resolved = resolveTheme(mode);
  document.documentElement.dataset.theme = resolved;
  return resolved;
}

export function currentThemeMode(): ThemeMode {
  return currentMode;
}

// 跟随系统档：系统深浅切换实时生效，无重启（主题文档 §2.2）
prefersDark.addEventListener("change", () => {
  if (currentMode === "system") {
    applyTheme("system");
  }
});

// 动效减弱默认跟随系统偏好（主题文档 §6）
const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

export function applyMotionPreference(): void {
  document.documentElement.dataset.motion = prefersReducedMotion.matches
    ? "reduced"
    : "full";
}

applyMotionPreference();
prefersReducedMotion.addEventListener("change", applyMotionPreference);
