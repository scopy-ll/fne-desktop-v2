#!/bin/bash

# === CONFIG ===
# SERVER_USER="upload-efanel-ftp@e-sphereci.com"
SERVER_USER="xkjkwnda"
SERVER_HOST="node96-eu.n0c.com"
REMOTE_DIR="upload-efanel/updates"
LOCAL_DIR="dist"

# === CHECK ===
if [ ! -d "$LOCAL_DIR" ]; then
  echo "❌ Dossier $LOCAL_DIR introuvable. Lance d'abord le build."
  exit 1
fi

echo "🚀 Upload des fichiers vers $SERVER_HOST..."
# 1~9rq4(nAd
# === UPLOAD ===
scp \
  "$LOCAL_DIR/builder-effective-config.yam" \
#   "$LOCAL_DIR/"*.exe \
#   "$LOCAL_DIR/"*.blockmap \
  "$SERVER_USER@$SERVER_HOST:$REMOTE_DIR"

# === STATUS ===
if [ $? -eq 0 ]; then
  echo "✅ Upload terminé avec succès"
else
  echo "❌ Erreur lors de l'upload"
  exit 1
fi