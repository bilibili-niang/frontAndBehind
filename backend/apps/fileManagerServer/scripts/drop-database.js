/**
 * 删除 FM_DB_NAME 指定的数据库
 * 使用方法: node scripts/drop-database.js
 */
const mysql = require('mysql2/promise');
const path = require('path');

// 从项目根目录加载 .env 文件
require('dotenv').config({ path: path.join(__dirname, '../.env') });

function getEnvVar(name) {
  const value = process.env[name];
  if (!value) {
    console.error(`错误: 环境变量 ${name} 未设置`);
    process.exit(1);
  }
  return value;
}

async function dropDatabase() {
  const dbName = getEnvVar('FM_DB_NAME');
  const host = getEnvVar('FM_DB_HOST');
  const port = parseInt(getEnvVar('FM_DB_PORT'));
  const user = getEnvVar('FM_DB_USER');
  const password = getEnvVar('FM_DB_PASSWORD');

  console.log(`准备删除数据库: ${dbName}`);
  console.log(`连接信息: ${user}@${host}:${port}`);

  const connection = await mysql.createConnection({
    host,
    port,
    user,
    password
  });

  try {
    await connection.execute(`DROP DATABASE IF EXISTS \`${dbName}\``);
    console.log(`✓ 数据库 ${dbName} 已删除`);
  } catch (error) {
    console.error('删除数据库失败:', error.message);
    process.exit(1);
  } finally {
    await connection.end();
  }
}

dropDatabase();
