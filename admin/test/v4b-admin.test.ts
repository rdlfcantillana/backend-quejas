import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import type { ComplaintListItem } from '../src/types/index.ts';
import {
  MAP_ATTRIBUTION,
  MAP_DEFAULT_CENTER,
  MAP_DEFAULT_ZOOM,
  MAP_MAX_PAGES,
  MAP_MAX_ROWS,
  MAP_PAGE_LIMIT,
  MAP_STATUS_COLORS,
  MAP_TILE_URL,
  hasValidCoordinates,
  mapFetchPageCount,
  markerPathOptions,
  mergeMappedPages,
  splitMappedComplaints,
} from '../src/lib/map.ts';
import {
  buildComplaintItems,
  buildPageItems,
  buildPaletteSections,
  buildUserItems,
  flattenPaletteSections,
  isCommandPaletteShortcut,
  movePaletteIndex,
  normalizePaletteText,
  paletteUsersPath,
} from '../src/lib/commandPalette.ts';

const read = (p: string): string => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const readSrc = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

function complaint(overrides: Partial<ComplaintListItem> = {}): ComplaintListItem {
  return {
    id: 'c1',
    description: 'Bache grande en la avenida principal frente al mercado',
    status: 'PENDIENTE',
    type: { id: 't1', name: 'Vía pública' },
    createdBy: { id: 'u1', name: 'Ana', lastname: 'Pérez' },
    assignedTo: null,
    locationLat: 10.5,
    locationLon: -66.9,
    createdAt: '2026-12-30T12:00:00.000Z',
    updatedAt: '2026-12-30T12:00:00.000Z',
    priority: 'ALTA',
    dueAt: '2026-12-30T13:00:00.000Z',
    duplicateOfId: null,
    rating: null,
    ratingComment: null,
    ratedAt: null,
    resolvedAt: null,
    reopenedCount: 0,
    cancelledAt: null,
    cancelReason: null,
    cancelNote: null,
    ...overrides,
  };
}

test('mapa: coordenadas válidas, centro, tiles y paginación', () => {
  assert.deepEqual(MAP_DEFAULT_CENTER, [10.48, -66.9]);
  assert.equal(MAP_DEFAULT_ZOOM, 6);
  assert.match(MAP_TILE_URL, /tile\.openstreetmap\.org/);
  assert.match(MAP_ATTRIBUTION, /OpenStreetMap/);
  assert.equal(MAP_PAGE_LIMIT, 100);
  assert.equal(MAP_MAX_PAGES, 5);
  assert.equal(MAP_MAX_ROWS, 500);
  assert.equal(hasValidCoordinates({ locationLat: 10.5, locationLon: -66.9 }), true);
  assert.equal(hasValidCoordinates({ locationLat: null, locationLon: null }), false);
  assert.equal(hasValidCoordinates({ locationLat: 10.5, locationLon: null }), false);
  assert.equal(hasValidCoordinates({ locationLat: 91, locationLon: 0 }), false);
  assert.equal(hasValidCoordinates({ locationLat: 0, locationLon: -181 }), false);
  assert.equal(hasValidCoordinates({ locationLat: Number.NaN, locationLon: 0 }), false);
  assert.equal(mapFetchPageCount(0), 1);
  assert.equal(mapFetchPageCount(2), 2);
  assert.equal(mapFetchPageCount(9), 5);
});

test('mapa: separa con ubicación y cuenta las que no tienen coordenadas', () => {
  const now = new Date('2026-12-31T12:00:00.000Z');
  const items = [
    complaint(),
    complaint({ id: 'c2', status: 'REALIZADO', dueAt: '2026-12-30T13:00:00.000Z' }),
    complaint({ id: 'c3', locationLat: null, locationLon: null }),
    complaint({ id: 'c4', locationLat: 10.1, locationLon: -67.2, description: 'Otra', type: { id: 't2', name: 'Agua' } }),
  ];
  const { mapped, missing } = splitMappedComplaints(items, now);
  assert.equal(mapped.length, 3);
  assert.equal(missing, 1);
  assert.equal(mapped[0].overdue, true);
  assert.equal(mapped[0].typeName, 'Vía pública');
  assert.equal(mapped[1].overdue, false);
  assert.equal(mapped[2].id, 'c4');
  assert.equal(mapped[2].typeName, 'Agua');
});

