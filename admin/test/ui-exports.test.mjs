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
};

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
