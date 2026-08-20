/* eslint-env node */
module.exports = {
  root: true,
  env: {
    node: true,
    es2022: true
  },
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module'
  },
  extends: ['eslint:recommended'],
  ignorePatterns: [
    'dist/',
    'node_modules/',
    '.log/',
    'src/upload/',
    'scripts/',
    // TypeScript 文件由 tsc / vue-tsc 校验，避免与 TS 语法混用导致误报
    '**/*.ts',
    '**/*.tsx'
  ],
  rules: {
    'no-console': 'off',
    'no-unused-vars': 'off',
    'no-empty': ['error', { allowEmptyCatch: true }]
  }
}
