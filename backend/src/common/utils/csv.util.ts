export function csvCell(value: unknown): string {
  let raw = '';
  if (typeof value === 'string') {
    raw = value;
  } else if (typeof value === 'number' || typeof value === 'boolean') {
    raw = String(value);
  } else if (value !== null && value !== undefined) {
    raw = JSON.stringify(value) ?? '';
  }
  const singleLine = raw.replace(/[\r\n]+/g, ' ');
  if (/[",]/.test(singleLine)) {
    return `"${singleLine.replace(/"/g, '""')}"`;
  }
  return singleLine;
}

export function csvDocument(rows: unknown[][]): string {
  const lines = rows.map((row) => row.map(csvCell).join(','));
  return '\uFEFF' + lines.join('\n') + '\n';
}

export function dateStamp(now: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
}