test('mapa: merge deduplica por id y respeta el tope', () => {
  const a = [complaint({ id: 'a' }), complaint({ id: 'b' })];
  const b = [complaint({ id: 'b' }), complaint({ id: 'c' })];
  assert.deepEqual(
    mergeMappedPages([a, b]).map((item) => item.id),
    ['a', 'b', 'c'],
  );
  assert.deepEqual(
    mergeMappedPages([a, b], 2).map((item) => item.id),
    ['a', 'b'],
  );
});

test('mapa: color por estado y borde rojo si está vencida', () => {
  assert.equal(MAP_STATUS_COLORS.PENDIENTE, 'var(--warning)');
  assert.equal(MAP_STATUS_COLORS.EN_PROCESO, 'var(--info)');
  assert.equal(MAP_STATUS_COLORS.REALIZADO, 'var(--success)');
  assert.equal(MAP_STATUS_COLORS.ANULADA, 'var(--muted-foreground)');
  const normal = markerPathOptions('PENDIENTE', false);
  assert.equal(normal.fillColor, 'var(--warning)');
  assert.equal(normal.weight, 2);
  const overdue = markerPathOptions('EN_PROCESO', true);
  assert.equal(overdue.fillColor, 'var(--info)');
  assert.equal(overdue.color, 'var(--destructive)');
  assert.equal(overdue.weight, 4);
});

test('PWA: manifest con campos requeridos e iconos PNG válidos 192 y 512', () => {
  const manifest = JSON.parse(read('public/manifest.webmanifest')) as {
    name: string;
    short_name: string;
    start_url: string;
    scope: string;
    display: string;
    theme_color: string;
    background_color: string;
    description: string;
    icons: { sizes: string }[];
  };
  assert.equal(manifest.name, 'Línea de Quejas');
  assert.equal(manifest.short_name, 'Quejas');
  assert.equal(manifest.start_url, '/dashboard');
  assert.equal(manifest.scope, '/');
  assert.equal(manifest.display, 'standalone');
  assert.equal(manifest.theme_color, '#0e4f55');
  assert.equal(manifest.background_color, '#f3f2ec');
  assert.ok(manifest.description.length > 10);
  const sizes = manifest.icons.map((icon) => icon.sizes);
  assert.ok(sizes.includes('192x192'));
  assert.ok(sizes.includes('512x512'));
  for (const [file, size] of [
    ['public/icon-192.png', 192],
    ['public/icon-512.png', 512],
  ]) {
    assert.ok(existsSync(new URL(`../${file}`, import.meta.url)), `falta ${file}`);
    const png = readFileSync(new URL(`../${file}`, import.meta.url));
    assert.deepEqual(
      [...png.subarray(0, 8)],
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
    );
    assert.equal(png.readUInt32BE(16), size);
    assert.equal(png.readUInt32BE(20), size);
  }
});

test('PWA: service worker precachea shell, bypass total y estrategias por ruta', () => {
  const sw = read('public/sw.js');
  for (const token of [
    "['/', '/index.html']",
    '/api/',
    '/socket.io/',
    'networkFirstNavigation',
    'staleWhileRevalidate',
    '/assets/',
    "request.mode === 'navigate'",
    "cache.put('/index.html'",
    'isBypassed',
    "request.method !== 'GET'",
  ]) {
    assert.ok(sw.includes(token), `sw.js debe contener ${token}`);
  }
  assert.ok(sw.indexOf("'/api/'") > -1);
});

test('PWA: registro solo en producción, con load y guard serviceWorker', () => {
  const main = readSrc('main.tsx');
  for (const token of [
    "import.meta.env.PROD",
    "'serviceWorker' in navigator",
    "addEventListener('load'",
    "register('/sw.js')",
  ]) {
    assert.ok(main.includes(token), `main.tsx debe contener ${token}`);
  }
  const html = read('index.html');
  assert.ok(html.includes('<link rel="manifest" href="/manifest.webmanifest"'));
  assert.ok(html.includes('<meta name="theme-color" content="#0e4f55"'));
  assert.ok(html.includes('/icon-192.png'));
});

