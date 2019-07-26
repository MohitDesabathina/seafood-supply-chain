#!/bin/sh
set -eu
cd "$(dirname "$0")"
. ./tools.sh
test -f .runtime/app.js
exec node src/server.cjs
