# v2 admin — Task A report

## Status
DONE

## Changes
- `admin/src/types/index.ts`: added `NotificationItem` (`id`, `message`, `read`, `complaintId`, `createdAt`).
- `admin/src/api/notifications.ts` (new):
  - `listNotifications({ page, limit })` → `GET /notifications`, returns `{ data, meta }`; defensive unwrap of array/nested `data`, fallback meta, `silentError: true`.
  - `markNotificationRead(id)` → `PATCH /notifications/:id/read`, unwraps both `{ data: item }` (actual TransformInterceptor output) and nested wrappers.
  - `markAllNotificationsRead()` → `PATCH /notifications/read-all`, defensively reads `{ updated }` (number or object/nested).
- `admin/src/components/layout/NotificationBell.tsx` (new):
  - Bell button with unread count badge and aria-label `"N notificaciones sin leer"` (or `"Notificaciones"` when zero).
  - React Query key `['notifications']`, `refetchInterval: 60_000`, fetches `page: 1, limit: 50`, shows latest 10 with message, `formatDate`, unread dot and sr-only "Sin leer".
  - Clicking an unread item calls `markNotificationRead` and updates cache; footer button `"Marcar todas como leídas"` calls `markAllNotificationsRead`.
  - Loading, error + retry, and empty (`"No tienes notificaciones"`) states; Escape closes and restores focus; outside click closes; focus-visible ring and `type="button"`.
- `admin/src/components/layout/Header.tsx`: wired `NotificationBell`; added subtle `"Sin conexión en vivo"` badge inside `role="status" aria-live="polite"` shown after 3 s disconnected, hidden when connected.
- `admin/src/hooks/useRealtimeStatus.ts` (new): `useSyncExternalStore` hook over realtime connection status.
- `admin/src/lib/realtime.ts` (new): pure `isAuthSocketError(message)` (matches `UNAUTHORIZED`, "no autorizado", token/JWT/session invalid/expired/missing) and `canAttemptAuthRefresh(now, lastAttemptAt, minIntervalMs)` with 15 s window; exports `SOCKET_AUTH_REFRESH_MIN_INTERVAL_MS`.
- `admin/src/api/realtime.ts`: on `connect_error` with auth message, throttled (module-level max 1 refresh per 15 s, reset on successful `connect`) calls `refreshAccessToken()` and then `socket.connect()` when still active/disconnected; refresh failure is swallowed per HTTP interceptor contract. Exposes `getRealtimeConnected` / `subscribeRealtimeStatus`. Socket `connect`/`disconnect`/`connect_error` update status.
- `admin/src/api/realtimeEvents.ts`: `notification.created` now maps to `[['notifications']]`.
- Tests: `admin/test/realtime.test.mjs` updated mapping + added `isAuthSocketError` and throttle/reset tests; `admin/test/notifications.test.mjs` added static contract tests for API, bell, Header and realtime. 104 tests total (96 existing + 8 new).
- `admin/README.md`: updated realtime notes for notification invalidation, token refresh reconnect and offline indicator.

## Verification
- `npm test`: 104 tests, 104 pass, 0 fail.
- `npx tsc -b --noEmit`: OK.
- `npm run lint`: OK (oxlint --deny-warnings, no warnings).
- `npm run build`: OK.
- Sanity check against dev API `GET /api/v1/notifications?page=1&limit=10` returned `{ success, message, data: [], meta: { page: 1, limit: 10, total: 0, totalPages: 0 } }`.

## Concerns
- Unread badge counts `read === false` among the first 50 notifications (backend has no unread-count endpoint/filter); with more than 50 unread items the badge would undercount.
- Token refresh failure intentionally does nothing extra in the socket path; `refreshAccessToken` uses bare axios (not `apiClient`), so if the existing HTTP interceptor does not observe a request while the socket stays unauthorized, session expiry redirect relies on the 10-minute keep-alive/other API calls. Followed the task instruction not to add extra handling.
