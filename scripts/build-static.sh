#!/usr/bin/env bash
# Bangun situs statis FinSight untuk GitHub Pages.
# Penggunaan: bash scripts/build-static.sh /nama-repo
# (argumen = base path; kosongkan untuk build di root domain)
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
BASE_PATH="${1:-}"
if [[ -n "$BASE_PATH" && "$BASE_PATH" != /* ]]; then BASE_PATH="/$BASE_PATH"; fi
echo "Base path: ${BASE_PATH:-/}"

cd "$ROOT"
rm -rf out .next

# Route API hanya berjalan di server; singkirkan sementara saat export statis.
API="app/api"
BACKUP=".api-backup"
rm -rf "$BACKUP"
mv "$API" "$BACKUP"
restore() { rm -rf "$API"; mv "$BACKUP" "$API"; }
trap restore EXIT

BUILD_STATIC=1 NEXT_PUBLIC_BASE_PATH="$BASE_PATH" npx next build

touch out/.nojekyll
echo "Selesai: situs statis ada di out/ (basePath=$BASE_PATH)"
