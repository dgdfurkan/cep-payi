#!/bin/zsh
set -eu
cd -- "$(dirname "$0")"
export PATH="/usr/local/bin:/opt/homebrew/bin:$PATH"
if [[ ! -x node_modules/.bin/wrangler ]]; then
  print "Önce proje klasöründe npm ci komutunu çalıştır."
  exit 1
fi
npm run telegram
