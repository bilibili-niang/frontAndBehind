import { defineConfig } from 'vite';
import vue from '@vitejs/plugin-vue';
import vueJsx from '@vitejs/plugin-vue-jsx';
import { createRequire } from 'module';
import { resolve } from 'path';
import { fileURLToPath } from 'url';
import path from "node:path";

// vite-plugin-monaco-editor 是 CJS 包，ESM 默认导入会拿到整个 exports 对象
// 使用 createRequire 显式加载 default 导出
const require = createRequire(import.meta.url);
const monacoEditor = require('vite-plugin-monaco-editor').default;
// packages 目录的绝对路径
var packagesPath = fileURLToPath(new URL('../../packages', import.meta.url));
var packagesStylesPath = fileURLToPath(new URL('../../packages/styles/src', import.meta.url));
var appStylesPath = fileURLToPath(new URL('./src/styles', import.meta.url));
export default defineConfig({
    plugins: [
        vue(),
        vueJsx(),
        monacoEditor({
            languageWorkers: ['editorWorkerService']
        })
    ],
    resolve: {
        alias: {
            '@': resolve(__dirname, 'src'),
            '@pkg': packagesPath,
            'ant-design-vue': resolve(packagesPath, 'ui/node_modules/ant-design-vue'),
            '@ant-design/icons-vue': resolve(packagesPath, 'ui/node_modules/@ant-design/icons-vue')
        }
    },
    server: {
        port: 5174,
        allowedHosts: ['declaratory-triatomically-anika.ngrok-free.dev'],
        fs: {
            // 允许访问工作区 packages 源码
            allow: [
                fileURLToPath(new URL('../..', import.meta.url)),
                packagesPath
            ]
        },
        proxy: {
            '/api': {
                target: 'http://localhost:30999',
                changeOrigin: true
            }
        }
    },
    css: {
        preprocessorOptions: {
            scss: {
                api: 'legacy',
                silenceDeprecations: ['legacy-js-api', 'import', 'global-builtin'],
                // 使用 file URL 避免 Windows 绝对路径在 Sass import 中解析失败
                additionalData: [
                    "@import 'file:///".concat(path.join(packagesStylesPath, 'variables/index.scss').replace(/\\/g, '/'), "';"),
                    "@import 'file:///".concat(path.join(appStylesPath, 'design-tokens.scss').replace(/\\/g, '/'), "';")
                ].join('\n')
            }
        }
    },
    build: {
        outDir: 'dist',
        sourcemap: false
    }
});
