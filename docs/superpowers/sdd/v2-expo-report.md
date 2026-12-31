# Task B (Expo) — Avisos y reconexión de socket

**Estado:** COMPLETADO
**Repo:** `/Users/rodolfocantillana/proyectos/complaints-line` (rama `main`)
**Commit:** `9070fe8` — `feat(app): tab de avisos con no leídas y reconexión de socket con token renovado`

## Cambios

- `complaints-line/src/api/notifications.js` (nuevo):
  - `getNotifications({ page = 1, limit = 20 })`: `GET /notifications` → `{ items, meta }` usando `unwrapEnvelope`.
  - `markNotificationRead(id)`: `PATCH /notifications/:id/read`. `unwrapNotificationResponse` tolera el sobre actual `{ success, message, data: notification }` y un doble sobre `{ data: { data: notification } }`; devuelve la notificación o `null`.
  - `markAllNotificationsRead()`: `PATCH /notifications/read-all`.
  - Campos del item según backend: `id`, `message`, `read`, `complaintId`, `createdAt`.
- `complaints-line/src/screens/NotificationsScreen.jsx` (nuevo):
  - Lista con `FlatList`, pull-to-refresh, `LoadingState`, `ErrorState` y `EmptyState` con título `No tienes notificaciones`.
  - Item con mensaje, `formatDate(createdAt)`, punto de no leída, borde/fuente destacados y tap para marcar leída (API + actualización local). Evita dobles taps con `markingIdsRef`.
  - Botón `Marcar todas como leídas` visible solo cuando hay no leídas; deshabilitado con spinner mientras procesa.
  - Suscripción a `notification.created` cuando la pantalla está enfocada → recarga silenciosa.
  - Errores de acción mostrados con `ErrorText`; labels accesibles en items y botón; targets ≥44.
- `complaints-line/src/hooks/useUnreadNotifications.js` (nuevo):
  - Consulta `GET /notifications?page=1&limit=50` y cuenta `read === false` (`countUnreadNotifications`).
  - Refresca con `notification.created`, cambios locales de notificaciones, foco de tab (`screenListeners={{ focus: refreshUnread }}` en `HomeTabs`), cambios de `AppState` a `active` y al desmontar cancela/ignora respuestas viejas con `requestIdRef`.
- `complaints-line/src/screens/HomeTabs.jsx`:
  - 4ta tab `Avisos` (`Notifications`, icono Ionicons `notifications`, label `Avisos`).
  - `tabBarBadge` con el número de no leídas (oculto si 0) y `tabBarAccessibilityLabel` con el conteo.
- `complaints-line/src/lib/notifications.js` (nuevo): `countUnreadNotifications` y notificador local `notifyNotificationsChanged`/`subscribeNotificationsChanged` para actualizar el badge al marcar leídas sin esperar cambio de tab.
- `complaints-line/src/lib/realtimeAuth.js` (nuevo):
  - `isAuthSocketError(message)`: `true` para `UNAUTHORIZED`/`unauthorized`, `token` y `no autorizado`; `false` para otros errores.
  - `shouldRefreshSocket(message, lastAttemptAt, now, intervalMs)`: clasifica el error y aplica throttle de 15 s (`AUTH_SOCKET_RETRY_INTERVAL_MS`).
- `complaints-line/src/api/realtime.js`:
  - `setRealtimeAuthErrorHandler(handler)` y `getRealtimeAuthError()`.
  - En `connect_error` con error de auth: guarda el error, valida throttle y llama al handler con `message`; captura errores del handler.
  - En `connect` limpia el error de auth. `disconnectRealtime` limpia error y throttle.
- `complaints-line/src/context/AuthContext.jsx`:
  - Registra `handleRealtimeAuthError` (single-flight con `authRefreshInFlightRef`) que llama a `refresh()`; al renovar, `applySession` llama a `connectRealtime` con el token nuevo. Se limpia el handler en el cleanup del efecto.
- `complaints-line/src/lib/realtimeEvents.js`: `notification.created` → `'notifications'` y test actualizado.
- `complaints-line/README.md` (nuevo): configuración, scripts, comando de export web con `EXPO_NO_DOTENV=1`, y nota de que el mapa Android requiere `android.config.googleMaps.apiKey` en `app.json`.
- Tests nuevos: `complaints-line/test/realtimeAuth.test.mjs` y `complaints-line/test/notifications.test.mjs`.

## Verificación

- `npm test` en `complaints-line/complaints-line`: **46 pruebas, 46 pass, 0 fail**.
- `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear`: exportación web exitosa, `App exported to: dist`, bundle `AppEntry-54515773ffe0415eb194cab6fb1522f7.js` (648 módulos). `dist/` quedó actualizado (ignorado por git).
- `git status` limpio en `/Users/rodolfocantillana/proyectos/complaints-line`.

## Preocupaciones / notas

- La reconexión real contra el gateway Socket.IO no se ejecutó en vivo en esta subtarea (se verificó por inspección del backend `SOCKET_UNAUTHORIZED_MESSAGE = 'UNAUTHORIZED'` y pruebas puras de clasificación/throttle).
- El contador del badge usa la primera página (`limit=50`); si existieran más de 50 notificaciones sin leer, el badge mostraría como máximo 50. El backend no expone un conteo separado de no leídas.
- No se ejecutó verificación visual con Playwright en esta subtarea; el export web compiló sin errores.
- El `README.md` documenta `android.config.googleMaps.apiKey`, pero no se agregó la key a `app.json` (no hay key disponible y el mapa nativo no se probó).
