import json, time, urllib.request

BASE = 'http://localhost:3279'
RID = '51184008e4ef40e8934823134d141990'  # 飞出个未来（已转存过 S01E01，缓存命中场景）
FID = None

def call(url, data=None, token=None, method=None):
    h = {'Content-Type': 'application/json'}
    if token: h['Blade-Auth'] = token
    req = urllib.request.Request(url, data=json.dumps(data).encode() if data else None, headers=h, method=method or ('POST' if data else 'GET'))
    return json.load(urllib.request.urlopen(req, timeout=120))

login = call(f'{BASE}/api/user/login', {'userName': 'icestone', 'password': 'icestone233'})
token = login['data'].get('token') or login['data'].get('bladeAuth')

det = call(f'{BASE}/api/admin/share/detail/{RID}', token=token)
tree = ((det.get('data') or {}).get('fileTree') or {}).get('tree') or {}
def walk(n):
    global FID
    if FID: return
    if n.get('fid') and str(n.get('name', '')).endswith('.mp4'): FID = n['fid']; return
    for c in n.get('children') or []: walk(c)
walk(tree)
print('视频 fid:', (FID or '?')[:16])

for label in ('第一次', '第二次(应缓存命中)'):
    st = time.time()
    r = call(f'{BASE}/api/share/file-tree/play-url/{RID}?fid={FID}', token=token)
    print(f'{label}: {time.time()-st:.1f}s | success={r.get("success")} | resolution={((r.get("data") or {}).get("resolution"))}')
