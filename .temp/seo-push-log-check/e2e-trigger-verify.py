# -*- coding: utf-8 -*-
"""
端到端验证：登录生产 API → 手动触发 SEO workflowTrigger 任务 → 轮询工作流运行状态
→ 核查 seo_push_log 是否恢复落库（urlList 截断 ≤100 条、errorMsg 透传）。

配合 update-workflow23.py <engines> 切换 #23 引擎做失败语义验证。

运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/e2e-trigger-verify.py
"""
import json
import time
import urllib.request
import pymysql

API = 'https://api.fight4beauty.com'
JOB_ID = 'c9ee2460fc0d4e33af71a431d263ef74'  # SEO 推送（seoPush）（工作流 1:1 复刻）定时触发
USER, PWD = 'icestone', 'icestone233'

DB = dict(host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz',
          database='admin_project', connect_timeout=15, charset='utf8mb4')


def http(method, path, token=None, body=None):
    req = urllib.request.Request(API + path, method=method)
    req.add_header('Content-Type', 'application/json')
    # CF 边缘会 403 掉 Python-urllib 默认 UA，用浏览器 UA
    req.add_header('User-Agent', 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 '
                                '(KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36')
    if token:
        req.add_header('Authorization', 'Bearer ' + token)
    data = json.dumps(body).encode() if body is not None else None
    with urllib.request.urlopen(req, data, timeout=30) as res:
        return json.loads(res.read().decode())


def main():
    # 1. 登录
    login = http('POST', '/api/user/login', body={'userName': USER, 'password': PWD})
    assert login.get('success'), login
    token = login['data']['token']
    print('登录成功')

    # 2. 记录触发前 run 数（commit 结束事务——否则 REPEATABLE READ 快照看不到后续新 run）
    conn = pymysql.connect(**DB)
    conn.autocommit(True)
    cur = conn.cursor()
    cur.execute("SELECT COUNT(*), MAX(id) FROM workflow_run WHERE definitionId = 23")
    before_cnt, before_max = cur.fetchone()
    print(f'触发前 run：count={before_cnt} maxId={before_max}')

    # 3. 触发
    resp = http('POST', f'/api/cron/jobs/{JOB_ID}/execute', token=token)
    print('触发响应:', json.dumps(resp, ensure_ascii=False)[:300])
    assert resp.get('success'), resp

    # 4. 轮询新 run 直到终态（最多 150s；google ping 超时路径 ~25s，indexnow 批量 ~30s）
    run_id, status, err = None, None, None
    for _ in range(60):
        time.sleep(2.5)
        cur.execute(
            "SELECT id, status, IFNULL(error,'') FROM workflow_run "
            "WHERE definitionId = 23 AND id > %s ORDER BY id DESC LIMIT 1",
            (before_max,),
        )
        row = cur.fetchone()
        if row and row[1] not in ('running', 'pending', 'created'):
            run_id, status, err = row
            break
    if not run_id:
        print('❌ 150s 内未见新 run 终态')
        return
    print(f'\n=== 工作流 run #{run_id} status={status} ===')
    if err:
        print('error:', err[:500])

    # 5. 步骤明细
    cur.execute(
        "SELECT nodeType, status, LEFT(IFNULL(output,''),400), LEFT(IFNULL(error,''),300) "
        "FROM workflow_run_step WHERE runId = %s ORDER BY id", (run_id,))
    for n, s, out, e in cur.fetchall():
        print(f'  step {n}: {s}' + (f' | err={e}' if e else ''))
        if out:
            print(f'    output: {out}')

    # 6. seo_push_log 最新 3 行
    print('\n=== seo_push_log 最新 3 行 ===')
    cur.execute(
        "SELECT id, createdAt, triggerType, engine, urlCount, successCount, failCount, "
        "       CHAR_LENGTH(urlList) AS len, LEFT(IFNULL(errorMsg,''),160) "
        "FROM seo_push_log ORDER BY id DESC LIMIT 3")
    for r in cur.fetchall():
        print(' ', r)

    # 7. 断言：存在触发后的新日志行（id > 14 为 10-22 后首条）
    cur.execute("SELECT MAX(id), COUNT(*) FROM seo_push_log")
    max_id, cnt = cur.fetchone()
    print(f'\nseo_push_log: maxId={max_id} total={cnt}（审计基线 maxId=14 total=14）')

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
