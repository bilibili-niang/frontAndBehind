#!/usr/bin/env bash
# Detect broken .bin shims in each pnpm workspace:
# a cmd-shim whose target script no longer exists = "corrupted node_modules" for bun
for ws in backend frontApps mini-app open-it; do
  bin="Z:/frontAndBehind/$ws/node_modules/.bin"
  echo "=== $ws ==="
  [ -d "$bin" ] || { echo "  (no .bin)"; continue; }
  broken=0
  for f in "$bin"/*; do
    case "$f" in
      *.CMD|*.cmd|*.ps1) continue ;;   # only inspect POSIX sh shims (no extension)
    esac
    [ -f "$f" ] || continue
    # extract every path-like token from the shim body and test existence
    targets=$(grep -oE '("\$dp0\\"[^"]*"|"\.\.[\\/][^"]*")' "$f" 2>/dev/null | tr -d '"')
    while IFS= read -r t; do
      [ -z "$t" ] && continue
      resolved="${t/\$dp0\\/$bin/}"
      resolved="${resolved//\\//}"
      if [ ! -e "$resolved" ]; then
        echo "  BROKEN: $(basename "$f") -> $resolved"
        broken=$((broken+1))
      fi
    done <<< "$targets"
  done
  [ "$broken" -eq 0 ] && echo "  OK: all shims resolve"
done
