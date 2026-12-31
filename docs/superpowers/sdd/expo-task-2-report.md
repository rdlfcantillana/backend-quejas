# Task 2 Report — Tema, helpers puros, componentes compartidos y runner de tests

**Status:** DONE_WITH_CONCERNS
**Commit:** e43c2df (`feat(app): tokens de tema, helpers puros y componentes compartidos con tests`)
**Repo:** /Users/rodolfocantillana/proyectos/complaints-line (branch main, app en `complaints-line/`)

## Implementación

- `complaints-line/src/theme.js`: tokens `colors` (incluido `status` con PENDIENTE, EN_PROCESO, REALIZADO), `spacing`, `radius`, `fontSize`, `fontWeight`, `touchTarget: 44`, `controlHeight: 48`. Único archivo con valores hex.
- `complaints-line/src/lib/status.js`: `getStatusPresentation(status)` con labels `Pendiente`, `En proceso`, `Realizado`; fallback `Sin estado` con `textSecondary`/`border`.
- `complaints-line/src/lib/format.js`: `formatDate(iso)`, `formatCoordinates(lat, lon)`, `fullName({ name, lastname })`. Sin imports de React Native.
- `complaints-line/src/components/Input.jsx`: label, error vía `ErrorText`, helper, `minHeight: controlHeight` (48), `accessibilityLabel` derivado de `accessibilityLabel || label || placeholder`.
- `complaints-line/src/components/Button.jsx`: variantes primary/secondary/danger/link, `accessibilityRole="button"`, `accessibilityState={{ disabled, busy }}`, `minHeight: controlHeight` (48), `ActivityIndicator` y bloqueo de `onPress` cuando `loading`/`disabled`.
- `complaints-line/src/components/StatusBadge.jsx`: usa `getStatusPresentation`, texto coloreado con fondo y `accessibilityLabel`.
- `complaints-line/src/components/ScreenState.jsx`: exports `LoadingState`, `ErrorState`, `EmptyState`; botón reintentar con `minHeight: touchTarget` (44) y `accessibilityLabel`.
- `complaints-line/src/components/ErrorText.jsx`: `color: colors.danger`, `accessibilityRole="alert"`, `accessibilityLiveRegion="polite"`.
- `complaints-line/src/components/Screen.jsx`: `SafeAreaView` de `react-native-safe-area-context` con `edges={['top','left','right']}`, fondo `colors.background`; con `scroll` envuelve en `KeyboardAvoidingView` + `ScrollView` con `keyboardShouldPersistTaps="handled"`.
- `complaints-line/test/status.test.mjs` y `complaints-line/test/format.test.mjs`: 11 tests puros con `node:test`.
- `complaints-line/package.json`: agregado script `test`.
- `complaints-line/src/package.json`: `{"type":"module"}` para que Node trate `src/**/*.js` como ESM en el runner de tests sin tocar `babel.config.js` (CommonJS) ni migrar el resto del proyecto.

## TDD

1. Tests creados antes de la implementación; `npm test` falló inicialmente con `ERR_MODULE_NOT_FOUND` para `src/lib/status.js` (con la flag original el fallo era `node: bad option: --experimental-default-type=module`, ver Concerns).
2. Implementación creada.
3. `npm test`: 11 pass, 0 fail.

## Verificación ejecutada

- `npm test` → 11/11 pass.
- `grep -rnE "#[0-9A-Fa-f]{3,8}" src/components src/lib src/theme.js` → solo coincidencias en `src/theme.js` para los archivos nuevos; quedan 2 coincidencias preexistentes en `src/components/ComplaintFormModal.jsx` (líneas 142 y 182, fuera del alcance de Task 2; ese archivo se reescribe en Task 8).
- `grep -n "accessibilityState" src/components/Button.jsx` → línea 62.
- `grep -n 'accessibilityRole="alert"' src/components/ErrorText.jsx` → línea 11.
- `grep -n "44" src/components/Button.jsx src/components/ScreenState.jsx src/theme.js` → `src/theme.js:55: export const touchTarget = 44;` (los componentes usan `controlHeight`/`touchTarget`, sin literales duplicados).

## Concerns

1. **Node 24.15.0 eliminó `--experimental-default-type=module`**: el script exacto del plan (`node --experimental-default-type=module --test test/*.test.mjs`) falla con `node: bad option`. Se reemplazó por `node --test test/*.test.mjs` y se agregó `complaints-line/src/package.json` con `{"type":"module"}` para que `src/*.js` sea ESM. Los tests pasan.
2. **Hex preexistente en `ComplaintFormModal.jsx`**: el grep global de la tarea aún reporta 2 hex en ese archivo viejo, que será reescrito en Task 8. Todos los archivos creados/reescritos en esta tarea cumplen cero hex fuera de `theme.js`.
3. **Archivo extra no listado en el plan**: `complaints-line/src/package.json` (necesario por el punto 1).