test('mapa: página, ruta, nav y CSS Leaflet', () => {
  const page = readSrc('pages/map/MapPage.tsx');
  for (const token of [
    "import 'leaflet/dist/leaflet.css'",
    'MapContainer',
    'TileLayer',
    'CircleMarker',
    'Popup',
    'MAP_DEFAULT_CENTER',
    'MAP_DEFAULT_ZOOM',
    'markerPathOptions',
    'limit: MAP_PAGE_LIMIT',
    'h-[70vh] min-h-[420px]',
    'EmptyState',
    'ErrorState',
    'LoadingState',
    'Leyenda del mapa',
    'con ubicación',
    'sin coordenadas',
    'Vencida',
    'truncate(item.description',
    'Link',
    'to={`/complaints/${item.id}`}',
    'Ver queja',
    'No hay quejas con ubicación en este filtro',
  ]) {
    assert.ok(page.includes(token), `MapPage.tsx debe contener ${token}`);
  }
  const app = readSrc('App.tsx');
  assert.ok(app.includes("path='/map'"));
  assert.ok(app.includes("roles={['ADMIN', 'SUPPORT']}"));
  const nav = readSrc('components/layout/nav-config.ts');
  assert.ok(nav.includes("to: '/map', label: 'Mapa'"));
  assert.ok(nav.includes("prefix: '/map', title: 'Mapa'"));
  assert.ok(nav.includes('Map as MapIcon'));
  const pkg = JSON.parse(read('package.json'));
  assert.ok(pkg.dependencies.leaflet);
  assert.ok(pkg.dependencies['react-leaflet']);
  const css = readSrc('index.css');
  assert.ok(css.includes('.leaflet-container'));
  for (const token of ['aria-label="Estado"', 'aria-label="Prioridad"', 'SearchField']) {
    assert.ok(page.includes(token), `MapPage.tsx debe contener ${token}`);
  }
});

test('command palette: helpers puros de páginas, quejas y usuarios', () => {
  assert.equal(normalizePaletteText('  Mapa  '), 'mapa');
  assert.equal(normalizePaletteText('Auditoría'), 'auditoria');
  const pages = [
    { to: '/dashboard', label: 'Dashboard' },
    { to: '/map', label: 'Mapa' },
    { to: '/audit', label: 'Auditoría' },
  ];
  assert.equal(buildPageItems(pages, '').length, 3);
  assert.deepEqual(
    buildPageItems(pages, 'audit').map((item) => item.to),
    ['/audit'],
  );
  assert.deepEqual(
    buildPageItems(pages, 'MAP').map((item) => item.label),
    ['Mapa'],
  );
  assert.equal(buildPageItems(pages, 'mapa')[0].section, 'Ir a');
  assert.equal(buildPageItems(pages, 'mapa')[0].kind, 'page');

  const complaints = buildComplaintItems([
    complaint({ description: 'x'.repeat(100) }),
  ]);
  assert.equal(complaints[0].kind, 'complaint');
  assert.equal(complaints[0].to, '/complaints/c1');
  assert.equal(complaints[0].status, 'PENDIENTE');
  assert.equal(complaints[0].priority, 'ALTA');
  assert.ok(complaints[0].label.length <= 71);
  assert.ok(complaints[0].label.endsWith('…'));
  assert.ok(complaints[0].description.includes('Vía pública'));
  assert.ok(complaints[0].description.includes('Alta'));

  assert.equal(paletteUsersPath('ana@quejas.local'), '/users?q=ana%40quejas.local');
  const users = buildUserItems([
    { id: 'u1', name: 'Ana', lastname: 'Pérez', email: 'ana@quejas.local', role: 'ADMIN' },
  ]);
  assert.equal(users[0].label, 'Ana Pérez');
  assert.equal(users[0].to, '/users?q=ana%40quejas.local');
  assert.ok(users[0].description.includes('ana@quejas.local'));
  assert.ok(users[0].description.includes('Administrador'));
});

