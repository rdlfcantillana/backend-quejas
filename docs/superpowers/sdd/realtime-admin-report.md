# Realtime admin — Task 2 report

## Status
DONE

## Changes
- `admin/package.json` + `package-lock.json`: added `socket.io-client@^4.7.5`.
- `admin/src/api/realtimeEvents.ts` (new): pure `eventToQueryKeys(event)` using the admin's real React Query keys:
  - `complaint.created` / `complaint.updated` / `complaint.response.created` -> `[['complaints']]` (covers list, detail, stats, latest; all hang from `complaints`).
  - `complaint-type.changed` -> `[['complaint-types'], ['complaints']]`.
  - `notification.created` -> `[]` (admin has no notifications query).
  - Unknown events -> `[]`.
  - Exports `REALTIME_EVENTS` catalog with the five server events.
- `admin/src/api/realtime.ts` (new): `connectRealtime({ getToken, queryClient })` returns `{ disconnect }`. Uses `io(window.location.origin, { path: '/socket.io', auth: cb => ({ token: getToken() ?? '' }), transports: ['websocket','polling'], reconnection: true, reconnectionAttempts: Infinity, randomizationFactor: 0.5 })`. Subscribes to all catalog events and invalidates each mapped query key. Backend gateway accepts raw JWT in `handshake.auth.token` (confirmed in `backend/src/modules/realtime/realtime.gateway.ts`, `extractToken` accepts raw or `Bearer ` prefix), so raw token is sent.
- `admin/src/App.tsx`: `RealtimeBridge` mounted inside `QueryClientProvider`; connects only when `accessToken` exists, reads current token via `useAuthStore.getState().accessToken` in `auth` callback, disconnects on cleanup (logout/clearSession/token change).
- `admin/vite.config.ts`: `apiTarget = process.env.ADMIN_API_PROXY || 'http://localhost:4000'` shared by `/api` and new `/socket.io` proxy with `changeOrigin: true, ws: true`.
- `admin/src/pages/complaints/ComplaintsPage.tsx`, `ComplaintDetailPage.tsx`, `dashboard/DashboardPage.tsx`: `refetchInterval` raised to `60_000`.
- `admin/test/realtime.test.mjs` (new): 6 `node --test` cases for event mapping and event catalog.
- `admin/test/dashboard.test.mjs`, `admin/test/status-flow.test.mjs`: contract assertions updated from 30_000/20_000 to 60_000 to match new polling fallback.
- `admin/README.md`: Tiempo real section (connection, proxy, events, polling fallback).

## Verification
- `npm test`: 96 tests, 96 pass, 0 fail (90 existing + 6 new).
- `npx tsc -b --noEmit`: OK.
- `npm run lint`: OK (oxlint, no warnings).
- `npm run build`: OK (`tsc -b && vite build`).

## Concerns
- None blocking. Note: `notification.created` maps to `[]` because the admin has no notifications query yet; revisit if an alerts feature is added.
