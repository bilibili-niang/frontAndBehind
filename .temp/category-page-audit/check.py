# 只读排查：sharecategory 分类体系 vs sharetag 标签体系的数据实况（生产库 23303）
# 结论台账见同目录 readme.md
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
    database=env['DATABASE_NAME'], charset='utf8mb4')
cur = conn.cursor()

print('=== sharecategory 分类字典 ===')
cur.execute("SELECT id, name, slug, `order`, deletedAt FROM sharecategory ORDER BY `order`")
for r in cur.fetchall():
    print(r)

cur.execute("SELECT COUNT(*) FROM share WHERE categoryId IS NULL AND deletedAt IS NULL")
print('\n未挂分类的在库资源:', cur.fetchone()[0])

print('\n=== 各分类挂载资源数（在库） ===')
cur.execute("""SELECT c.name, COUNT(s.id)
FROM sharecategory c
LEFT JOIN share s ON s.categoryId = c.id AND s.deletedAt IS NULL
GROUP BY c.id, c.name ORDER BY 2 DESC""")
for r in cur.fetchall():
    print(r)

print('\n=== 标签体系规模 ===')
cur.execute("SELECT COUNT(*) FROM sharetag")
print('sharetag 标签数:', cur.fetchone()[0])
cur.execute("SELECT COUNT(*) FROM sharetagmap")
print('资源打标边数:', cur.fetchone()[0])
try:
    cur.execute("SELECT COUNT(*) FROM sharetagtype")
    print('标签类型数:', cur.fetchone()[0])
except Exception as e:
    print('sharetagtype:', e)

print('\n=== 标签类型清单 ===')
cur.execute("SELECT id, name FROM sharetagtype")
types = cur.fetchall()
for r in types:
    print(r)

print('\n=== C 端在库资源挂标分布（前 12） ===')
cur.execute("""SELECT t.name, COUNT(m.id)
FROM sharetag t
LEFT JOIN sharetagmap m ON m.tagId = t.id
LEFT JOIN share s ON s.id = m.shareId AND s.deletedAt IS NULL
WHERE s.id IS NOT NULL
GROUP BY t.id, t.name ORDER BY 2 DESC LIMIT 12""")
for r in cur.fetchall():
    print(r)

conn.close()
