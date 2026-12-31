import { renderEmailHtml } from './email.template';

describe('renderEmailHtml', () => {
  it('renderiza el código de 6 dígitos en un bloque de código', () => {
    const html = renderEmailHtml({
      subject: 'Tu código de recuperación',
      text: 'Hola,\n\nTu código de recuperación es: 123456\n\nEl código caduca en 10 minutos y solo puede usarse una vez.',
    });

    expect(html).toContain('123456');
    expect(html).toContain('Tu código de recuperación');
    expect(html).toContain('>123456</p>');
  });

  it('escapa HTML del asunto y del texto', () => {
    const html = renderEmailHtml({
      subject: 'Aviso <script>alert(1)</script>',
      text: 'Hola <script>alert(1)</script>',
    });

    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;');
  });
});
