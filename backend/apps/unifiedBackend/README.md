# Unified Backend

这是一个统一的后端入口项目，用于整合 crossPlatformBackend 和 fileManagerServer 两个项目的接口。

## 项目结构

```
unifiedBackend/
├── src/
│   ├── main.ts          # 项目入口
│   └── app/
│       └── index.ts     # 统一应用配置
├── package.json
├── tsconfig.json
├── .env                 # 环境变量配置
└── README.md
```

## 启动命令

### 开发环境
```bash
npm run dev
```

### 生产环境
```bash
npm run build
npm run prod
```

## 环境变量

在 `.env` 文件中配置：
- `PORT`: 服务端口，默认 3000

## 说明

当前项目提供了基础框架，后续可以根据需要整合两个项目的路由。由于两个项目有各自的依赖和配置，建议通过以下方式之一进行整合：

1. **路由前缀方式**: 将两个项目的路由挂载到不同的前缀下
2. **子进程方式**: 分别启动两个项目，通过反向代理统一入口
3. **代码重构**: 将两个项目的核心逻辑提取为公共模块，在统一项目中重新组织

## 健康检查

访问 `http://localhost:3000/health` 可以检查服务是否正常运行。
