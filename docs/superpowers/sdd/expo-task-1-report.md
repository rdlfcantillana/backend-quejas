# Task 1 report — Configuración y limpieza de repo

**Status:** DONE_WITH_CONCERNS (minor observation on existing `.env` content; all task checks pass)
**Repo:** `/Users/rodolfocantillana/proyectos/complaints-line` (branch `main`, toplevel verified with `git rev-parse --show-toplevel`)
**Commit:** `a81be0df2c0f948867dd4f7cf190109d3a558407` — `chore(app): limpia config, saca .env y keystore de git y quita deps muertas`

## 1.1 Initial failing check

- `grep -qxF '.env' .gitignore; echo "exit=$?"` → `exit=1` (as expected).
- `git -C ... ls-files | grep -E 'complaints-line/(\.env$|android/app/debug\.keystore$)'` → listed `complaints-line/.env` and `complaints-line/android/app/debug.keystore` (both tracked, as expected).
- Pre-removal import grep (`expo-router|expo-linking|expo-updates|expo-system-ui|geolocation-service|react-native-websocket|@expo/metro-runtime` over `src App.js index.js`) → no matches (`exit=1`). Safe to remove dependencies and `index.js`.

## 1.2 Implementation

- `complaints-line/.gitignore`: added `.env`, `*.keystore`, `android/app/debug.keystore`; kept `.env*.local`.
- Created `complaints-line/.env.example` with the exact three lines from the plan (comment, `EXPO_PUBLIC_API_URL=https://backend-quejas-production.up.railway.app/api/v1`, maps comment).
- `complaints-line/.env`: already existed on disk with `EXPO_PUBLIC_API_URL=https://backend-quejas-production.up.railway.app`. Per plan wording ("Crear `.env` local (si no existe)"), it was not overwritten; only untracked from git. File remains on disk and is now ignored.
- Untracked without deleting from disk: `complaints-line/.env` and `complaints-line/android/app/debug.keystore` (`git rm --cached`). Both files still exist on disk.
- `complaints-line/package.json`: `main` remains `"expo/AppEntry.js"`; removed from `dependencies`: `expo-router`, `expo-linking`, `expo-updates`, `expo-system-ui`, `react-native-geolocation-service`, `react-native-websocket`, `@expo/metro-runtime`.
- Deleted `complaints-line/index.js` from disk and from git (dead file; `main` already pointed to `expo/AppEntry.js`).
- `complaints-line/app.json`: removed `plugins` (`expo-router`), `extra.router`, `runtimeVersion`, and `updates`; kept `extra.eas.projectId`; added `ios: { "bundleIdentifier": "com.rdlfcantillana.complaintsline", "supportsTablet": false }`; kept `android.package`, `android.versionCode`, location/storage permissions, and `web.favicon`. No maps API key added.
- `complaints-line/eas.json`: `build.preview.env.EXPO_PUBLIC_API_URL` changed to `https://backend-quejas-production.up.railway.app/api/v1`.
- Ran `npm install --no-audit --no-fund` in `complaints-line/` (exit 0, 1313 packages added). `package-lock.json` updated and included in commit (1103 lines changed: 115 insertions, 988 deletions).

## 1.3 Verification checks (all run in `complaints-line/`)

| Check | Result |
|---|---|
| `grep -qxF '.env' .gitignore && echo ok` | `ok` |
| `git -C ... ls-files \| grep -E 'complaints-line/(\.env$\|debug\.keystore$)'` | no output (`exit=1`) |
| `test -f .env.example && grep -q "EXPO_PUBLIC_API_URL=https://backend-quejas-production.up.railway.app/api/v1" .env.example && echo ok` | `ok` |
| app.json node check | `app.json ok` |
| package.json node check | `package ok` |
| eas.json node check | `eas ok` |
| `test ! -f index.js && echo ok` | `ok` |

Post-commit checks: `git status --short` is clean; `.env` and `android/app/debug.keystore` still exist on disk; `git ls-files | grep -E 'complaints-line/(\.env$|debug\.keystore$|index\.js$)'` returns no output.

## 1.4 Commit

Ran the exact plan command (`git add` on `.gitignore`, `.env.example`, `package.json`, `package-lock.json`, `app.json`, `eas.json`; `git rm --cached --ignore-unmatch` on `.env`, `debug.keystore`, `index.js`; commit with the specified message). Result: commit `a81be0df2c0f948867dd4f7cf190109d3a558407`, 9 files changed, 130 insertions(+), 1014 deletions(-).

Note: git printed a warning that committer identity was auto-configured (`rodolfo cantillana <rodolfocantillana@MacBook-Air-de-rodolfo.local>`). Commit was created successfully; no config changes were made.

## Concerns

1. Existing local `complaints-line/.env` contains `EXPO_PUBLIC_API_URL=https://backend-quejas-production.up.railway.app` (no `/api/v1`, pointing to production). Plan said to create `.env` with `http://localhost:4000/api/v1` only if it did not exist, so it was left untouched and simply untracked. If the plan intent was a localhost dev `.env`, update it locally (do not commit).
2. `app.json` `android.versionCode` line had a stray space before the comma in the original; reformatted to valid JSON. No semantic change.
