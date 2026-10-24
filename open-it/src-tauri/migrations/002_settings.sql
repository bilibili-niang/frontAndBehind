-- 应用设置 KV（唯一真源：OpenIt设置页完整清单.md §3；value 一律 JSON 字符串）
CREATE TABLE IF NOT EXISTS settings (
  key   TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
