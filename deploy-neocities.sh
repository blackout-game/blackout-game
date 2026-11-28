#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SITE_DIR="${SITE_DIR:-$ROOT_DIR/site}"
if [[ ! -f "$SITE_DIR/index.html" && -f "$ROOT_DIR/index.html" ]]; then
  SITE_DIR="$ROOT_DIR"
fi

if [[ -z "${NEOCITIES_API_KEY:-}" ]]; then
  echo "NEOCITIES_API_KEY is not set." >&2
  echo "Export it locally or add it as a GitHub Actions repository secret." >&2
  exit 1
fi

if [[ ! -f "$SITE_DIR/index.html" ]]; then
  echo "Site root not found at $SITE_DIR (missing index.html)." >&2
  exit 1
fi

form_args=()
file_count=0
while IFS= read -r -d '' file; do
  destination="${file#"$SITE_DIR"/}"
  case "$destination" in
    .git/*|.github/*|_source/*|README.md|deploy-neocities.sh|.gitignore)
      continue
      ;;
  esac
  form_args+=(-F "$destination=@$file")
  file_count=$((file_count + 1))
done < <(find "$SITE_DIR" -type f -print0 | sort -z)

if (( file_count == 0 )); then
  echo "No files found under $SITE_DIR." >&2
  exit 1
fi

echo "Uploading $file_count files from $SITE_DIR to Neocities (blackout-game)..."
curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $NEOCITIES_API_KEY" \
  "${form_args[@]}" \
  https://neocities.org/api/upload
echo
echo "Neocities upload complete."
