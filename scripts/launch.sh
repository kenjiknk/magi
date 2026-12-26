#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if [ -x node_modules/.bin/electron ]; then
  exec node_modules/.bin/electron .
fi
if command -v electron44 >/dev/null; then
  exec electron44 .
fi
exec ./release/MAGI-x86_64.AppImage
