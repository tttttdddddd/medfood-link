#!/usr/bin/env bash
# 药时知鉴数据库每日备份：归档到 backups/，保留 14 天，可选上传阿里云 OSS
set -euo pipefail

APP_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
BACKUP_DIR="$APP_DIR/backups"
LOG_FILE="$APP_DIR/logs/backup.log"
RETAIN_DAYS=14

mkdir -p "$BACKUP_DIR" "$(dirname "$LOG_FILE")"

STAMP="$(date +%Y%m%d-%H%M%S)"
DEST="$BACKUP_DIR/$STAMP"
mkdir -p "$DEST"

# SQLite 备份：复制主库及 WAL/SHM 文件，保证一致性
DB_FILE="$APP_DIR/instance/yaoban.db"
if [ -f "$DB_FILE" ]; then
    cp -p "$DB_FILE" "$DEST/"
    [ -f "$DB_FILE-wal" ] && cp -p "$DB_FILE-wal" "$DEST/" || true
    [ -f "$DB_FILE-shm" ] && cp -p "$DB_FILE-shm" "$DEST/" || true
else
    echo "[$(date '+%F %T')] 未找到数据库文件 instance/yaoban.db" >> "$LOG_FILE"
    exit 1
fi

ARCHIVE="$BACKUP_DIR/yaoban-$STAMP.tar.gz"
tar -czf "$ARCHIVE" -C "$DEST" .
rm -rf "$DEST"

# 可选：上传阿里云 OSS（需先安装 ossutil 并完成 ak 配置，bucket 替换为实际值）
# ossutil cp "$ARCHIVE" "oss://<your-bucket>/medfood-backups/"

# 清理超过保留期的旧备份
find "$BACKUP_DIR" -name 'yaoban-*.tar.gz' -mtime +"$RETAIN_DAYS" -delete

echo "[$(date '+%F %T')] 备份完成：$ARCHIVE" >> "$LOG_FILE"