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

# Stage a versioned copy so every deploy gets a new asset URL and mobile/browser
# caches cannot keep serving the previous CSS or JavaScript.
STAGE_DIR="$(mktemp -d)"
cleanup() {
  rm -rf "$STAGE_DIR"
}
trap cleanup EXIT

if ! command -v python3 >/dev/null 2>&1; then
  echo "python3 is required for deploy cache-busting." >&2
  exit 1
fi

(cd "$SITE_DIR" && tar \
  --exclude='.git' \
  --exclude='.github' \
  --exclude='_source' \
  --exclude='README.md' \
  --exclude='deploy-neocities.sh' \
  --exclude='.gitignore' \
  --exclude='_*.html' \
  --exclude='_*.js' \
  -cf - .) | (cd "$STAGE_DIR" && tar -xf -)

VERSION="${CACHE_VERSION:-${GITHUB_SHA:-$(date -u +%Y%m%d%H%M%S)}}"
export STAGE_DIR VERSION

python3 - <<'PY'
import json
import os
import re
import time
from pathlib import Path
from urllib.parse import quote

stage = Path(os.environ["STAGE_DIR"])
version = os.environ["VERSION"]
encoded_version = quote(version, safe="-._~")
asset_pattern = re.compile(
    r'(<(?:link|script|img)\b[^>]*?\b(?:href|src)=")([^"]+)(")',
    re.IGNORECASE,
)

for html_path in stage.rglob("*.html"):
    text = html_path.read_text(encoding="utf-8")

    def add_version(match):
        prefix, url, suffix = match.groups()
        if re.match(r"^(?:[a-z][a-z0-9+.-]*:|//|#)", url, re.IGNORECASE):
            return match.group(0)
        separator = "&" if "?" in url else "?"
        return f"{prefix}{url}{separator}v={encoded_version}{suffix}"

    html_path.write_text(asset_pattern.sub(add_version, text), encoding="utf-8")

(stage / "version.json").write_text(
    json.dumps(
        {"version": version, "builtAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())},
        separators=(",", ":"),
    ),
    encoding="utf-8",
)
PY

echo "Version: $VERSION"

if [[ "${DEPLOY_DRY_RUN:-0}" == "1" ]]; then
  echo "Staged copy: $STAGE_DIR"
  grep -m1 'styles.css' "$STAGE_DIR/index.html" || true
  cat "$STAGE_DIR/version.json"
  echo
  find "$STAGE_DIR" -maxdepth 1 -type f -printf '%f\n' | sort
  exit 0
fi

form_args=()
file_count=0
while IFS= read -r -d '' file; do
  destination="${file#"$STAGE_DIR"/}"
  form_args+=(-F "$destination=@$file")
  file_count=$((file_count + 1))
done < <(find "$STAGE_DIR" -type f -print0 | sort -z)

if (( file_count == 0 )); then
  echo "No files found under $STAGE_DIR." >&2
  exit 1
fi

echo "Uploading $file_count files to Neocities (blackout-game)..."
curl --fail-with-body --silent --show-error \
  -H "Authorization: Bearer $NEOCITIES_API_KEY" \
  "${form_args[@]}" \
  https://neocities.org/api/upload
echo
echo "Neocities upload complete."
