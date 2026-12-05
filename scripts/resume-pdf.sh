#!/usr/bin/env bash
# Renders the built site's CV pages to PDFs with headless Chrome:
#   /print       -> <site_dir>/assets/docs/resume.pdf       (one page, linked from the site)
#   /print-full  -> <site_dir>/assets/docs/resume-full.pdf  (two pages, unlinked)
#
# Usage: scripts/resume-pdf.sh [site_dir]
#   site_dir    built Jekyll site (default: _site)
# Set CHROME=/path/to/chrome to override browser detection.
set -euo pipefail

SITE_DIR="${1:-_site}"
OUT_DIR="$SITE_DIR/assets/docs"
PORT="${PORT:-4090}"

# page in the built site : output file name
PAGES=(
  "print.html:resume.pdf"
  "print-full.html:resume-full.pdf"
)

if [ -z "${CHROME:-}" ]; then
  for candidate in google-chrome google-chrome-stable chromium chromium-browser \
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"; do
    if command -v "$candidate" >/dev/null 2>&1 || [ -x "$candidate" ]; then
      CHROME="$candidate"
      break
    fi
  done
fi
if [ -z "${CHROME:-}" ]; then
  echo "Chrome not found; set CHROME=/path/to/chrome" >&2
  exit 1
fi

# Serve the site so root-relative asset URLs resolve.
python3 -m http.server "$PORT" --bind 127.0.0.1 --directory "$SITE_DIR" >/dev/null 2>&1 &
SERVER_PID=$!
PROFILE_DIR="$(mktemp -d)"
trap 'kill "$SERVER_PID" 2>/dev/null || true; rm -rf "$PROFILE_DIR"' EXIT

for _ in $(seq 1 50); do
  curl -sf "http://127.0.0.1:$PORT/print.html" >/dev/null && break
  sleep 0.2
done

mkdir -p "$OUT_DIR"
for entry in "${PAGES[@]}"; do
  page="${entry%%:*}"
  output="$OUT_DIR/${entry#*:}"
  rm -f "$output"
  "$CHROME" --headless --disable-gpu --no-sandbox --no-first-run \
    --user-data-dir="$PROFILE_DIR" \
    --no-pdf-header-footer --virtual-time-budget=10000 \
    --print-to-pdf="$output" \
    "http://127.0.0.1:$PORT/$page" >/dev/null 2>&1

  if [ ! -s "$output" ]; then
    echo "PDF generation failed: $output is missing or empty" >&2
    exit 1
  fi
  echo "Wrote $output"
done
