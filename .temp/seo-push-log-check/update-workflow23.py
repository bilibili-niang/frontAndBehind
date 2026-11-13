# -*- coding: utf-8 -*-
"""
workflow_definition #23 数据变更（需求 §3 包含项 7，2026-11-13）：
seoPushEngines 节点 engines 由 'google_sitemap'（废弃端点）改为 'indexnow'
（生产唯一有凭证的引擎——env 探针实测 INDEXNOW_KEY set，Bing/Yandex ABSENT、百度 token 空）。

安全：
1. 变更前把原 nodes JSON 全量备份到同目录 workflow23-nodes-backup-20261113.json
2. 仅 UPDATE id=23 单行、参数化写入
3. 读回验证并打印

用法：
  python update-workflow23.py              # 默认改为 indexnow
  python update-workflow23.py google_sitemap  # 失败语义验证用（临时）
运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/update-workflow23.py
"""
import json
import os
import sys
import time
import pymysql

TARGET_ENGINES = sys.argv[1] if len(sys.argv) > 1 else 'indexnow'

HOST = '122.51.117.18'
PORT = 23303
USER = 'root'
PWD = 'mysql_azHdJz'
DB = 'admin_project'
DEF_ID = 23
BACKUP = os.path.join(
    os.path.dirname(os.path.abspath(__file__)),
    'workflow23-nodes-backup-%s.json' % time.strftime('%Y%m%d-%H%M%S'),
)


def main():
    conn = pymysql.connect(
        host=HOST, port=PORT, user=USER, password=PWD,
        database=DB, connect_timeout=15, charset='utf8mb4',
    )
    cur = conn.cursor()

    # 1. 读原值
    cur.execute(
        'SELECT nodes, updatedAt FROM workflow_definition WHERE id = %s',
        (DEF_ID,),
    )
    row = cur.fetchone()
    if not row:
        raise SystemExit('id=23 不存在，中止')
    nodes_raw, updated_at = row
    if isinstance(nodes_raw, (dict, list)):
        nodes_str = json.dumps(nodes_raw, ensure_ascii=False)
    else:
        nodes_str = str(nodes_raw)

    # 2. 备份（全量原值）
    with open(BACKUP, 'w', encoding='utf-8') as f:
        json.dump(
            {'id': DEF_ID, 'updatedAt': str(updated_at), 'nodes': json.loads(nodes_str)},
            f, ensure_ascii=False, indent=2,
        )
    print('备份完成:', BACKUP)

    # 3. 解析并修改 seoPushEngines 节点
    nodes = json.loads(nodes_str)
    target = None
    for n in nodes:
        if n.get('type') == 'seoPushEngines':
            target = n
            break
    if target is None:
        raise SystemExit('未找到 seoPushEngines 节点，中止（不动数据）')
    old_engines = target.get('config', {}).get('engines')
    print('原 engines:', old_engines)
    if old_engines == TARGET_ENGINES:
        print(f'已是 {TARGET_ENGINES}，无需变更')
        return
    target.setdefault('config', {})['engines'] = TARGET_ENGINES
    new_nodes_str = json.dumps(nodes, ensure_ascii=False)

    # 4. 单行 UPDATE（参数化；updatedAt 同步为库时钟）
    cur.execute(
        'UPDATE workflow_definition SET nodes = %s, updatedAt = NOW() WHERE id = %s',
        (new_nodes_str, DEF_ID),
    )
    conn.commit()
    print('UPDATE 影响行数:', cur.rowcount)

    # 5. 读回验证
    cur.execute(
        'SELECT nodes FROM workflow_definition WHERE id = %s',
        (DEF_ID,),
    )
    back = cur.fetchone()[0]
    back_nodes = json.loads(str(back))
    back_target = next(n for n in back_nodes if n.get('type') == 'seoPushEngines')
    print('读回 engines:', back_target['config'].get('engines'))
    assert back_target['config'].get('engines') == TARGET_ENGINES, '读回校验失败'
    print(f'✅ 变更为 {TARGET_ENGINES} 并校验通过（回滚：用备份文件 nodes 覆盖写回即可）')

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
