#!/bin/sh
set -eu
cd "$(dirname "$0")/.."
if ! command -v node >/dev/null; then
  command -v electron44 >/dev/null || { echo 'Install Node.js 24 or Electron 44.' >&2; exit 1; }
  runner=$(mktemp -d)
  trap 'rm -f "$runner/node"; rmdir "$runner"' EXIT
  printf '%s\n' '#!/bin/sh' 'ELECTRON_RUN_AS_NODE=1 exec electron44 "$@"' > "$runner/node"
  chmod +x "$runner/node"
  export PATH="$runner:$PATH"
fi
export PATH="$PWD/node_modules/.bin:$PATH"
eslint src desktop tests
tsc --noEmit
vitest run
vite build
