import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';

const files = {
  'components/ui/Button.tsx': ['Button'],
  'components/ui/Card.tsx': ['Card', 'CardHeader', 'CardTitle', 'CardContent', 'CardEyebrow'],
  'components/ui/Input.tsx': ['Input'],
  'components/ui/Label.tsx': ['Label'],
  'components/ui/FormField.tsx': ['FormField'],
  'components/ui/Select.tsx': ['Select'],
  'components/ui/Textarea.tsx': ['Textarea'],
  'components/ui/PasswordInput.tsx': ['PasswordInput'],
  'components/ui/Badge.tsx': ['Badge'],
  'components/ui/Modal.tsx': ['Modal'],
  'components/ui/Table.tsx': ['Table', 'TableHeader', 'TableBody', 'TableRow', 'TableHead', 'TableCell'],
  'components/ui/Tabs.tsx': ['Tabs'],
  'components/ui/PageHeader.tsx': ['PageHeader'],
  'components/ui/StatCard.tsx': ['StatCard'],
  'components/ui/FilterChip.tsx': ['FilterChip'],
  'components/ui/SegmentedControl.tsx': ['SegmentedControl'],
  'components/shared/ConfirmModal.tsx': ['ConfirmModal'],
  'components/shared/EmptyState.tsx': ['EmptyState'],
  'components/shared/ErrorState.tsx': ['ErrorState'],
  'components/shared/LoadingState.tsx': ['LoadingState'],
  'components/shared/Skeleton.tsx': ['Skeleton'],
  'components/shared/Pagination.tsx': ['Pagination'],
  'components/shared/FilterBar.tsx': ['FilterBar', 'SearchField', 'FilterCount'],
  'components/shared/RowActionsMenu.tsx': ['RowActionsMenu'],
  'components/shared/RouteFallback.tsx': ['RouteFallback'],
  'hooks/useDebouncedValue.ts': ['useDebouncedValue'],
  'hooks/usePagination.ts': ['usePagination'],
  'pages/NotFoundPage.tsx': ['NotFoundPage'],
};

test('FilterBar no exporta FilterChip', () => {
  const path = new URL('../src/components/shared/FilterBar.tsx', import.meta.url);
  assert.ok(existsSync(path), 'falta components/shared/FilterBar.tsx');
  const src = readFileSync(path, 'utf8');
  assert.doesNotMatch(src, /export (function|const) FilterChip\b/);
});

for (const [file, names] of Object.entries(files)) {
  test(`exports de ${file}`, () => {
    const path = new URL(`../src/${file}`, import.meta.url);
    assert.ok(existsSync(path), `falta ${file}`);
    const src = readFileSync(path, 'utf8');
    for (const name of names) {
      assert.match(
        src,
        new RegExp(`export (function|const) ${name}\\b`),
        `${file} debe exportar ${name}`,
      );
    }
  });
}

test('PWA v4: manifest.webmanifest y service worker presentes (sin manifest.json legado)', () => {
  const legacy = new URL('../public/manifest.json', import.meta.url);
  const manifest = new URL('../public/manifest.webmanifest', import.meta.url);
  const sw = new URL('../public/sw.js', import.meta.url);
  assert.equal(existsSync(legacy), false, 'public/manifest.json no debe existir');
  assert.equal(existsSync(manifest), true, 'public/manifest.webmanifest debe existir');
  assert.equal(existsSync(sw), true, 'public/sw.js debe existir');
});
