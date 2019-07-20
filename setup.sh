#!/bin/sh
set -eu
cd "$(dirname "$0")"
case "${1:-online}" in offline|online) ;; *) exit 2;; esac
case "$(uname -s)-$(uname -m)" in
Darwin-arm64) arch=arm64;;
Darwin-x86_64) arch=x64;;
*) echo 'Requires macOS' >&2; exit 2;;
esac
name=node-v24.22.3-darwin-$arch
file="$name.tar.gz"
mkdir -p .tools
if [ ! -f ".tools/$file" ]; then
  if [ "${1:-online}" = offline ]; then echo 'Missing Node archive' >&2; exit 1; fi
  curl -fLsS --proto '=https' --proto-redir '=https' "https://nodejs.org/dist/v24.22.3/$file" -o ".tools/$file"
fi
expected=$(awk -v file="$file" '$2==file {print $1}' node.lock)
printf '%s  %s\n' "$expected" ".tools/$file" | shasum -a 256 -c -
if [ ! -d ".tools/$name" ]; then tar -xzf ".tools/$file" -C .tools; fi
. ./tools.sh
if [ ! -e node_modules ]; then
  if [ "${1:-online}" = offline ]; then export npm_config_offline=true; fi
  npm ci --ignore-scripts --no-fund --no-audit
else
  npm ls --all --offline >/dev/null
fi
node scripts/build.mjs
node -p "require('fabric-shim/package.json').version"
