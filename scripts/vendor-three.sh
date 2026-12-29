#!/usr/bin/env bash
# Rebuilds assets/lib/three.min.js: the parts of three.js that /play uses,
# tree-shaken and minified into one self-hosted ES module.
#
# Usage: scripts/vendor-three.sh [three-version]
#
# If assets/js/play/ starts using another three.js class, add it to EXPORTS.
set -euo pipefail

VERSION="${1:-0.188.0}"
EXPORTS="AdditiveBlending, Box3, BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture,
  Color, ConeGeometry, CylinderGeometry, DataTexture, DepthTexture, DirectionalLight,
  DoubleSide, Float32BufferAttribute, Fog, Group, HalfFloatType,
  HemisphereLight, InstancedMesh, LinearFilter, Mesh, MeshBasicMaterial,
  MeshLambertMaterial, Object3D, PCFShadowMap, PerspectiveCamera, Plane,
  PlaneGeometry, Points, Raycaster, RepeatWrapping, Scene, ShaderMaterial,
  SphereGeometry, SRGBColorSpace, TorusGeometry, Vector2, Vector3, Vector4,
  WebGLRenderer, WebGLRenderTarget"

root="$(cd "$(dirname "$0")/.." && pwd)"
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

cd "$tmp"
npm init -y >/dev/null
npm install --silent --no-audit --no-fund "three@$VERSION" esbuild
echo "export { $EXPORTS } from 'three';" > entry.js
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=inline \
  --outfile="$root/assets/lib/three.min.js"
cp node_modules/three/LICENSE "$root/assets/lib/three.LICENSE"
