import { createApp } from "vue";
import App from "./App.vue";
import "./design/tokens.scss";
import { applyTheme, type ThemeMode } from "./design/theme";

// FOUC 链路：Rust initialization_script（settings 真源）→ index.html 内联
// （纯浏览器 dev）→ 这里接管运行期切换。注入值缺失即契约默认 system。
const injected = (window as { __OPEN_IT_THEME_MODE__?: ThemeMode })
  .__OPEN_IT_THEME_MODE__;
applyTheme(injected ?? "system");

createApp(App).mount("#app");
