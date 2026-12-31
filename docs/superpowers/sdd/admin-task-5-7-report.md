# Tasks 5–7 report — UI primitives A/B, shared composites and hooks

**Status:** COMPLETE
**Branch:** `main`

## Commits

- `18d9ccb` — `feat(admin): UI primitives A with token-only guard test` (Task 5)
- `de6406d` — `feat(admin): modal, table, tabs and stat primitives` (Task 6)
- `5934409` — `feat(admin): shared page composites and hooks` (Task 7)

## Task 5 — UI primitives A + token guard

### Files created

- `admin/src/components/ui/Button.tsx`
- `admin/src/components/ui/Card.tsx`
- `admin/src/components/ui/Input.tsx`
- `admin/src/components/ui/Label.tsx`
- `admin/src/components/ui/FormField.tsx`
- `admin/src/components/ui/Select.tsx`
- `admin/src/components/ui/Textarea.tsx`
- `admin/src/components/ui/PasswordInput.tsx`
- `admin/src/components/ui/Badge.tsx`
- `admin/test/no-hex.test.mjs`
- `admin/test/ui-exports.test.mjs`

### Implementation notes

- `Button` exports the exact variants (`primary | secondary | soft | ghost | destructive | outline`) and sizes (`sm | md | lg | icon | icon-sm`), with 44 px minimum touch height, `aria-busy` while loading, `Loader2` spinner with `animate-spin motion-reduce:animate-none`, and visible focus outline.
- `Input` exports `fieldBase`; `Input`, `Textarea`, and `Select` accept `error?: boolean` and set destructive borders; all controls cover default/hover/active/focus-visible/disabled/error states.
- `PasswordInput` toggles `Eye`/`EyeOff`, exposes `aria-label` (`Mostrar contraseña` / `Ocultar contraseña`), `aria-pressed`, and a 44 px toggle target.
- `FormField` uses `useId`, honors a child-provided `id`, injects `id`/`aria-describedby`/`aria-invalid` via `cloneElement`, and renders the required asterisk with a screen-reader-only `(requerido)` label.
- `Badge` implements the six required tones with `*-soft` backgrounds and matching foreground tokens, pill radius and `text-label-md`.
- `test/no-hex.test.mjs` is the exact guard from the plan; `test/ui-exports.test.mjs` asserts each required exported symbol per file.

### TDD evidence (Task 5)

1. Wrote both test files first.
2. `cd admin && npm test` failed with 9 failures from `ui-exports.test.mjs` (`falta components/ui/...`).
3. Implemented the 9 component files.
4. `cd admin && npm test` — 42 tests, 42 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0, no errors.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).

## Task 6 — UI primitives B

### Files created / modified

- Created: `admin/src/components/ui/Modal.tsx`, `Table.tsx`, `Tabs.tsx`, `PageHeader.tsx`, `StatCard.tsx`, `FilterChip.tsx`, `SegmentedControl.tsx`
- Modified: `admin/test/ui-exports.test.mjs`

### Implementation notes

- `Modal` renders through `createPortal` to `document.body`, uses `role="dialog"`, `aria-modal`, `aria-labelledby`, `aria-describedby`, traps Tab focus, handles Escape and returns focus to the previous element on close. `dismissible={false}` ignores Escape and overlay clicks and omits the close button. It supports `title`, `description`, `icon`, `iconTone`, four sizes, `footer`, `footerHint`, `submitOnModifier` (Cmd/Ctrl+Enter, skipped while `[aria-busy="true"]`), `initialFocusRef`, and uses the existing `modal-overlay`/`modal-panel` animation classes and mobile bottom-sheet layout.
- `Table` wraps rows in an `overflow-x-auto` container with `min-w-[560px]`; header cells use `text-label-caps`; includes `TableHeader` (optional `sticky`), `TableBody`, `TableRow`, `TableHead`, `TableCell`.
- `Tabs` implements `role="tablist"`, `role="tab"`, `aria-selected`, roving `tabIndex`, arrow/Home/End keyboard navigation, counts, and the sliding indicator using `.tabs-indicator`.
- `SegmentedControl` implements a keyboard-navigable `radiogroup` with `role="radio"` and `aria-checked`.
- `FilterChip` renders a pill button with `aria-pressed={active}`, extends button props, and supports optional `count`, `dot`, `icon`, and `size`.
- `PageHeader` renders the `h1`, optional eyebrow and description, and actions slot.
- `StatCard` renders optional icon + tone bubble, `tabular-nums` value, optional hint, `isLoading` skeleton, and wraps the card in a `Link` when `to` is provided.
- `Modal` state was simplified compared with Vetia to satisfy the repo's oxlint rules (`react/refs` and `react/set-state-in-effect`): refs are synchronized in effects instead of during render, and the modal mounts/unmounts directly. Entry animations (`modal-overlay`, `modal-panel`) remain active and reduced-motion is handled by existing CSS.

