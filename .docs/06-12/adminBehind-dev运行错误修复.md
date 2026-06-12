# adminBehind:dev 运行错误修复

## 1. 问题描述

运行 `adminBehind:dev` 命令时，程序报 TypeScript 编译错误，无法正常启动。

## 2. 报错信息

```
TSError: ⨯ Unable to compile TypeScript:
src/controller/Test/TestController.ts(49,21): error TS2345: Argument of type 'string' is not assignable to parameter of type 'LogContext'.
src/controller/Test/TestController.ts(50,18): error TS2345: Argument of type 'string' is not assignable to parameter of type 'LogContext'.
src/controller/Test/TestController.ts(51,22): error TS2345: Argument of type 'string' is not assignable to parameter of type 'LogContext'.
src/controller/Test/TestController.ts(52,19): error TS2345: Argument of type 'string' is not assignable to parameter of type 'LogContext'.
src/controller/Test/TestController.ts(53,20): error TS2345: Argument of type 'string' is not assignable to parameter of type 'LogContext'.
```

## 3. 问题原因分析

在 `src/controller/Test/TestController.ts` 文件中，`testConnection` 方法使用 `info()` 函数记录日志时，使用了类似 `console.log()` 的多参数调用方式：

```typescript
info('Method:', ctx.method)
info('URL:', ctx.url)
// ...
```

但是，根据 `src/config/log4j.ts` 中定义的函数签名：

```typescript
const info = (e: string, context?: LogContext) => {
  infoLogger.info(formatMessage(e, context))
  persistIfIllegal('info', e, context)
}
```

`info()` 函数只接受两个参数：第一个参数是消息字符串，第二个参数是可选的 `LogContext` 对象。因此，当传入多个字符串参数时，TypeScript 会报错，提示类型不匹配。

## 4. 修复方案

将多参数的 `info()` 调用改为使用模板字符串的单参数调用：

```typescript
info(`Method: ${ctx.method}`)
info(`URL: ${ctx.url}`)
info(`Headers: ${JSON.stringify(ctx.headers, null, 2)}`)
info(`Body: ${JSON.stringify(ctx.request.body, null, 2)}`)
info(`Query: ${JSON.stringify(ctx.query, null, 2)}`)
```

## 5. 修改文件

- **文件路径**: `d:\frontAndBehind\backend\apps\crossPlatformBackend\src\controller\Test\TestController.ts`

## 6. 修改代码行号

- 原第 49-53 行（有问题的代码）：
  ```typescript
  info('Method:', ctx.method)
  info('URL:', ctx.url)
  info('Headers:', JSON.stringify(ctx.headers, null, 2))
  info('Body:', JSON.stringify(ctx.request.body, null, 2))
  info('Query:', JSON.stringify(ctx.query, null, 2))
  ```

- 修改后第 49-53 行（修复后的代码）：
  ```typescript
  info(`Method: ${ctx.method}`)
  info(`URL: ${ctx.url}`)
  info(`Headers: ${JSON.stringify(ctx.headers, null, 2)}`)
  info(`Body: ${JSON.stringify(ctx.request.body, null, 2)}`)
  info(`Query: ${JSON.stringify(ctx.query, null, 2)}`)
  ```

## 7. 修复结果

修复后，TypeScript 编译错误已解决，程序可以正常编译并尝试启动（现在遇到的是数据库连接问题，这是另一个独立的问题）。
