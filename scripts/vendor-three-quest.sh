#!/usr/bin/env bash
# Rebuilds assets/quest/lib/three.min.js: the parts of three.js that /quest
# uses, tree-shaken and minified into one self-hosted ES module.
#
# Usage: scripts/vendor-three-quest.sh [three-version]
#
# The export list is read from the THREE.* names used in assets/quest/*.js, so
# re-run this after using a new three.js class.
set -euo pipefail

VERSION="${1:-0.188.0}"

root="$(cd "$(dirname "$0")/.." && pwd)"
exports="$(grep -ohE 'THREE\.[A-Za-z0-9_]+' "$root"/assets/quest/*.js | sed 's/THREE\.//' | sort -u | paste -sd, -)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$VERSION" esbuild
echo "export { $exports } from 'three';" > entry.js
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline \
  --outfile="$root/assets/quest/lib/three.min.js"
cp node_modules/three/LICENSE "$root/assets/quest/lib/three.LICENSE"
