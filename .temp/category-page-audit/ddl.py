# 分类体系退役 DDL 清理（生产库 122.51.117.18:23303，代码已部署验证后执行）
# 前置：分类退役代码已 push 并部署（c5f7c735，item-enrich 会话代提交推送，生产 health/list 验证过）
# 步骤：备份 → 删索引 → 删列（share / pan_crawl_task）→ 删表 → 复核
import json
import pymysql

env = {}
for line in open('backend/apps/crossPlatformBackend/.env.development', encoding='utf-8'):
    line = line.strip()
    if '=' in line and not line.startswith('#'):
        k, v = line.split('=', 1)
        env[k] = v

conn = pymysql.connect(
    host=env['DATABASE_HOST'], port=int(env['DATABASE_PORT']),
    user=env.get('DATABASE_USER', 'root'), password=env['DATABASE_PASSWORD'],
    database=env['DATABASE_NAME'], charset='utf8mb4', autocommit=False)
cur = conn.cursor()
backup = {}

print('=== ① 备份 ===')
cur.execute("SELECT * FROM sharecategory")
cols = [d[0] for d in cur.description]
backup['sharecategory_cols'] = cols
backup['sharecategory_rows'] = [dict(zip(cols, [str(x) for x in r])) for r in cur.fetchall()]
print('sharecategory 行:', json.dumps(backup['sharecategory_rows'], ensure_ascii=False))

cur.execute("SELECT COUNT(*) AS total, COUNT(DISTINCT categoryId) AS distinct_cat FROM share")
row = cur.fetchone()
print(f'share 共 {row[0]} 条，distinct categoryId {row[1]} 个')
backup['share_total'] = row[0]
backup['share_distinct_categoryId'] = row[1]

cur.execute("SHOW COLUMNS FROM pan_crawl_task LIKE 'categoryId'")
has_pt_col = cur.fetchone() is not None
print('pan_crawl_task.categoryId 列存在:', has_pt_col)
backup['pan_crawl_task_has_categoryId'] = has_pt_col

with open('.temp/category-page-audit/ddl-backup.json', 'w', encoding='utf-8') as f:
    json.dump(backup, f, ensure_ascii=False, indent=2)
print('备份已写 .temp/category-page-audit/ddl-backup.json')

print('\n=== ② DDL ===')
cur.execute("SHOW INDEX FROM share WHERE Key_name='idx_share_categoryId'")
if cur.fetchone():
    cur.execute("ALTER TABLE share DROP INDEX idx_share_categoryId")
    print('已删索引 idx_share_categoryId')
cur.execute("SHOW COLUMNS FROM share LIKE 'categoryId'")
if cur.fetchone():
    cur.execute("ALTER TABLE share DROP COLUMN categoryId")
    print('已删 share.categoryId 列')
if has_pt_col:
    cur.execute("ALTER TABLE pan_crawl_task DROP COLUMN categoryId")
    print('已删 pan_crawl_task.categoryId 列')
cur.execute("SHOW TABLES LIKE 'sharecategory'")
if cur.fetchone():
    cur.execute("DROP TABLE sharecategory")
    print('已删表 sharecategory')
conn.commit()

print('\n=== ③ 复核 ===')
cur.execute("SHOW COLUMNS FROM share LIKE '%categ%'")
print('share 残留 category 列:', cur.fetchall())
cur.execute("SHOW TABLES LIKE '%categ%'")
print('残留 category 表:', cur.fetchall())
cur.execute("SELECT COUNT(*) FROM share")
print('share 行数（应与备份一致）:', cur.fetchone()[0])
conn.close()
print('\nDDL 完成')
