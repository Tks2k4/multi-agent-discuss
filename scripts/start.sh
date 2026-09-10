#!/usr/bin/env bash
# Build and start the workbench in production mode (single port 3020).
# Usage:  ./scripts/start.sh              # build then start
#         ./scripts/start.sh --skip-build # start without rebuilding
#         ./scripts/start.sh --install    # npm ci before building
set -euo pipefail
cd "$(dirname "$0")/.."

SKIP_BUILD=false
INSTALL=false
for arg in "$@"; do
  case "$arg" in
    --skip-build) SKIP_BUILD=true ;;
    --install) INSTALL=true ;;
    *) echo "unknown argument: $arg" >&2; exit 1 ;;
  esac
done

if [ "$INSTALL" = true ]; then
  npm ci
fi
if [ "$SKIP_BUILD" = false ]; then
  npm run build
fi

echo "Starting Multi-Agent Workbench on http://127.0.0.1:3020 (token printed by the server)"
exec npm start
