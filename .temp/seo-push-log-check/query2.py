# -*- coding: utf-8 -*-
"""
第二轮：追查「seo_push_log 自 2026-10-22 后无新行」的原因。

- workflow_definition #23（SEO 推送工作流 1:1 复刻）的定义与启用状态
- workflow_run 中 definitionId=23 的最近运行结果（触发 success ≠ 运行成功）
- app_log 中 [seo] 相关告警（SeoCronService 落库失败是 warn 吞掉的：
  urlList 全量 URL join 后超 TEXT 64KB 上限 → insert 失败被 catch）
- cron_log 10-22 11:45 之后是否还有 seoPush 运行

只读。运行：PYTHONIOENCODING=utf-8 python .temp/seo-push-log-check/query2.py
"""
import pymysql

HOST = '122.51.117.18'
PORT = 23303
USER = 'root'
PWD = 'mysql_azHdJz'
DB = 'admin_project'


def show(title):
    print('\n' + '=' * 78)
    print(title)
    print('=' * 78)


def cols_of(cur, table):
    cur.execute('SHOW COLUMNS FROM `%s`' % table)
    return [r[0] for r in cur.fetchall()]


def dump(cur, sql, limit_cells=None):
    cur.execute(sql)
    rows = cur.fetchall()
    if not rows:
        print('(无数据)')
        return rows
    header = [d[0] for d in cur.description]
    print(' | '.join(str(c) for c in header))
    for r in rows:
        cells = []
        for v in r:
            s = '' if v is None else str(v)
            if limit_cells and len(s) > limit_cells:
                s = s[:limit_cells] + '...'
            cells.append(s.replace('\n', '\\n').replace('\r', ''))
        print(' | '.join(cells))
    return rows


def main():
    conn = pymysql.connect(
        host=HOST, port=PORT, user=USER, password=PWD,
        database=DB, connect_timeout=15, charset='utf8mb4',
    )
    cur = conn.cursor()

    # 1. workflow_definition 表结构 + SEO 相关定义
    show('1. workflow_definition 列')
    wf_cols = cols_of(cur, 'workflow_definition')
    print(' | '.join(wf_cols))

    show('2. SEO 相关工作流定义（id/name/状态类列）')
    pick = [c for c in wf_cols if c.lower() in
            ('id', 'name', 'enabled', 'status', 'description', 'createdby',
             'createdat', 'updatedat', 'version', 'deletedat')]
    dump(cur, "SELECT %s FROM workflow_definition WHERE name LIKE '%%SEO%%' OR name LIKE '%%seo%%'"
         % ', '.join('`%s`' % c for c in pick), limit_cells=140)

    # 2b. 定义 23 全文（关键：节点里到底有没有 seoCollectUrls/seoPushEngines）
    show('3. workflow_definition #23 全文（节点核对）')
    node_col = next((c for c in wf_cols if c.lower() in
                     ('definition', 'graph', 'content', 'spec', 'nodes', 'flow', 'json', 'data')), None)
    if node_col:
        cur.execute("SELECT `%s` FROM workflow_definition WHERE id = 23" % node_col)
        row = cur.fetchone()
        if row and row[0]:
            txt = str(row[0])
            print('长度:', len(txt))
            for kw in ('seoCollectUrls', 'seoPushEngines', 'indexnow', 'bing', 'baidu', 'google_sitemap'):
                print('包含 %-16s : %s' % (kw, kw in txt))
            print('--- 片段 ---')
            print(txt[:1500].replace('\n', '\\n'))
        else:
            print('(id=23 无数据)')
    else:
        print('未找到节点列，列名候选：', wf_cols)

    # 3. workflow_run 表结构 + definitionId=23 最近运行
    show('4. workflow_run 列')
    run_cols = cols_of(cur, 'workflow_run')
    print(' | '.join(run_cols))

    show('5. definitionId=23 最近 8 次工作流运行')
    df_col = next((c for c in run_cols if c.lower() in ('definitionid', 'workflowid', 'definition_id')), None)
    if df_col:
        rpick = [c for c in run_cols if c.lower() in
                 ('id', 'status', 'trigger', 'triggertype', 'errormessage', 'error',
                  'startedat', 'finishedat', 'createdat', 'updatedat', 'durationms')]
        if df_col not in rpick:
            rpick.insert(1, df_col)
        dump(cur, "SELECT %s FROM workflow_run WHERE `%s` = 23 ORDER BY id DESC LIMIT 8"
             % (', '.join('`%s`' % c for c in rpick), df_col), limit_cells=180)
    else:
        print('未找到 definitionId 列')

    # 4. workflow_run_step 中 seo 节点失败情况（最近）
    show('6. workflow_run_step：最近含 seo 的步骤结果')
    try:
        st_cols = cols_of(cur, 'workflow_run_step')
        spick = [c for c in st_cols if c.lower() in
                 ('id', 'runid', 'nodetype', 'nodekey', 'status', 'errormessage', 'error',
                  'startedat', 'finishedat', 'createdat')]
        node_col2 = next((c for c in st_cols if 'node' in c.lower() and
                          c.lower() in ('nodetype', 'nodekey', 'type', 'node')), None)
        where = "(`%s` LIKE '%%seo%%')" % node_col2 if node_col2 else "1=1"
        dump(cur, "SELECT %s FROM workflow_run_step WHERE %s ORDER BY id DESC LIMIT 15"
             % (', '.join('`%s`' % c for c in spick), where), limit_cells=160)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 5. app_log 结构 + [seo] 相关告警
    show('7. app_log 列')
    log_cols = cols_of(cur, 'app_log')
    print(' | '.join(log_cols))

    show('8. app_log 中 [seo] / push log 相关最近 25 条')
    try:
        time_col = next((c for c in log_cols if c.lower() in ('createdat', 'time', 'log_time', 'ts')), 'id')
        msg_col = next((c for c in log_cols if c.lower() in ('message', 'msg', 'content', 'text', 'log')), None)
        if msg_col:
            dump(cur, """
                SELECT `%s` AS t, LEFT(`%s`, 200) AS msg FROM app_log
                WHERE `%s` LIKE '%%[seo]%%' OR `%s` LIKE '%%seo_push_log%%' OR `%s` LIKE '%%push log%%'
                ORDER BY `%s` DESC LIMIT 25
            """ % (time_col, msg_col, msg_col, msg_col, msg_col, time_col), limit_cells=220)
        else:
            print('未识别消息列，列：', log_cols)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 6. cron_log 中 seoPush 在 10-22 之后是否还有行（含 workflowTrigger 每日 6 点那条的近况）
    show('9. cron_log：10-22 之后 seoPush / SEO 工作流触发记录')
    try:
        dump(cur, """
            SELECT startedAt, jobName, jobType, triggerType, status, LEFT(IFNULL(message,''),100) AS msg,
                   LEFT(IFNULL(errorMessage,''),120) AS err
            FROM cron_log
            WHERE startedAt >= '2026-10-22' AND (jobType = 'seoPush' OR jobName LIKE '%%SEO%%')
            ORDER BY startedAt DESC LIMIT 20
        """, limit_cells=150)
    except Exception as e:
        print('查询失败：', e)
        conn.rollback()

    # 7. seo_push_log 落库失败旁证：urlList 长度分布
    show('10. seo_push_log.urlList 长度（TEXT 上限 65535）')
    dump(cur, """
        SELECT id, createdAt, engine, urlCount, CHAR_LENGTH(urlList) AS len
        FROM seo_push_log ORDER BY id DESC LIMIT 15
    """)

    cur.close()
    conn.close()


if __name__ == '__main__':
    main()
