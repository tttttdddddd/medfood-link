#!/usr/bin/env bash
# 药时知鉴数据库恢复：从指定备份归档恢复 instance/yaoban.db
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$APP_DIR/backups"

if [ $# -lt 1 ]; then
    echo "用法: $0 <备份文件 yaoban-YYYYMMDD-HHMMSS.tar.gz>"
    echo "可用备份:"
    ls -1 "$BACKUP_DIR" || true
    exit 1
fi

ARCHIVE="$1"
[ -f "$ARCHIVE" ] || { echo "备份文件不存在: $ARCHIVE"; exit 1; }

echo "警告: 恢复将覆盖当前 instance/yaoban.db，建议先停应用并备份现状。"
read -rp "确认继续？(yes/no): " CONFIRM
[ "$CONFIRM" = "yes" ] || { echo "已取消。"; exit 0; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
tar -xzf "$ARCHIVE" -C "$TMP"
mkdir -p "$APP_DIR/instance"
cp -f "$TMP/yaoban.db" "$APP_DIR/instance/yaoban.db"
[ -f "$TMP/yaoban.db-wal" ] && cp -f "$TMP/yaoban.db-wal" "$APP_DIR/instance/yaoban.db-wal" || true
[ -f "$TMP/yaoban.db-shm" ] && cp -f "$TMP/yaoban.db-shm" "$APP_DIR/instance/yaoban.db-shm" || true

echo "[$(date '+%F %T')] 已从 $ARCHIVE 恢复数据库"
