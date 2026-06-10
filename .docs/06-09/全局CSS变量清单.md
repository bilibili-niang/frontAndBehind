/**
 * 全局 CSS 自定义属性（CSS Variables）清单
 *
 * 采集来源：浏览器 :root 元素运行时计算值
 * 采集地址：http://localhost:3300/pkg-admin/
 * 采集时间：2026-06-09
 *
 * 分类说明：
 *   --ice-color-*     ICE UI 组件库颜色变量
 *   --v-color-*       Vuetify 风格变量（注意：实际已存在于运行时！）
 *   --color-*         基础文本/边框颜色
 *   --ui-*            UI 组件专用变量
 *   --text-*          文本尺寸/行高
 *   --radius-*        圆角
 *   --font-*          字体
 *   --tw-*            Tailwind CSS 内部变量（自动生成，勿直接使用）
 */

/* ========================================
   一、ICE UI 颜色系统 (--ice-color-*)
   ======================================== */

/* 背景色 (bg) */
--ice-color-bg-50:    #fdfdfd;
--ice-color-bg-100:  #fcfcfc;
--ice-color-bg-200:  #fafafa;
--ice-color-bg-300:  #ffffff;
--ice-color-bg-400:  #f6f6f6;
--ice-color-bg-500:  #f2f2f2;
--ice-color-bg-600:  #f1f3f5;
--ice-color-bg-700:  #e9ecef;
--ice-color-bg-800:  #dee2e6;    /* 深色背景 */
--ice-color-bg-900:  #dde1e3;
--ice-color-bg-950:  #d8d8d8;

/* 主色调 (primary) - blue 系列 */
--ice-color-primary:          #3b82f6;
--ice-color-primary-text:     rgba(0, 0, 0, 0.87);
--ice-color-primary-50:       #eff6ff;
--ice-color-primary-100:      #dbeafe;
--ice-color-primary-200:      #bfdbfe;
--ice-color-primary-300:      #93c5fd;
--ice-color-primary-400:      #60a5fa;
--ice-color-primary-500:      #3b82f6;
--ice-color-primary-600:      #2563eb;
--ice-color-primary-700:      #1d4ed8;
--ice-color-primary-800:      #1e40af;
--ice-color-primary-900:      #1e3a8a;
--ice-color-primary-950:      #172554;

/* 主色透明度阶梯 (primary-01 ~ primary-09) */
--ice-color-primary-01: rgba(59, 130, 246, 0.1);
--ice-color-primary-02: rgba(59, 130, 246, 0.2);
--ice-color-primary-03: rgba(59, 130, 246, 0.3);
--ice-color-primary-04: rgba(59, 130, 246, 0.4);
--ice-color-primary-05: rgba(59, 130, 246, 0.5);
--ice-color-primary-06: rgba(59, 130, 246, 0.6);
--ice-color-primary-07: rgba(59, 130, 246, 0.7);
--ice-color-primary-08: rgba(59, 130, 246, 0.8);
--ice-color-primary-09: rgba(59, 130, 246, 0.9);

/* 危险色 (danger) */
--ice-color-danger:        #eb2f06;
--ice-color-danger-hover:  rgba(235, 47, 6, 0.7);
--ice-color-danger-active: #cf1322;

/* Modal 偏移量 */
--ice-modal-offset-top:    100px;
--ice-modal-offset-extra:  160px;


/* ========================================
   二、Vuetify 风格变量 (--v-color-*)
   注意：这些变量在运行时实际存在！
   与 --ice-color-bg-* 完全对称
   ======================================== */

--v-color-bg-50:   #fdfdfd;
--v-color-bg-100:  #fcfcfc;
--v-color-bg-200:  #fafafa;
--v-color-bg-300:  #ffffff;
--v-color-bg-400:  #f6f6f6;
--v-color-bg-500:  #f2f2f2;
--v-color-bg-600:  #f1f3f5;
--v-color-bg-700:  #e9ecef;
--v-color-bg-800:  #dee2e6;
--v-color-bg-900:  #dde1e3;
--v-color-bg-950:  #d8d8d8;

--v-theme-primary: rgb(33 150 243);


/* ========================================
   三、基础颜色 (--color-*)
   ======================================== */

/* 文本颜色 */
--color-text-base:      rgba(0, 0, 0, 0.87);   /* 主文本 */
--color-text-secondary: rgba(0, 0, 0, 0.6);    /* 次要文本 */
--color-text-tertiary:  rgba(0, 0, 0, 0.5);    /* 三级文本 */
--color-text-disabled:  rgba(0, 0, 0, 0.38);   /* 禁用文本 */

/* 边框颜色 */
--color-border-base:      #e5e4e4;             /* 主边框 */
--color-border-secondary: #f2f5f7;             /* 次边框 */
--color-border-split:     #edf0f2;             /* 分割线 */

/* 纯色 */
--color-white: #fff;
--color-black: #000;

/* 调色板 (color-1 ~ color-10, blue 阶梯) */
--color-1:  rgb(227 242 253);   /* 最浅 */
--color-2:  rgb(187 222 251);
--color-3:  rgb(144 202 249);
--color-4:  rgb(100 181 246);
--color-5:  rgb(66 165 245);
--color-6:  rgb(33 150 243);
--color-7:  rgb(30 136 229);
--color-8:  rgb(25 118 210);
--color-9:  rgb(21 101 192);
--color-10: rgb(13 71 161);      /*最深 */

/* Blue 色阶 */
--color-blue-50:  oklch(97% 0.014 254.604);
--color-blue-500: oklch(62.3% 0.214 259.815);
--color-blue-600: oklch(54.6% 0.245 262.881);

