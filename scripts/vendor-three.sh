#!/usr/bin/env bash
# Rebuilds assets/games/<game>/lib/three.min.js: the parts of three.js that game
# uses, tree-shaken and minified into one self-hosted ES module.
#
# Usage: scripts/vendor-three.sh <game> [three-version]
#
# The parts are read from the game's code, which either imports three.js as `T`
# (`T.Mesh`, `T.Color`...) or imports them by name. Names that are not in three.js
# itself (`RoundedBoxGeometry`...) come from its addons. Run it again after using a
# new class.
set -euo pipefail

GAME="${1:?usage: scripts/vendor-three.sh <game> [three-version]}"
VERSION="${2:-0.188.0}"

root="$(cd "$(dirname "$0")/.." && pwd)"
dir="$root/assets/games/$GAME"
[ -d "$dir" ] || { echo "No such game: assets/games/$GAME" >&2; exit 1; }
names="$(perl -0777 -ne '
  print "$1\n" while /\bT\.([A-Z]\w*)/g;
  print join("\n", $1 =~ /\w+/g), "\n" while /import\s*\{([^}]*)\}\s*from\s*.\.\/lib\/three\.min\.js/g;
' "$dir"/*.js | sort -u | paste -sd, -)"

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$VERSION" esbuild
node --input-type=module - "$names" > entry.js <<'JS'
import { readdirSync } from 'node:fs';
const three = await import(`${process.cwd()}/node_modules/three/build/three.module.js`);
const names = process.argv[2].split(',');
const addons = 'node_modules/three/examples/jsm';
const files = readdirSync(addons, { recursive: true });
console.log(`export { ${names.filter((n) => n in three)} } from 'three';`);
for (const n of names.filter((n) => !(n in three))) {
  const file = files.find((f) => f.endsWith(`/${n}.js`));
  if (!file) throw new Error(`${n} is not part of three.js`);
  console.log(`export { ${n} } from 'three/examples/jsm/${file}';`);
}
JS
mkdir -p "$dir/lib"
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline \
  --outfile="$dir/lib/three.min.js"
cp node_modules/three/LICENSE "$dir/lib/three.LICENSE"
