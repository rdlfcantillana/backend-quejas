# v5 — App Expo (complaints-line) report

- **Repo/rama:** `/Users/rodolfocantillana/proyectos/complaints-line`, rama `rudolfdev`
- **Commit:** `9c3882b7fdace8a65ab7e357bf36d22331bf6094` — `feat(app): estado Anulada con motivo en la tarjeta de queja` (no pusheado)

## Cambios
- `complaints-line/src/theme.js`: paleta base extraída a `palette` y nuevo `colors.status.ANULADA` neutro (`color: palette.textSecondary`, `backgroundColor: palette.disabled`). Contraste #4B5563 sobre #E5E7EB ≈ 6.2:1 (WCAG AA).
- `complaints-line/src/lib/status.js`: `STATUS_LABELS.ANULADA = 'Anulada'`; nuevo helper `cancelReasonLabel(reason)` con los 5 motivos (`DUPLICADA` Duplicada, `NO_PROCEDE` No procede, `FUERA_DE_ALCANCE` Fuera de alcance, `RETIRADA_POR_CIUDADANO` Retirada por el ciudadano, `OTRO` Otro); desconocido/null/undefined cae a `Otro`.
- `complaints-line/src/screens/HomeScreen.jsx` (`ComplaintCard`):
  - `isCancelled = status === 'ANULADA'`; `isResolved = status === 'REALIZADO' && !isCancelled`.
  - Área expandida cuando ANULADA: `<StatusBadge status={status} />` + `Motivo: <cancelReasonLabel(cancelReason)>` + `cancelNote` (texto secundario) si existe y no está vacío.
  - Oculta Calificar / Reabrir queja / bloque de valoración (`isResolved` excluye ANULADA) y oculta el botón Comentar para ANULADA.
  - Tarjeta colapsada sigue mostrando `StatusBadge` (Anulada).
- `complaints-line/test/status.test.mjs`: pruebas para presentación `ANULADA` (label + tokens de color) y `cancelReasonLabel` (5 motivos, desconocido, null, undefined).

## Verificación
- `npm test` (node --test): **56 tests, 56 pass, 0 fail** (antes 53; +3 tests).
- `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear`: OK, bundle web exportado a `dist` (`AppEntry-d62a9fbaa532dc9000cf4a93570382e4.js`, 1.08 MB). `.env` no tocado.

## Notas / preocupaciones
- `ResponsesScreen` muestra `StatusBadge` con `item.complaint?.status`, por lo que también verá "Anulada" si el backend incluye una queja anulada en respuestas; no se tocó esa pantalla (fuera de alcance).
- El historial de "Tus comentarios" en la tarjeta expandida sigue visible para ANULADA; solo se ocultaron los botones de acción (Calificar/Reabrir/Comentar) y la valoración, según el plan.
- No hay tipos TS en la app (JS puro); no hay `tsc` que correr.
- No se verificó en navegador con Playwright; el controlador lo hará en la verificación final.
