#!/usr/bin/env bash
# Rebuilds assets/js/super/lib/three.min.js: the parts of three.js that /super
# uses, tree-shaken and minified into one self-hosted ES module.
#
# Usage: scripts/vendor-three.sh [three-version]
#
# If assets/js/super/ starts using another three.js class, add it to EXPORTS.
set -euo pipefail

VERSION="${1:-0.188.0}"
EXPORTS="AdditiveBlending, BackSide, BoxGeometry, CanvasTexture, CapsuleGeometry, CatmullRomCurve3,
  CircleGeometry, Color, ConeGeometry, CylinderGeometry, DepthTexture, DirectionalLight, DoubleSide, ExtrudeGeometry,
  Fog, Group, HalfFloatType, HemisphereLight, IcosahedronGeometry, InstancedMesh, LatheGeometry, LinearFilter, Mesh,
  MeshBasicMaterial, MeshStandardMaterial, NeutralToneMapping, Object3D, OctahedronGeometry,
  OrthographicCamera, PCFShadowMap, PerspectiveCamera, PlaneGeometry, PMREMGenerator, PointLight, RepeatWrapping,
  Scene, ShaderMaterial, Shape, SphereGeometry, Sprite, SpriteMaterial, SRGBColorSpace,
  TorusGeometry, TubeGeometry, Vector2, Vector3, VSMShadowMap, WebGLRenderer, WebGLRenderTarget"

root="$(cd "$(dirname "$0")/.." && pwd)"
out="$root/assets/js/super/lib"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

mkdir -p "$out"
cd "$tmp"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$VERSION" esbuild
cat > entry.js <<JS
export { $EXPORTS } from 'three';
export { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
export { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
JS
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline \
  --outfile="$out/three.min.js"
cp node_modules/three/LICENSE "$out/three.LICENSE"
