#!/bin/bash
# Keep one fresh picture of the live stream in a file.
# ffmpeg reads the stream and writes a JPEG every 2 seconds. A browser is not
# needed, so a small machine can keep up with the live picture.
#
# Use: frames.sh [channel] [output file]
set -u

CHANNEL=${1:-rocketleague}
OUT=${2:-/dev/shm/rtp-frame.jpg}
YDL=${YDL:-/home/ubuntu/yt-dlp}
QUALITY=${QUALITY:-best[height<=720]}

if [ ! -x "$YDL" ]; then
  echo "yt-dlp not found at $YDL" >&2
  exit 1
fi

while true; do
  url=$("$YDL" -q --no-warnings --no-playlist -f "$QUALITY" -g "https://www.twitch.tv/$CHANNEL" 2>/dev/null | head -1)
  if [ -z "$url" ]; then
    echo "$(date -u +%FT%TZ) no stream url, retry in 20 s"
    sleep 20
    continue
  fi
  echo "$(date -u +%FT%TZ) stream url ready"
  ffmpeg -nostdin -loglevel error -live_start_index -1 -i "$url" \
    -vf fps=1/2 -update 1 -q:v 3 "$OUT"
  echo "$(date -u +%FT%TZ) ffmpeg stopped, retry in 5 s"
  sleep 5
done
