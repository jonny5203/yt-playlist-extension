#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

npx esbuild "${ROOT_DIR}/content-scripts/fullscreen-listener.ts" \
  --bundle \
  --format=esm \
  --target=chrome114 \
  --outfile="${ROOT_DIR}/content-scripts/fullscreen-listener.js" \
  --platform=browser

echo "Built content-scripts/fullscreen-listener.js"
