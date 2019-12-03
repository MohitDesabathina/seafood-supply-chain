#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./tools.sh
export npm_config_offline=true
case "${1:-fast}" in fast|lite|full) ;; *) exit 2;; esac
node scripts/build.mjs
npm test
if [ "${1:-fast}" != fast ]; then
  node scripts/recovery.cjs
  node scripts/browser.mjs
fi
if [ "${1:-fast}" = full ]; then node scripts/network.cjs; fi
