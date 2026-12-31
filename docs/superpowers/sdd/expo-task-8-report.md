# Task 8 Report — HomeScreen y ComplaintFormModal

## Status

DONE. Implemented Task 8 in `/Users/rodolfocantillana/proyectos/complaints-line` (app folder `complaints-line/`).

Commit: `3759eead6eeebd3b49082c65095db801fc900849` — `feat(app): mis quejas con estados y modal sin GPS automático ni contrato viejo`

## Files changed

- Rewritten `complaints-line/src/screens/HomeScreen.jsx`
- Rewritten `complaints-line/src/components/ComplaintFormModal.jsx`
- Created `complaints-line/src/components/LocationMap.jsx`
- Created `complaints-line/src/components/LocationMap.web.jsx`
- Modified `complaints-line/package.json` (removed `react-native-modal`)
- Modified `complaints-line/package-lock.json` (`npm install` removed 2 packages)

## Implementation summary

### HomeScreen.jsx

- State: `items`, `isLoading`, `isRefreshing`, `error`, `isModalVisible`.
- Loads via `getMyComplaints` al enfocar con `useIsFocused` (cubre montaje inicial al estar enfocada) y al recuperar foco.
- `FlatList` with `keyExtractor={(item) => item.id}`, `RefreshControl` with `colors={[theme.colors.primary]}`, pull-to-refresh using `isRefreshing`.
- States:
  - `LoadingState` on initial load.
  - `ErrorState` with `message="No pudimos cargar tus quejas."` and `onRetry`.
  - `EmptyState` with title `Aún no has creado quejas` and message `Pulsa el botón + para registrar tu primera queja.`
- `ComplaintCard({ complaint })`:
  - Type from `complaint.type.name` with safe fallback `Sin tipo`.
  - `StatusBadge` with `complaint.status`.
  - Description with expand/collapse (`Ver más` / `Ver menos`) and touch target ≥44.
  - `formatDate(complaint.createdAt)`.
  - `formatCoordinates(complaint.locationLat, complaint.locationLon)` rendered only when non-null.
- FAB `+`: 60×60 (≥56), `accessibilityRole="button"`, `accessibilityLabel="Crear queja"`.
- Title: `Mis quejas`.
- `ComplaintFormModal` receives `visible`, `onClose`, `onCreated`; `onCreated` reloads the list.
- Safe area via shared `Screen`; no hex outside `src/theme.js`.

### ComplaintFormModal.jsx

- Uses `Modal` from `react-native` with `transparent`, `animationType="slide"`, `onRequestClose={onClose}`, wrapped in `KeyboardAvoidingView` + `ScrollView`.
- Local states: `description`, `typeId`, `latitude`, `longitude`, `types`, `typesError`, `formErrors`, `submitError`, `isSubmitting`, `locationMessage`, `isLocating`.
- Loads types on open via `useEffect` keyed on `visible`, using `getComplaintTypes`; failure sets `typesError` with retry button.
- No geolocation call on mount. Only `handleUseMyLocation` calls `Location.requestForegroundPermissionsAsync` and `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })`.
- Permission denied message exact: `Permiso de ubicación denegado. Actívalo en los ajustes o marca la ubicación en el mapa.`
- GPS failure message exact: `No pudimos obtener tu ubicación. Intenta de nuevo o marca la ubicación en el mapa.`
- `Usar mi ubicación` button with `loading={isLocating}` and `accessibilityLabel="Usar mi ubicación"`.
- `LocationMap` wired with `{ latitude, longitude, onPick }`; picked coordinates update state.
- `Picker` with first item `label="Selecciona un tipo" value=""`, `type.id` / `type.name`, `accessibilityLabel="Tipo de queja"`.
- Multiline `Input` with `label="Descripción"`, `maxLength={2000}`, `accessibilityLabel="Descripción"`.
- Validation through `validateComplaintForm` with per-field errors (`description`, `typeId`, `location`); backend/API errors shown via `submitError` from `error.message`.
- Submit payload exact: `{ description: description.trim(), typeId, locationLat: latitude, locationLon: longitude }`.
- `isSubmitting` true while request; success calls `onCreated()`, `onClose()`, resets form; failure sets `submitError` and keeps modal open.
- Buttons `Cancelar` (secondary) and `Enviar queja` (`loading={isSubmitting}`, `disabled={isSubmitting}`).
- No `console.log`, `console.error`, `alert()` or `_id`.