### TDD evidence (Task 6)

1. Extended `ui-exports.test.mjs` with Modal, Table family, Tabs, PageHeader, StatCard, FilterChip, SegmentedControl.
2. `cd admin && npm test` failed with 7 missing-file failures.
3. Implemented the 7 files and adapted `Modal` to pass lint.
4. `cd admin && npm test` — 49 tests, 49 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0, no errors.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).

## Task 7 — Shared composites and hooks

### Files created / modified

- Created: `admin/src/components/shared/ConfirmModal.tsx`, `EmptyState.tsx`, `ErrorState.tsx`, `LoadingState.tsx`, `Skeleton.tsx`, `Pagination.tsx`, `FilterBar.tsx`, `RowActionsMenu.tsx`, `RouteFallback.tsx`
- Created: `admin/src/hooks/useDebouncedValue.ts`, `usePagination.ts`
- Modified: `admin/test/ui-exports.test.mjs`

### Implementation notes

- `ConfirmModal` uses `Modal` + `Button` (`destructive` for `danger`, `primary` for `primary`), default `confirmLabel="Eliminar"`, loading state, and supports optional `error`/`children` slots for inline `role="alert"` banners needed by later 409 flows.
- `EmptyState` defaults to `No hay datos` / `No se encontraron registros`; `ErrorState` uses `role="alert"` and the `Reintentar` button (plus an optional `action` slot for a custom secondary button); `LoadingState` exposes `aria-busy="true"` with skeletons; `Skeleton` is decorative (`aria-hidden`); `RouteFallback` renders the centered login-card skeleton.
- `Pagination` renders `Anterior` / `Siguiente` / `Página N` controls, page-size selector (`pageSizeOptions = [20, 50]`), summary/default counts, and a compact mobile pager (`Página N de M`) so it never overflows at 360 px.
- `FilterBar` exports `FilterBar`, `SearchField` (`role="search"`, `sr-only` label, 44 px clear button with `Limpiar búsqueda`), and `FilterCount` (`aria-live="polite"`), and does **not** export `FilterChip` (verified by an explicit negative test).
- `RowActionsMenu` exports `RowAction` and implements an accessible popup menu (`aria-haspopup`, `aria-expanded`, `role="menu"`, `role="menuitem"`, outside-pointer dismissal, Escape with focus return, arrow/Home/End navigation, disabled items skipped).
- `useDebouncedValue<T>(value, delay = 250)` debounces with cleanup; `usePagination(initialLimit = 20)` returns `{ page, limit, params, handlePageChange, setPage }` and only scrolls smoothly when `prefers-reduced-motion` is not set.

### TDD evidence (Task 7)

1. Extended `ui-exports.test.mjs` with all shared components, hooks, and the negative `FilterBar`/`FilterChip` check.
2. `cd admin && npm test` failed with 12 failures (11 missing-file exports + negative FilterChip test because file missing).
3. Implemented the 9 shared components and 2 hooks.
4. `cd admin && npm test` — 61 tests, 61 pass, 0 fail.
5. `cd admin && npx tsc -b --noEmit` — exit 0, no errors.
6. `cd admin && npm run lint` — exit 0 (`oxlint --deny-warnings`).
7. `cd admin && npm run build` — exit 0; Vite production build completed (only the pre-existing non-fatal `__dirname` config warning from Task 1).

## Verification summary

All three tasks passed their required checks after implementation:

- `npm test`: 42/42 (Task 5), 49/49 (Task 6), 61/61 (Task 7).
- `npx tsc -b --noEmit`: exit 0 after each task.
- `npm run lint` (`oxlint --deny-warnings`): exit 0 after each task.
- `npm run build`: exit 0 after Task 7.

## Concerns / notes for later tasks

- Tasks 5–7 did not require browser validation (no pages wired yet); Playwright checks start in Task 8 onward.
- `Modal` keeps entry animation classes but not Vetia's delayed exit-unmount state; this avoids oxlint `react/set-state-in-effect` and render-time ref access warnings. Reduced motion remains covered by `index.css`.
- `ConfirmModal` (`error`, `children`) and `ErrorState` (`action`) include optional extension slots beyond the minimum Produces signature to support the 409 banner (Tasks 13–14) and custom error action (Task 12) without breaking the required props.
