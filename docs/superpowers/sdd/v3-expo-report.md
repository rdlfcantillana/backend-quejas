# v3 Expo — Implementation report

## Status

Completado en la rama `rudolfdev` del repositorio `complaints-line` (app en subcarpeta `complaints-line/`).

## Changes

- `src/api/notifications.js`: agregado `getUnreadCount()` (`GET /notifications/unread-count`) y helper puro `extractUnreadCount` que desarrolla el envelope `{ data: { count } }` de forma defensiva.
- `src/hooks/useUnreadNotifications.js`: el contador de la tab Avisos usa `getUnreadCount()` en lugar de paginar `getNotifications({ limit: 50 })`. Se mantiene el refresco al enfocar, al recibir `notification.created`, al cambiar la app a foreground y al marcar notificaciones como leídas.
- `src/api/complaints.js`: agregados `reopenComplaint(id)`, `rateComplaint(id, { rating, comment })` (omite `comment` vacío o solo espacios mediante `buildRatingPayload`), `getComplaintMessages(id)` (devuelve arreglo) y `createComplaintMessage(id, { body })`. Todos desarrollan el envelope y los errores pasan por el interceptor existente (`ApiError`).
- `src/components/RatingModal.jsx`: modal de calificación con 5 estrellas tocables (`accessibilityRole="button"`, label `Calificar con N estrellas`, estado seleccionado visible y `accessibilityState.selected`), comentario opcional multilínea máximo 500, validación con mensaje exacto, envío con loading y manejo de error.
- `src/components/CommentModal.jsx`: modal multilínea máximo 2000, validación `Escribe tu comentario.` / límite, envío con loading y manejo de error.
- `src/screens/HomeScreen.jsx`: `ComplaintCard` ahora tiene detalle expandible (`Ver detalle` / `Ocultar detalle`).
  - Para quejas `REALIZADO`: botón `Calificar servicio` (o texto `Tu calificación: N/5` con comentario si existe) y botón `Reabrir queja` con confirmación (`Alert.alert` Cancelar/Reabrir en nativo, `window.confirm` en web) que recarga la lista y muestra `Queja reabierta`.
  - Botón `Comentar` con modal; al enviar muestra `Comentario enviado` y refresca la lista de mensajes.
  - Al expandir carga perezosamente `GET /complaints/:id/messages` y muestra la sección `Tus comentarios` con cuerpo y fecha, con estados de carga, error con reintento y vacío.
  - Los mensajes de éxito se muestran inline con `accessibilityLiveRegion="polite"`.
- `src/lib/validation.js`: agregados `validateRatingForm({ rating, comment })` y `validateMessageForm({ body })` con los mensajes exactos solicitados.
- `src/lib/rating.js`: helper puro `ratingStarLabel(value)` para etiquetas accesibles de estrellas.
- Tests: nuevos casos en `test/validation.test.mjs`, `test/notifications.test.mjs`, `test/realtimeEvents.test.mjs` (`complaint.message.created` clasifica como `none`) y nuevos `test/rating.test.mjs` y `test/complaints.test.mjs` (payload de calificación sin `comment` vacío).

## Verification

- `npm test`: 53 tests, 53 pass, 0 fail.
- `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear`: exitoso, bundle exportado a `dist/`.
- No se modificaron `.env` ni `.env.local`.

## Commit

`feat(app): reabrir queja, calificación, comentarios y contador de no leídas por endpoint` en `rudolfdev` (sin push).

## Concerns

- En web, `Alert.alert` es no-op en react-native-web; la confirmación de reabrir usa `window.confirm` y los avisos de éxito son inline para que sean visibles y verificables sin diálogos nativos. En nativo se usa `Alert.alert` con Cancelar/Reabrir.
- El botón `Comentar` está disponible en la tarjeta expandida para cualquier estado (el endpoint de mensajes solo restringe al dueño), mientras que calificar y reabrir solo aparecen en `REALIZADO`.
- `getComplaintMessages` y `getUnreadCount` asumen el envelope estándar `{ success, message, data }`; respuestas con doble envoltorio no se contemplan para estos endpoints nuevos.
