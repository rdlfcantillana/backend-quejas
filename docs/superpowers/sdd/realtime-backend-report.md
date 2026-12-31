# Realtime backend — Task 1 report

## Status

DONE. Implemented the Socket.IO gateway, global RealtimeService, wiring into complaints, complaint types and notifications, unit specs and e2e coverage. All verification commands pass.

## Changes

- `backend/package.json` / `package-lock.json`
  - Runtime: `@nestjs/websockets` 11, `@nestjs/platform-socket.io` 11, `socket.io` `~4.7.5` (resolved 4.7.5).
  - Dev: `socket.io-client` `~4.7.5` (resolved 4.7.5).
- `backend/src/common/utils/cors-origins.util.ts`
  - Extracted `parseOrigins` and `resolveCorsOrigins` (`FRONTEND_URL`, `ADMIN_ORIGINS`, fallback `http://localhost:5173`).
  - `main.ts` now reuses the same helper for HTTP CORS; gateway uses it for Socket.IO CORS.
- `backend/src/modules/realtime/`
  - `realtime.types.ts`: event catalog, payload map (`complaint.created`, `complaint.updated`, `complaint.response.created`, `complaint-type.changed`, `notification.created`), envelope `{ event, at, ...payload }`, rooms (`user:<id>`, `staff`).
  - `realtime.service.ts`: `emitToStaff`, `emitToUser`, `emitToUsers`; deduplicates user ids/rooms, never throws when the Socket.IO server is not initialized or emit fails (logs warning).
  - `realtime.gateway.ts`: handshake auth from `handshake.auth.token` (raw or `Bearer`), verifies JWT with `JwtService`, reloads user from DB selecting only `id, role, isActive, deletedAt, mustChangePassword`, disconnects invalid/missing/deleted/inactive/`mustChangePassword` users, joins `user:<id>` and `staff` for `ADMIN`/`SUPPORT`, attaches `client.data.user = { id, role }`. No tokens logged; no `passwordHash` selected.
  - `realtime.module.ts`: `@Global` module exporting `RealtimeService`; imports `AuthModule`; registered in `AppModule`.
- Wiring
  - `ComplaintsService`: `create` emits `complaint.created` to staff; `assign`/`unassign`/`changeStatus`/`remove` emit `complaint.updated` to staff + affected users (`deleted: true` on remove); `addResponse` emits `complaint.response.created` to staff + creator + assignee.
  - `ComplaintTypesService`: create/update/remove emit `complaint-type.changed` (`created`/`updated`/`deleted`) to staff.
  - `NotificationsService.create`: returns created notification id and emits `notification.created` to `user:<userId>` with `{ id, complaintId, message, createdAt }`.
- Tests
  - `realtime.gateway.spec.ts`: missing/invalid/empty token, invalid/expired JWT, missing `sub`, nonexistent/deleted/inactive/`mustChangePassword` users, role-based room joins, Bearer and raw tokens, no `passwordHash` selection, `afterInit` attachment.
  - `realtime.service.spec.ts`: safe no-op/warn without server, envelope format, staff/user/multi-user rooms, deduplication, caught server errors.
  - Updated complaints, complaint-types and notifications service specs to assert realtime calls and returned notification id.
  - `test/realtime.e2e-spec.ts`: real listening app on ephemeral port with `socket.io-client`. Covers citizen creates complaint -> admin receives `complaint.created`; support assigns -> SE receives `complaint.updated` (and `notification.created`); SE responds -> citizen receives `complaint.response.created` with `response.response` (and `notification.created`); type CRUD -> `complaint-type.changed`; rejected connections without/invalid token. All event waits use a 2 s timeout.

## Verification

All commands run from `backend/`:

1. `npx tsc --noEmit -p tsconfig.json` — passed (exit 0).
2. `npx eslint "src/**/*.ts" "test/**/*.ts" --max-warnings=0` — passed (exit 0).
3. `npx jest --silent` — 27 suites passed, 158 tests passed.
4. `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas_test JWT_SECRET=0123456789abcdef0123456789abcdef npx jest --config ./test/jest-e2e.json` — 8 suites passed, 39 tests passed.

## Concerns / notes

- `RealtimeGateway` authenticates in `handleConnection` as specified by the plan. The Socket.IO client can emit `connect` before the async DB lookup and room joins finish; the e2e tests wait for room membership before triggering events. Clients should ideally not rely on events immediately after `connect` (the plan's client tasks attach listeners before actions, so this is not an issue in practice).
- `complaint.updated` to staff and to affected user rooms are emitted as separate calls to keep the `emitToStaff`/`emitToUsers` API exact. A socket present in both `staff` and an affected `user:<id>` room could receive the event twice; current role rules (citizens create, SE assignees) prevent this for existing flows.
- `notification.created` carries `createdAt` as a `Date` server-side, serialized to ISO string over the wire.
- Report left uncommitted (matches prior lanes' reports committed separately).
