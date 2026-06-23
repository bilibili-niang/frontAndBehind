#!/bin/bash
echo "=== test github ==="
curl -sI -m 10 https://github.com | head -3
echo "=== test api ==="
curl -sI -m 10 https://api.github.com/repos/roundcube/roundcubemail/releases/latest | head -3
echo "=== get latest release info ==="
curl -s -m 30 https://api.github.com/repos/roundcube/roundcubemail/releases/latest > /tmp/r.json
head -c 500 /tmp/r.json
echo ""
echo "=== tag ==="
grep -E '"tag_name"' /tmp/r.json | head -3
echo "=== tarball url ==="
grep -E '"tarball_url"' /tmp/r.json | head -3
echo "=== zipball url ==="
grep -E '"zipball_url"' /tmp/r.json | head -3
echo "=== browser_download ==="
grep -E '"browser_download_url"' /tmp/r.json | head -5
