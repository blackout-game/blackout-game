# Welcome to the Blackout

Official static rules reference, character sheet, DM screen, hex map, and bestiary for the Blackout playtest.

## Local preview

```bash
python3 -m http.server 8000
```

Open <http://localhost:8000/>. All user data is stored in the browser under `blackout.*` localStorage keys.

## Repository layout

This repository is the Neocities site root. The PDF source is kept under `_source/` for reference and is not published.

```text
index.html
rules.html
character-sheet.html
dm-screen.html
hex-map.html
bestiary.html
assets/
data/
archetypes/
_source/                 # source PDF, excluded from deployment
.github/workflows/       # Neocities deployment
deploy-neocities.sh
```

## Neocities deployment

Set the Neocities API key locally:

```bash
export NEOCITIES_API_KEY='...'
./deploy-neocities.sh
```

For GitHub Actions, add a repository secret named `NEOCITIES_API_KEY` under **Settings → Secrets and variables → Actions**. Pushes to `main` that touch site files or the deploy script publish automatically. The workflow can also be started manually with **Run workflow**.

The uploader stages the site, writes a `version.json` for the current commit, and appends `?v=<commit>` to local stylesheet, script, and image references before uploading. `theme.js` checks `version.json` and performs one cache-busting navigation if a browser is holding an older document, so a new deployment does not keep serving old CSS or JavaScript.

The uploader excludes `.git/`, `.github/`, `_source/`, `README.md`, `deploy-neocities.sh`, and `.gitignore`; only the static site is sent to Neocities.

Never commit the API key. The key is tied to the `blackout-game` Neocities site and can be rotated from Neocities settings.

