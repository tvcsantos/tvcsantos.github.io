#!/usr/bin/env bash
# Rebuilds assets/games/<game>/lib/three.min.js: the parts of three.js that game
# uses, tree-shaken and minified into one self-hosted ES module.
#
# Usage: scripts/vendor-three.sh <game> [three-version]
#
# The parts are read from the game's code, which imports three.js as `T`
# (`T.Mesh`, `T.Color`...). Run it again after using a new class.
set -euo pipefail

GAME="${1:?usage: scripts/vendor-three.sh <game> [three-version]}"
VERSION="${2:-0.188.0}"

root="$(cd "$(dirname "$0")/.." && pwd)"
dir="$root/assets/games/$GAME"
[ -d "$dir" ] || { echo "No such game: assets/games/$GAME" >&2; exit 1; }
exports="$(grep -hoE '\bT\.[A-Z][A-Za-z0-9]*' "$dir"/*.js | cut -c3- | sort -u | paste -sd, -)"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$VERSION" esbuild
echo "export { $exports } from 'three';" > entry.js
mkdir -p "$dir/lib"
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline \
  --outfile="$dir/lib/three.min.js"
cp node_modules/three/LICENSE "$dir/lib/three.LICENSE"
