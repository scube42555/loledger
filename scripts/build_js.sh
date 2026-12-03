#!/usr/bin/env bash
# Rebuild the web app's browser bundles (pinned versions in src/loledger/web/jssrc/package.json).
set -euo pipefail
cd "$(dirname "$0")/../src/loledger/web/jssrc"
npm install --no-audit --no-fund --silent
mkdir -p ../static/js
npx esbuild deepbook_withdraw.mjs --bundle --format=esm --minify --target=es2022 \
  --legal-comments=external --outfile=../static/js/deepbook_withdraw.js