### LocationMap.jsx (native)

- `MapView` + `Marker` from `react-native-maps`.
- Map press extracts coordinate and calls `onPick({ latitude, longitude })`.
- Marker shown when valid coordinates exist; theme tokens only, no hex.
- Default map region centered on Santa Cruz de la Sierra fallback coordinates when no location picked.

### LocationMap.web.jsx (web)

- Renders `Text` with exact copy: `El mapa solo está disponible en la app móvil. Usa "Usar mi ubicación".`
- Theme tokens only, no `react-native-maps` import (safe for web bundle).

### Dependency cleanup

- `react-native-modal` removed from `package.json`.
- `grep -rn "react-native-modal" src App.js` → no output.
- `npm install` output: `removed 2 packages, and audited 1312 packages in 12s`.

## Verification (Task 8.3 checks)

Commands run in `/Users/rodolfocantillana/proyectos/complaints-line/complaints-line`:

- `grep -n "getAllComplaints\|location_coordinates\|_id\|console.log\|alert(" src/screens/HomeScreen.jsx src/components/ComplaintFormModal.jsx` → no output (exit 1).
- `grep -n "getCurrentPositionAsync\|requestForegroundPermissionsAsync" src/components/ComplaintFormModal.jsx` → only lines 84 and 92, both inside `handleUseMyLocation` (function spans lines 80–110).
- `grep -n "accessibilityLabel=\"Crear queja\"\|accessibilityLabel=\"Usar mi ubicación\"" src/screens/HomeScreen.jsx src/components/ComplaintFormModal.jsx` → present (`HomeScreen.jsx:126`, `ComplaintFormModal.jsx:243`).
- `grep -n "locationLat" src/components/ComplaintFormModal.jsx src/api/complaints.js` → present (`ComplaintFormModal.jsx:121,135`; `complaints.js:4,6,7`).
- `grep -n "Aún no has creado quejas" src/screens/HomeScreen.jsx` → present (`HomeScreen.jsx:108`).
- `grep -n "Permiso de ubicación denegado" src/components/ComplaintFormModal.jsx` → present (`ComplaintFormModal.jsx:87`).
- `grep -n "MapView" src/components/LocationMap.jsx` → present (`LocationMap.jsx:3,30,44`).
- Extra: `grep -rnE "#[0-9A-Fa-f]{3,8}"` on the four touched files → no output.
- Extra: `grep -rn "react-native-modal" src App.js` → no output.
- `npm test` → green: 31 tests, 31 pass, 0 fail.

Task 8.1 initial failing checks observed on the previous versions:
- `HomeScreen.jsx` used `getAllComplaints`, `location_coordinates`, `_id`, `console.error` and had no `locationLat`.
- `ComplaintFormModal.jsx` used `react-native-modal`, old payload `type_id` / `location_coordinates`, called `requestForegroundPermissionsAsync` and `getCurrentPositionAsync` in a mount `useEffect`, and no `locationLat`.

## Commit command

Executed from `/Users/rodolfocantillana/proyectos/complaints-line`:

```
git add complaints-line/src/screens/HomeScreen.jsx complaints-line/src/components/ComplaintFormModal.jsx complaints-line/src/components/LocationMap.jsx complaints-line/src/components/LocationMap.web.jsx complaints-line/package.json complaints-line/package-lock.json
git commit -m "feat(app): mis quejas con estados y modal sin GPS automático ni contrato viejo"
```

Result: commit `3759eead6eeebd3b49082c65095db801fc900849`, 6 files changed, 2 new files, working tree clean.

## Concerns / notes

- Per Global Constraints, `npx expo export` was NOT run in Task 8 (deferred to Task 11). No device/emulator/Playwright run was performed for this task; validation was limited to the plan's grep checks and `npm test`.
- `LocationMap` uses a controlled `region` with fixed deltas, so panning snaps back until the user taps a point; sufficient for tap-to-pick, but a future refinement could use `initialRegion` + ref for free panning.
- The default map center is Santa Cruz de la Sierra (`-17.7833, -63.1821`) as a neutral fallback; coordinates come from GPS or map press before submit.
- `HomeScreen` error state uses the fixed requirement message `No pudimos cargar tus quejas.` while keeping the API error in state; detailed server messages are not displayed on the list screen by design.
- `react-native-modal` removal updated `package-lock.json`; `npm install` reported 61 pre-existing audit vulnerabilities unrelated to this change.
