#!/bin/bash
# GitHub push webhook → 后端部署：git 同步 + pnpm install + docker restart admin-prod
# 由 adnanh/webhook（root）调用；触发条件见 github-deploy.json（X-GitHub-Event=push 且 ref=refs/heads/main）
# 安全校验：X-Hub-Signature-256 HMAC（secret 存同目录 deploy-backend.secret，与 GitHub webhook 配置同源）
# 2026-09-18 上线：替代 GitHub Actions backend-deploy（Actions 免费额度耗尽，见 .docs/09-18 文档）
LOG_FILE="/opt/webhook-hooks/deploy-backend.log"
SECRET_FILE="/opt/webhook-hooks/deploy-backend.secret"
REPO_DIR="/opt/projects/frontAndBehind"
RAW_BODY="$1"
SIG="${GH_SIG}"

export HOME=/root
log(){ echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" >> "$LOG_FILE"; }

SECRET=$(cat "$SECRET_FILE" 2>/dev/null)
if [ -z "$SECRET" ] || [ -z "$SIG" ]; then
  log "拒绝：缺少 secret 文件或签名头"
  exit 1
fi
COMPUTED="sha256=$(printf '%s' "$RAW_BODY" | openssl dgst -sha256 -hmac "$SECRET" -r | awk '{print $1}')"
if [ "$COMPUTED" != "$SIG" ]; then
  log "拒绝：HMAC 签名不匹配"
  exit 1
fi

log "签名校验通过，部署任务转后台"
(
  exec 9>/tmp/deploy-backend.lock
  flock -n 9 || { log "已有部署进行中，本次跳过"; exit 0; }
  cd "$REPO_DIR" || exit 1
  export GIT_SSH_COMMAND="ssh -i /opt/webhook-hooks/gh_deploy_ed25519 -o StrictHostKeyChecking=accept-new -o ConnectTimeout=30"
  BEFORE=$(git rev-parse --short HEAD 2>/dev/null)
  git fetch --depth=1 origin main >> "$LOG_FILE" 2>&1 || { log "git fetch 失败"; exit 1; }
  git reset --hard origin/main >> "$LOG_FILE" 2>&1 || { log "git reset 失败"; exit 1; }
  AFTER=$(git rev-parse --short HEAD 2>/dev/null)
  log "代码同步：$BEFORE → $AFTER"
  cd backend || exit 1
  if yes | CI=true pnpm install --frozen-lockfile=false 2>&1 >> "$LOG_FILE" 2>&1; then
    log "pnpm install 完成"
  else
    log "pnpm install 失败（继续用现有依赖尝试重启）"
  fi
  docker restart admin-prod >> "$LOG_FILE" 2>&1 || { log "docker restart 失败"; exit 1; }
  sleep 12
  STATUS=$(docker ps --filter name=admin-prod --format '{{.Status}}')
  HTTP=$(curl -s -o /dev/null -w '%{http_code}' -m 10 http://127.0.0.1:30033/api/health)
  log "部署完成：容器[$STATUS] health[$HTTP]"
) >> "$LOG_FILE" 2>&1 &
log "部署已受理（后台执行）"
echo "OK"
exit 0
