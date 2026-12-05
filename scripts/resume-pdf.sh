#!/usr/bin/env bash
# Renders the built site's /print page to a PDF with headless Chrome.
#
# Usage: scripts/resume-pdf.sh [site_dir] [output_pdf]
#   site_dir    built Jekyll site (default: _site)
#   output_pdf  where to write the PDF (default: <site_dir>/assets/docs/resume.pdf)
# Set CHROME=/path/to/chrome to override browser detection.
set -euo pipefail

SITE_DIR="${1:-_site}"
OUTPUT="${2:-$SITE_DIR/assets/docs/resume.pdf}"
PORT="${PORT:-4090}"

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

mkdir -p "$(dirname "$OUTPUT")"
rm -f "$OUTPUT"
"$CHROME" --headless --disable-gpu --no-sandbox --no-first-run \
  --user-data-dir="$PROFILE_DIR" \
  --no-pdf-header-footer --virtual-time-budget=10000 \
  --print-to-pdf="$OUTPUT" \
  "http://127.0.0.1:$PORT/print.html" >/dev/null 2>&1

if [ ! -s "$OUTPUT" ]; then
  echo "PDF generation failed: $OUTPUT is missing or empty" >&2
  exit 1
fi
echo "Wrote $OUTPUT"
