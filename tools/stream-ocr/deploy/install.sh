#!/usr/bin/env bash
# Set up the stream OCR worker on a fresh Ubuntu 22.04 or 24.04 server.
# Run it as your normal user, with sudo allowed:  bash deploy/install.sh
# Check the unit only, without touching the server:  bash deploy/install.sh --print
set -euo pipefail

APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
APP_USER="${SUDO_USER:-$(id -un)}"
PORT="${OCR_PORT:-8787}"
INTERVAL="${OCR_INTERVAL:-2}"
STREAM_URL="${OCR_URL:-https://www.twitch.tv/rocketleague}"
PRINT_ONLY=0
[ "${1:-}" = "--print" ] && PRINT_ONLY=1

unit_text() {
  cat <<EOF
[Unit]
Description=Road To Pro stream OCR worker
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=NODE_BIN $APP_DIR/worker.js --url $STREAM_URL --interval $INTERVAL --serve $PORT --out $APP_DIR/ocr-live.json --frames /dev/shm/rtp-frame.jpg
Restart=always
RestartSec=10
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
EOF
}

if [ "$PRINT_ONLY" = "1" ]; then
  echo "# install.sh --print"
  echo "# app dir: $APP_DIR"
  echo "# user:    $APP_USER"
  echo "# feed:    http://127.0.0.1:$PORT/ocr-live.json"
  echo "# interval: $INTERVAL s"
  echo
  unit_text | sed "s|NODE_BIN|$(command -v node || echo /usr/bin/node)|"
  exit 0
fi

echo "==> Packages"
sudo apt-get update -y
sudo apt-get install -y curl ca-certificates gnupg

echo "==> Node.js 20"
need_node=1
if command -v node >/dev/null 2>&1; then
  major="$(node -v | cut -c2- | cut -d. -f1)"
  [ "${major:-0}" -ge 18 ] && need_node=0
fi
if [ "$need_node" = "1" ]; then
  curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

echo "==> Worker packages"
cd "$APP_DIR"
npm install

echo "==> Chromium and its system libraries"
sudo npx playwright install-deps chromium
npx playwright install chromium

echo "==> Local firewall (Oracle Ubuntu images block 80 and 443)"
for port in 80 443; do
  if ! sudo iptables -S INPUT 2>/dev/null | grep -q -- "--dport $port -j ACCEPT"; then
    sudo iptables -I INPUT -p tcp -m state --state NEW -m tcp --dport "$port" -j ACCEPT
  fi
done
if systemctl list-unit-files 2>/dev/null | grep -q netfilter-persistent; then
  sudo netfilter-persistent save >/dev/null 2>&1 || true
fi

echo "==> ffmpeg and yt-dlp, which take one picture every 2 seconds"
sudo apt-get install -y ffmpeg
if [ ! -x /home/"$APP_USER"/yt-dlp ] && [ ! -x /usr/local/bin/yt-dlp ]; then
  curl -fsSL -o /tmp/yt-dlp https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp
  sudo install -m 755 /tmp/yt-dlp /usr/local/bin/yt-dlp
fi

frames_unit() {
  cat <<EOF
[Unit]
Description=Road To Pro fresh stream picture
After=network-online.target
Wants=network-online.target

[Service]
Type=simple
User=$APP_USER
ExecStart=/bin/bash $APP_DIR/deploy/frames.sh rocketleague /dev/shm/rtp-frame.jpg
Restart=always
RestartSec=10

[Install]
WantedBy=multi-user.target
EOF
}

frames_unit | sudo tee /etc/systemd/system/rtp-frames.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now rtp-frames.service

sleep 12

echo "==> Service"
mkdir -p "$APP_DIR"
unit_text | sed "s|NODE_BIN|$(command -v node)|" | sudo tee /etc/systemd/system/rtp-ocr.service >/dev/null
sudo systemctl daemon-reload
sudo systemctl enable --now rtp-ocr.service

echo
echo "Done. The worker starts now and starts again after a reboot."
echo "Logs:    sudo journalctl -u rtp-ocr -f"
echo "Feed:    http://127.0.0.1:$PORT/ocr-live.json"
echo "Check:   curl -s http://127.0.0.1:$PORT/ocr-live.json | head -20"
echo
echo "Next step: put HTTPS in front of the feed (see deploy/DEPLOY.md), then open"
echo "https://rl-career-mode.vercel.app/ocr?feed=https://YOUR-HOST/ocr-live.json"
