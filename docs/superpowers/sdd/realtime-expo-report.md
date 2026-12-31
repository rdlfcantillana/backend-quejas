# Task 3 (Expo) — Realtime por WebSocket

**Estado:** COMPLETADO
**Repo:** `/Users/rodolfocantillana/proyectos/complaints-line` (rama `main`)
**Commit:** `a5d0246` — `feat(app): realtime por WebSocket para quejas y respuestas`

## Cambios

- `complaints-line/package.json` y `package-lock.json`: dependencia `socket.io-client` `^4.7.5` (instalada 4.7.5).
- `complaints-line/src/api/realtime.js` (nuevo):
  - `deriveRealtimeUrl(baseUrl)` quita barras finales y el sufijo `/api/v1`.
  - `connectRealtime(token)` crea `io(url, { path: '/socket.io', auth: { token }, transports: ['websocket'], reconnection: true })`; si cambia el token, cierra el socket anterior y reconecta; mantiene listeners de eventos suscritos.
  - `disconnectRealtime()` desconecta y limpia el socket sin borrar suscripciones.
  - `subscribeRealtime(event, handler)` registra handlers por evento y devuelve función de desuscripción.
  - Sin `console.log` ni impresión de tokens.
- `complaints-line/src/lib/realtimeEvents.js` (nuevo): `classifyRealtimeEvent(event)` puro:
  - `complaint.created`, `complaint.updated` -> `'complaints'`
  - `complaint.response.created` -> `'responses'`
  - `complaint-type.changed` -> `'types'`
  - `notification.created` y desconocidos -> `'none'`
- `complaints-line/test/realtimeEvents.test.mjs` (nuevo): pruebas `node --test` del clasificador.
- `complaints-line/src/context/AuthContext.jsx`:
  - `connectRealtime` en `login` y en `applySession` (cubre restore y refresh con token nuevo).
  - `disconnectRealtime` en `clearSession` (cubre logout, expiración y sesión inválida).
- `complaints-line/src/screens/HomeScreen.jsx`: suscripción a `complaint.created` y `complaint.updated` cuando está enfocada; recarga silenciosa (`silent: true`, sin spinner de primera carga) y sin borrar la lista si falla. Se mantiene pull-to-refresh y recarga al enfocar.
- `complaints-line/src/screens/ResponsesScreen.jsx`: suscripción a `complaint.response.created` y `complaint.updated` cuando está enfocada; recarga silenciosa. Se mantiene pull-to-refresh y recarga al enfocar.

## Verificación

- `npm test` en `complaints-line/complaints-line`: 37 pruebas, 37 pass, 0 fail.
- `EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web`: exportación web exitosa (`dist`, bundle `AppEntry-db4145d52ba2d45cb2f85c970fb16459.js`, 633 módulos).

## Preocupaciones / notas

- La reconexión con token renovado depende de que el refresh de la app llame a `applySession`, que es el camino actual de `configureAuth.onTokensRefreshed` (y `refresh`). Si el backend rechaza el socket por token vencido antes de que el refresh HTTP ocurra, el reintento de socket.io usa el token viejo hasta el siguiente refresh; no se agregó listener de `connect_error` para forzar refresh porque el plan no lo pide.
- `subscribeRealtime` limpia suscripciones al desenfocar la pantalla; eventos recibidos mientras está desenfocada no se encolan, pero la recarga al enfocar (comportamiento existente) cubre el estado.
- No se probó el flujo real contra el gateway Socket.IO (tarea de backend/controlador); solo pruebas unitarias puras y export web.