test('command palette: secciones ordenadas, flatten e índice circular', () => {
  const sections = buildPaletteSections({
    pages: [{ to: '/dashboard', label: 'Dashboard' }],
    complaints: [complaint()],
    users: [
      { id: 'u1', name: 'Ana', lastname: 'Pérez', email: 'ana@quejas.local', role: 'SE' },
    ],
    query: 'a',
  });
  assert.deepEqual(
    sections.map((section) => section.title),
    ['Ir a', 'Quejas', 'Usuarios'],
  );
  const flat = flattenPaletteSections(sections);
  assert.equal(flat.length, 3);
  assert.equal(flat[0].kind, 'page');

  const onlyPages = buildPaletteSections({
    pages: [{ to: '/dashboard', label: 'Dashboard' }],
    query: 'dash',
  });
  assert.deepEqual(onlyPages.map((section) => section.title), ['Ir a']);

  const pagesOnlyNoMatch = buildPaletteSections({
    pages: [{ to: '/dashboard', label: 'Dashboard' }],
    query: 'zzz',
  });
  assert.deepEqual(pagesOnlyNoMatch, []);

  assert.equal(movePaletteIndex(0, 1, 3), 1);
  assert.equal(movePaletteIndex(2, 1, 3), 0);
  assert.equal(movePaletteIndex(0, -1, 3), 2);
  assert.equal(movePaletteIndex(-1, 1, 3), 1);
  assert.equal(movePaletteIndex(0, 1, 0), -1);

  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: true, ctrlKey: false }),
    true,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'K', metaKey: false, ctrlKey: true }),
    true,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: false, ctrlKey: false }),
    false,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: true, ctrlKey: false, altKey: true }),
    false,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'j', metaKey: true, ctrlKey: false }),
    false,
  );
});

test('command palette: componente, acceso desde Header/MainLayout y contrato ARIA', () => {
  const palette = readSrc('components/layout/CommandPalette.tsx');
  for (const token of [
    "role=\"combobox\"",
    'aria-activedescendant',
    'aria-controls={listboxId}',
    'aria-autocomplete="list"',
    'role="listbox"',
    'role="option"',
    'role="group"',
    'aria-selected={active}',
    'aria-modal="true"',
    'aria-label="Búsqueda rápida"',
    'useDebouncedValue(query, 200)',
    'listComplaints(',
    'listUsers(',
    'limit: PALETTE_QUERY_LIMIT',
    'const PALETTE_QUERY_LIMIT = 5',
    'ArrowDown',
    'ArrowUp',
    "event.key === 'Enter'",
    "event.key === 'Escape'",
    'onMouseEnter',
    'onClick={() => selectItem(item)}',
    'trigger?.focus()',
    'inputRef.current?.focus()',
    "event.key !== 'Tab'",
    'navigate(item.to)',
    "canSearchComplaints = role === 'ADMIN' || role === 'SUPPORT'",
    "canSearchUsers = role === 'ADMIN'",
  ]) {
    assert.ok(palette.includes(token), `CommandPalette.tsx debe contener ${token}`);
  }
  const header = readSrc('components/layout/Header.tsx');
  for (const token of ['onOpenCommandPalette', 'commandPaletteTriggerRef', '⌘K', 'aria-keyshortcuts']) {
    assert.ok(header.includes(token), `Header.tsx debe contener ${token}`);
  }
  const layout = readSrc('components/layout/MainLayout.tsx');
  for (const token of ['CommandPalette', 'isCommandPaletteShortcut', 'setPaletteOpen', 'paletteTriggerRef']) {
    assert.ok(layout.includes(token), `MainLayout.tsx debe contener ${token}`);
  }
  const pages = readSrc('lib/commandPalette.ts');
  for (const token of ["section: 'Ir a'", "section: 'Quejas'", "section: 'Usuarios'", 'truncate(complaint.description, 70)']) {
    assert.ok(pages.includes(token), `commandPalette.ts debe contener ${token}`);
  }
});

test('UsersPage lee q desde la URL y mantiene el debounce', () => {
  const src = readSrc('pages/users/UsersPage.tsx');
  for (const token of [
    'useSearchParams',
    "searchParams.get('q')",
    'useDebouncedValue(search, 250)',
    'initialSearch',
  ]) {
    assert.ok(src.includes(token), `UsersPage.tsx debe contener ${token}`);
  }
  const api = readSrc('api/users.ts');
  assert.ok(api.includes('silentError'));
  const complaintsApi = readSrc('api/complaints.ts');
  assert.ok(complaintsApi.includes('options?: { silentError?: boolean }'));
});

test('branding: /settings público sin refresh ni toast de 401', () => {
  const api = readSrc('api/settings.ts');
  assert.ok(api.includes('silentError: true'));
  assert.ok(api.includes('skipAuthRefresh: true'));
  assert.ok(readSrc('hooks/useOrgName.ts').includes('retry: false'));
  assert.ok(readSrc('pages/login/LoginPage.tsx').includes('useOrgName'));
  assert.ok(readSrc('pages/settings/SettingsPage.tsx').includes('updateSettings'));
});
