export interface EmailTemplateInput {
  subject: string;
  text: string;
}

/**
 * Paleta de Línea de Quejas en notación rgb() (sin literales hex). Los
 * correos no cargan fuentes externas: si el cliente no tiene la fuente,
 * cae a la pila del sistema.
 */
const COLORS = {
  canvas: 'rgb(246, 248, 250)',
  card: 'rgb(255, 255, 255)',
  footerSurface: 'rgb(246, 248, 250)',
  ink: 'rgb(23, 32, 42)',
  secondary: 'rgb(90, 103, 117)',
  border: 'rgb(226, 232, 240)',
  primary: 'rgb(18, 92, 160)',
  primarySoft: 'rgb(219, 234, 254)',
  primarySoftBorder: 'rgb(37, 99, 235)',
  primarySoftInk: 'rgb(30, 64, 175)',
  white: 'rgb(255, 255, 255)',
} as const;

const FONT_STACK =
  "-apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";
const MONO_FONT_STACK =
  "ui-monospace, SFMono-Regular, Menlo, Consolas, 'Liberation Mono', monospace";

const MAX_PREHEADER_LENGTH = 110;
const FALLBACK_SUBJECT = 'Mensaje de Línea de Quejas';
const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi;
const STANDALONE_URL_PATTERN = /^https?:\/\/[^\s<>"']+$/i;
const RECOVERY_CODE_PATTERN =
  /(.*?)Tu código de recuperación es:\s*(\d{6})(?!\d)(.*)$/i;
const TRAILING_PUNCTUATION = '.,;:!?…»”’';

type BodyUnit =
  | { kind: 'text'; html: string }
  | { kind: 'code'; code: string }
  | { kind: 'cta'; url: string };

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function countChar(value: string, char: string): number {
  return value.split(char).length - 1;
}

/**
 * Separa la puntuación que queda pegada al final de una URL para que el
 * enlace no se coma comas, puntos ni paréntesis de cierre del texto.
 */
function splitTrailingPunctuation(raw: string): {
  url: string;
  trailing: string;
} {
  let url = raw;
  let trailing = '';

  while (url.length > 0) {
    const last = url[url.length - 1];
    if (TRAILING_PUNCTUATION.includes(last)) {
      trailing = `${last}${trailing}`;
      url = url.slice(0, -1);
      continue;
    }

    const unmatched =
      (last === ')' && countChar(url, '(') < countChar(url, ')')) ||
      (last === ']' && countChar(url, '[') < countChar(url, ']')) ||
      (last === '}' && countChar(url, '{') < countChar(url, '}'));

    if (unmatched) {
      trailing = `${last}${trailing}`;
      url = url.slice(0, -1);
      continue;
    }

    break;
  }

  return { url, trailing };
}

function renderInline(text: string): string {
  let result = '';
  let lastIndex = 0;
  const pattern = new RegExp(URL_PATTERN.source, 'gi');
  let match = pattern.exec(text);

  while (match) {
    const raw = match[0];
    const { url, trailing } = splitTrailingPunctuation(raw);

    result += escapeHtml(text.slice(lastIndex, match.index));

    if (/^https?:\/\/\S+$/i.test(url)) {
      result += `<a href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer" style="color:${COLORS.primary};text-decoration:underline;word-break:break-word;">${escapeHtml(url)}</a>`;
    } else {
      result += escapeHtml(raw);
    }

    result += escapeHtml(trailing);
    lastIndex = match.index + raw.length;
    match = pattern.exec(text);
  }

  result += escapeHtml(text.slice(lastIndex));
  return result;
}

/** Devuelve la URL solo si toda la línea es un enlace http(s). */
function standaloneUrl(line: string): string | null {
  const trimmed = line.trim();
  if (!STANDALONE_URL_PATTERN.test(trimmed)) return null;

  const { url } = splitTrailingPunctuation(trimmed);
  if (!/^https?:\/\/\S+$/i.test(url)) return null;

  const rest = url.replace(/^https?:\/\//i, '');
  if (/https?:\/\//i.test(rest)) return null;

  return url;
}

function parseUnits(text: string): BodyUnit[] {
  const units: BodyUnit[] = [];
  const normalized = text.replace(/\r\n?/g, '\n');
  const paragraphs = normalized.split(/\n[ \t]*\n+/);

  for (const paragraph of paragraphs) {
    if (!paragraph.trim()) continue;

    let pending: string[] = [];
    const flush = () => {
      if (pending.length === 0) return;
      units.push({
        kind: 'text',
        html: pending.map(renderInline).join('<br>'),
      });
      pending = [];
    };

    for (const line of paragraph.split('\n')) {
      const trimmed = line.trim();
      if (!trimmed) {
        flush();
        continue;
      }

      const recovery = RECOVERY_CODE_PATTERN.exec(trimmed);
      if (recovery) {
        const before = recovery[1].trim();
        const after = recovery[3].trim();
        if (before) pending.push(before);
        flush();
        units.push({ kind: 'code', code: recovery[2] });
        if (after && !/^[.,;:]+$/.test(after)) {
          units.push({ kind: 'text', html: renderInline(after) });
        }
        continue;
      }

      const url = standaloneUrl(trimmed);
      if (url) {
        flush();
        units.push({ kind: 'cta', url });
        continue;
      }

      pending.push(trimmed);
    }

    flush();
  }

  return units;
}

function marginValue(marginBottom: number): string {
  return marginBottom === 0 ? '0' : `0 0 ${marginBottom}px 0`;
}

function renderTextUnit(html: string, marginBottom: number): string {
  return `<p style="margin:${marginValue(marginBottom)};font-family:${FONT_STACK};font-size:15px;line-height:24px;letter-spacing:-0.005em;color:${COLORS.ink};">${html}</p>`;
}

function renderCodeUnit(code: string, marginBottom: number): string {
  const spacer =
    marginBottom > 0
      ? `<tr><td height="${marginBottom}" style="height:${marginBottom}px;font-size:0;line-height:0;">&nbsp;</td></tr>`
      : '';

  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
  <tr>
    <td align="center" bgcolor="${COLORS.primarySoft}" style="background-color:${COLORS.primarySoft};border:1px solid ${COLORS.primarySoftBorder};border-radius:12px;padding:20px 16px 18px 16px;">
      <p style="margin:0 0 8px 0;font-family:${FONT_STACK};font-size:11px;line-height:16px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${COLORS.primarySoftInk};">Tu código de recuperación</p>
      <p style="margin:0;font-family:${MONO_FONT_STACK};font-size:32px;line-height:40px;font-weight:700;letter-spacing:0.16em;color:${COLORS.primarySoftInk};-webkit-user-select:all;user-select:all;">${escapeHtml(code)}</p>
    </td>
  </tr>
  ${spacer}
</table>`;
}

function renderCtaUnit(url: string, marginBottom: number): string {
  const escaped = escapeHtml(url);

  return `<table role="presentation" cellpadding="0" cellspacing="0" border="0">
  <tr>
    <td align="center" bgcolor="${COLORS.primary}" style="background-color:${COLORS.primary};border-radius:10px;mso-padding-alt:14px 28px;">
      <a href="${escaped}" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:14px 28px;font-family:${FONT_STACK};font-size:15px;line-height:20px;font-weight:600;letter-spacing:-0.005em;color:${COLORS.white};text-decoration:none;border-radius:10px;background-color:${COLORS.primary};">Abrir enlace</a>
    </td>
  </tr>
  <tr><td height="8" style="height:8px;font-size:0;line-height:0;">&nbsp;</td></tr>
</table>
<p style="margin:${marginValue(marginBottom)};font-family:${FONT_STACK};font-size:13px;line-height:20px;color:${COLORS.secondary};">Si el botón no funciona, copia y pega este enlace:<br><a href="${escaped}" target="_blank" rel="noopener noreferrer" style="color:${COLORS.primary};text-decoration:underline;word-break:break-all;">${escaped}</a></p>`;
}

function renderUnit(unit: BodyUnit, isLast: boolean): string {
  const marginBottom = isLast ? 0 : 16;

  switch (unit.kind) {
    case 'text':
      return renderTextUnit(unit.html, marginBottom);
    case 'code':
      return renderCodeUnit(unit.code, marginBottom);
    case 'cta':
      return renderCtaUnit(unit.url, marginBottom);
  }
}

function buildPreheader(text: string, subject: string): string {
  const firstLine =
    text
      .replace(/\r\n?/g, '\n')
      .split('\n')
      .map((line) => line.replace(/\s+/g, ' ').trim())
      .find((line) => line.length > 0) ?? '';
  const source = firstLine || subject.replace(/\s+/g, ' ').trim();
  if (!source) return '';

  const shortened =
    source.length > MAX_PREHEADER_LENGTH
      ? `${source.slice(0, MAX_PREHEADER_LENGTH - 1).trimEnd()}…`
      : source;

  return escapeHtml(shortened);
}

/**
 * Renderiza el cuerpo de texto plano como HTML seguro para clientes de correo.
 * Todo el contenido se escapa; solo http(s) se convierte en enlace.
 */
export function renderEmailHtml(input: EmailTemplateInput): string {
  const subject = typeof input.subject === 'string' ? input.subject : '';
  const text = typeof input.text === 'string' ? input.text : '';
  const heading = subject.replace(/\s+/g, ' ').trim() || FALLBACK_SUBJECT;
  const escapedHeading = escapeHtml(heading);
  const preheader = buildPreheader(text, subject);
  const units = parseUnits(text);
  const bodyHtml = units
    .map((unit, index) => renderUnit(unit, index === units.length - 1))
    .join('');
  const headingMargin = bodyHtml ? 20 : 0;
  const headingMarginStyle =
    headingMargin === 0 ? '0' : `0 0 ${headingMargin}px 0`;

  return `<!doctype html>
<html lang="es" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="X-UA-Compatible" content="IE=edge">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no,url=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${escapedHeading}</title>
<style>
  body { margin: 0; padding: 0; width: 100% !important; -webkit-text-size-adjust: 100%; -ms-text-size-adjust: 100%; }
  table { border-collapse: collapse; mso-table-lspace: 0pt; mso-table-rspace: 0pt; }
  a { -webkit-text-size-adjust: 100%; }
  @media only screen and (max-width: 620px) {
    .email-wrap { padding: 16px 12px !important; }
    .email-pad { padding-left: 20px !important; padding-right: 20px !important; }
    .email-title { font-size: 22px !important; line-height: 30px !important; }
  }
</style>
</head>
<body bgcolor="${COLORS.canvas}" style="margin:0;padding:0;width:100%;background-color:${COLORS.canvas};">
<div aria-hidden="true" style="display:none;font-size:1px;line-height:1px;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;color:${COLORS.canvas};">${preheader}&nbsp;&zwnj;&nbsp;&zwnj;&nbsp;&zwnj;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" bgcolor="${COLORS.canvas}" style="width:100%;background-color:${COLORS.canvas};">
  <tr>
    <td align="center" class="email-wrap" style="padding:32px 16px;">
      <!--[if mso]><table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0"><tr><td><![endif]-->
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" class="email-card" style="width:100%;max-width:600px;background-color:${COLORS.card};border:1px solid ${COLORS.border};border-radius:16px;">
        <tr>
          <td height="4" bgcolor="${COLORS.primary}" style="height:4px;background-color:${COLORS.primary};border-radius:16px 16px 0 0;font-size:0;line-height:0;">&nbsp;</td>
        </tr>
        <tr>
          <td class="email-pad" style="padding:24px 32px 12px 32px;">
            <table role="presentation" cellpadding="0" cellspacing="0" border="0">
              <tr>
                <td width="36" height="36" align="center" valign="middle" bgcolor="${COLORS.primary}" style="width:36px;height:36px;background-color:${COLORS.primary};border-radius:10px;font-family:${FONT_STACK};font-size:17px;line-height:36px;font-weight:800;color:${COLORS.white};text-align:center;">L</td>
                <td valign="middle" style="padding-left:12px;font-family:${FONT_STACK};font-size:20px;line-height:28px;font-weight:700;letter-spacing:-0.01em;color:${COLORS.ink};">Línea de Quejas</td>
              </tr>
            </table>
          </td>
        </tr>
        <tr>
          <td class="email-pad" style="padding:8px 32px 32px 32px;">
            <h1 class="email-title" style="margin:${headingMarginStyle};font-family:${FONT_STACK};font-size:24px;line-height:32px;font-weight:700;letter-spacing:-0.02em;color:${COLORS.ink};">${escapedHeading}</h1>
            ${bodyHtml}
          </td>
        </tr>
        <tr>
          <td class="email-pad" bgcolor="${COLORS.footerSurface}" style="padding:20px 32px 24px 32px;background-color:${COLORS.footerSurface};border-top:1px solid ${COLORS.border};border-radius:0 0 16px 16px;">
            <p style="margin:0 0 4px 0;font-family:${FONT_STACK};font-size:13px;line-height:20px;font-weight:600;color:${COLORS.ink};">Línea de Quejas</p>
            <p style="margin:0;font-family:${FONT_STACK};font-size:12px;line-height:18px;color:${COLORS.secondary};">Este correo se envió automáticamente; no respondas a este mensaje.</p>
          </td>
        </tr>
      </table>
      <!--[if mso]></td></tr></table><![endif]-->
    </td>
  </tr>
</table>
</body>
</html>`;
}
