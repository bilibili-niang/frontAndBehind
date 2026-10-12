# TG 频道历史回补可行性探针（只读,不写库）
# 验证 t.me/s/<channel>?before=<id> 经 CF 反代翻页可用,并按深度采样估算历史网盘消息密度。
# 签名算法照 proxySigner.computeSignature:HMAC-SHA256(secret, "GET|<path>|<sortedQuery>|<ts>") hex。
# 用法:python history-probe.py
import hmac, hashlib, json, re, time, urllib.request, pymysql

def get_secret():
    conn = pymysql.connect(host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz', database='admin_project', connect_timeout=10)
    cur = conn.cursor()
    cur.execute("SELECT configValue FROM cron_config WHERE configKey='proxy_secret'")
    v = cur.fetchone()[0]
    conn.close()
    return json.loads(v) if v.startswith('"') else v

SECRET = get_secret()
MIRROR = 'https://tg.fight4beauty.com'

def sign(path, query):
    ts = str(int(time.time() * 1000))
    sorted_q = '&'.join(f'{k}={v}' for k, v in sorted(query.items()))
    sig = hmac.new(SECRET.encode(), f'GET|{path}|{sorted_q}|{ts}'.encode(), hashlib.sha256).hexdigest()
    return {'X-Proxy-Timestamp': ts, 'X-Proxy-Signature': sig}

STRIP = [('<br\s*/?>', '\n'), ('<[^>]+>', ''), ('&nbsp;', ' '), ('&amp;', '&'), ('&lt;', '<'), ('&gt;', '>')]
def parse_page(html, channel):
    blocks = re.split(f'data-post="{channel}/(\\d+)"', html)
    out = []
    for i in range(1, len(blocks), 2):
        mid = int(blocks[i]); chunk = blocks[i + 1] if i + 1 < len(blocks) else ''
        m = re.search(r'tgme_widget_message_text[^>]*>([\s\S]*?)</div>', chunk)
        if not m: continue
        text = m.group(1)
        for pat, rep in STRIP: text = re.sub(pat, rep, text)
        text = text.strip()
        if text: out.append((mid, text))
    return out

LINK_RE = re.compile(r'(阿里|夸克|百度|迅雷|天翼|UC)[：:]?\s*(https?://\S+)')
def probe(channel, before):
    path, q = f'/s/{channel}', {'before': str(before)}
    req = urllib.request.Request(f'{MIRROR}{path}?before={before}', headers={
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0', **sign(path, q)})
    html = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    msgs = parse_page(html, channel)
    share_msgs = [(mid, t) for mid, t in msgs if LINK_RE.search(t)]
    n_links = sum(len(LINK_RE.findall(t)) for _, t in share_msgs)
    ids = [mid for mid, _ in msgs]
    ok = all(mid < before for mid in ids)
    print(f'  before={before}: 消息{len(msgs)}条 带链接{len(share_msgs)}条 链接{n_links}个 id范围{min(ids) if ids else "-"}~{max(ids) if ids else "-"} 翻页生效={ok}')
    return len(msgs), len(share_msgs), n_links

if __name__ == '__main__':
    plans = {
        'Netdisk_Movies': [5450, 5200, 4000, 2000, 500],
        'Aliyun_4K_Movies': [64030, 63800, 62000, 55000, 40000, 20000, 5000],
    }
    for ch, points in plans.items():
        print(f'[{ch}]')
        tot_m = tot_s = tot_l = 0
        for b in points:
            m, s, l = probe(ch, b)
            tot_m += m; tot_s += s; tot_l += l
            time.sleep(1)
        print(f'  采样合计: {tot_m} 消息 / {tot_s} 带链接 / {tot_l} 链接 → 链接密度 {tot_l/max(tot_m,1):.2f} 链接/消息')
