# TG 频道搜索可行性探针（只读，不写库）
# 验证 t.me/s/<channel>?q=<片名> 经 CF 反代可用：搜索是否生效、命中消息质量、链接抽取。
# 签名算法同 history-probe.py：HMAC-SHA256(secret, "GET|<path>|<sortedQuery>|<ts>") hex。
# 用法：python search-probe.py [关键词 ...]（缺省用内置样例片名）
import hmac, hashlib, json, re, time, sys, urllib.request, urllib.parse, pymysql

def get_secret():
    conn = pymysql.connect(host='122.51.117.18', port=23303, user='root', password='mysql_azHdJz', database='admin_project', connect_timeout=10)
    cur = conn.cursor()
    cur.execute("SELECT configValue FROM cron_config WHERE configKey='proxy_secret'")
    v = cur.fetchone()[0]
    conn.close()
    return json.loads(v) if v.startswith('"') else v

SECRET = get_secret()
MIRROR = 'https://tg.fight4beauty.com'
CHANNELS = ['Netdisk_Movies', 'Aliyun_4K_Movies']

def sign(path, query):
    ts = str(int(time.time() * 1000))
    sorted_q = '&'.join(f'{k}={v}' for k, v in sorted(query.items()))
    sig = hmac.new(SECRET.encode(), f'GET|{path}|{sorted_q}|{ts}'.encode(), hashlib.sha256).hexdigest()
    return {'X-Proxy-Timestamp': ts, 'X-Proxy-Signature': sig}

STRIP = [('<br\s*/?>', '\n'), ('<[^>]+>', ''), ('&nbsp;', ' '), ('&amp;', '&'), ('&lt;', '<'), ('&gt;', '>'), ('&quot;', '"'), ('&#39;', "'")]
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

def search(channel, q):
    qs = urllib.parse.urlencode({'q': q})
    path = f'/s/{channel}'
    query = {'q': q}
    req = urllib.request.Request(f'{MIRROR}{path}?{qs}', headers={
        'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/124.0', **sign(path, query)})
    html = urllib.request.urlopen(req, timeout=30).read().decode('utf-8', 'replace')
    msgs = parse_page(html, channel)
    hits = []
    for mid, text in msgs:
        links = LINK_RE.findall(text)
        title_hit = q in text
        hits.append({'mid': mid, 'title_hit': title_hit, 'links': [f'{p}{u}' for p, u in links], 'preview': text[:80].replace('\n', ' ')})
    return len(msgs), hits

if __name__ == '__main__':
    kws = sys.argv[1:] or ['哥斯拉', '哈利波特', '机智的监狱生活', '不存在的片名xyz123']
    for kw in kws:
        print(f'=== q={kw} ===')
        for ch in CHANNELS:
            try:
                n, hits = search(ch, kw)
                link_n = sum(len(h['links']) for h in hits)
                print(f'  [{ch}] 返回消息 {n} 条，含链接 {link_n} 个')
                for h in hits[:5]:
                    print(f'    #{h["mid"]} 标题命中={h["title_hit"]} 链接={len(h["links"])} | {h["preview"]}')
            except Exception as e:
                print(f'  [{ch}] 失败: {e}')
        time.sleep(1)