/* Gray 色阶 */
--color-gray-50:  oklch(98.5% 0.002 247.839);
--color-gray-200: oklch(92.8% 0.006 264.531);
--color-gray-300: oklch(87.2% 0.01 258.338);
--color-gray-500: oklch(55.1% 0.027 264.364);
--color-gray-600: oklch(44.6% 0.03 256.802);
--color-gray-700: oklch(37.3% 0.034 259.733);
--color-gray-800: oklch(27.8% 0.033 256.848);
--color-gray-900: oklch(21% 0.034 264.665);

/* Indigo */
--color-indigo-100: oklch(93% 0.034 272.788);


/* ========================================
   四、UI 组件变量 (--ui-*)
   ======================================== */

/* 基础 */
--ui-bg:              #ffffff;
--ui-bg-hover:        rgba(0, 0, 0, 0.03);
--ui-bg-lighten-2:     #f7f7f7;
--ui-bg-lighten-4:     #f2f2f2;
--ui-popup-bg:        #fff;
--ui-text:            rgba(0, 0, 0, 0.87);
--ui-border-color:    #e5e4e4;

/* Glass 效果 */
--ui-glass-bg:              #ffffff;
--ui-glass-bg-active:       #f2f2f2;
--ui-glass-bg-hover:        #f7f7f7;
--ui-glass-blur:            0px;
--ui-glass-border:          #e5e4e4;
--ui-glass-border-strong:   #d9d9d9;
--ui-glass-shadow:          0 4px 12px rgba(15, 23, 42, 0.08);
--ui-glass-shadow-hover:     0 6px 16px rgba(15, 23, 42, 0.1);

/* 阴影 */
--ui-shadow-soft:           0 0 4px rgba(15, 23, 42, 0.2);
--ui-shadow-soft-hover:     0 0 6px rgba(15, 23, 42, 0.25);
--ui-overlay-soft:          rgba(15, 23, 42, 0.12);

/* Accent 渐变 */
--ui-accent-gradient-start: #60a5fa;
--ui-accent-gradient-end:   #1d4ed8;
--ui-accent-shadow:          0 2px 12px color-mix(in srgb, #3b82f6 32%, rgba(15, 23, 42, 0.08));
--ui-accent-shadow-hover:    0 8px 25px color-mix(in srgb, #3b82f6 40%, rgba(15, 23, 42, 0.08));

/* Switch */
--ui-switch-bg:      rgba(0, 0, 0, 0.05);
--ui-switch-bg-hover: rgba(0, 0, 0, 0.1);


/* ========================================
   五、圆角 (--radius-*)
   ======================================== */

--radius-sm: 0.25rem;  /* 4px */
--radius-md: 0.375rem; /* 6px */
--radius-lg: 0.5rem;   /* 8px */
--radius-xl: 0.75rem;  /* 12px */
--border-radious: 9px; /* 注意：拼写有误但实际存在 */


/* ========================================
   六、字体 (--font-*)
   ======================================== */

--font-sans: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
--font-mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;
--default-font-family: ui-sans-serif, system-ui, sans-serif, "Apple Color Emoji", "Segoe UI Emoji", "Segoe UI Symbol", "Noto Color Emoji";
--default-mono-font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace;

--font-weight-medium:  500;
--font-weight-semibold: 600;
--font-weight-bold:     700;


/* ========================================
   七、文本尺寸 (--text-*)
   ======================================== */

--text-xs:   0.75rem;   /* 12px */  --text-xs--line-height:   calc(1 / 0.75);
--text-sm:   0.875rem;  /* 14px */  --text-sm--line-height:   calc(1.25 / 0.875);
--text-base: 1rem;      /* 16px */  --text-base--line-height: calc(1.5 / 1);
--text-lg:   1.125rem;  /* 18px */  --text-lg--line-height:    calc(1.75 / 1.125);
--text-xl:   1.25rem;   /* 20px */  --text-xl--line-height:    calc(1.75 / 1.25);
--text-2xl:  1.5rem;    /* 24px */  --text-2xl--line-height:  calc(2 / 1.5);
--text-4xl:  2.25rem;   /* 36px */  --text-4xl--line-height:  calc(2.5 / 2.25);


/* ========================================
   八、过渡与动画
   ======================================== */

--default-transition-duration:       150ms;
--default-transition-timing-function: cubic-bezier(0.4, 0, 0.2, 1);
--ease-out:   cubic-bezier(0, 0, 0.2, 1);
--ease-in-out: cubic-bezier(0.4, 0, 0.2, 1);


/* ========================================
   九、模糊与间距
   ======================================== */

--blur-sm: 8px;
--blur-md: 12px;
--spacing: 0.25rem;   /* 4px */
--container-4xl: 56rem;


/* ========================================
   十、Tailwind CSS 内部变量 (--tw-*)
   ⚠️ 自动生成，勿在业务代码中直接使用
   ======================================== */

--tw-border-style: solid;
--tw-drop-shadow-alpha: 100%;
--tw-gradient-from-position: 0%;
--tw-gradient-from: rgba(0, 0, 0, 0);
--tw-gradient-to-position: 100%;
--tw-gradient-to: rgba(0, 0, 0, 0);
--tw-gradient-via-position: 50%;
--tw-gradient-via: rgba(0, 0, 0, 0);
--tw-inset-ring-shadow: 0 0 #0000;
--tw-inset-shadow-alpha: 100%;
--tw-inset-shadow: 0 0 #0000;
--tw-ring-offset-color: #fff;
--tw-ring-offset-shadow: 0 0 #0000;
--tw-ring-offset-width: 0px;
--tw-ring-shadow: 0 0 #0000;
--tw-shadow-alpha: 100%;
--tw-shadow: 0 0 #0000;
--tw-space-y-reverse: 0;
--tw-translate-x: 0;
--tw-translate-y: 0;
--tw-translate-z: 0;
