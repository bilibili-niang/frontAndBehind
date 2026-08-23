# adminBehind 数据库连接问题说明

## 问题现状

TypeScript 编译错误已修复，但现在遇到数据库连接问题：

```
[2026-06-12 16:17:35.744] 开始数据库自检和初始化...
[2026-06-12 16:17:35.745] 检查数据库连接...
[2026-06-12 16:17:35.868] ❌ 数据库连接失败:
[2026-06-12 16:17:35.868] 无法连接到数据库: SequelizeAccessDeniedError: Access denied for user 'root'@'localhost' (using password: YES)
```

## 数据库配置

当前 `.env` 文件中的数据库配置：

```env
DATABASE_NAME=birthdaydb_test
USER_NAME=root
DATABASE_PASSWORD=a3a40cf451d56314
DATABASE_PORT=3306
DATABASE_HOST=127.0.0.1
```

## 检查结果

✅ **MySQL 服务状态**: 正在运行（MySQL80 服务）  
✅ **MySQL 安装**: 已安装（版本 8.0.46）  
❌ **连接问题**: 配置文件中的密码不正确

## 问题原因

配置文件中的密码 `a3a40cf451d56314` 与本地 MySQL root 用户的实际密码不匹配。

## 解决方案

### 方案一：使用正确的 MySQL 密码
如果您知道本地 MySQL root 用户的密码，请修改 `.env` 文件中的 `DATABASE_PASSWORD` 配置项。

### 方案二：重置 MySQL root 密码
如果您忘记了 MySQL root 密码，可以按照以下步骤重置：

1. **停止 MySQL 服务**
   ```powershell
   net stop MySQL80
   ```

2. **以安全模式启动 MySQL**
   - 找到 MySQL 的安装目录（例如：`C:\runtime\mysql-8.0.46-winx64`）
   - 创建一个临时的配置文件或使用命令行参数跳过权限验证

3. **重置密码**
   - 连接到 MySQL 并执行密码重置命令

4. **重启 MySQL 服务**
   ```powershell
   net start MySQL80
   ```

**注意**：重置 MySQL 密码的具体步骤可能会因版本不同而有所差异，请参考 MySQL 官方文档。

### 方案三：创建数据库（连接成功后）
成功连接到 MySQL 后，执行以下命令创建数据库：
```sql
CREATE DATABASE IF NOT EXISTS birthdaydb_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
```

### 方案四：修改为其他数据库用户
如果您有其他可用的 MySQL 用户，也可以修改 `.env` 文件中的 `USER_NAME` 和 `DATABASE_PASSWORD` 使用其他用户。

## 验证步骤

修改配置后，重新运行 `adminBehind:dev` 命令，检查是否能正常连接数据库并启动服务。
