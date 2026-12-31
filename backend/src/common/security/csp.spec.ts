import { buildCspDirectives, servesHttps } from './csp';

describe('CSP', () => {
  it('permite tiles OSM por HTTPS en img-src sin quitar data: ni blob:', () => {
    const directives = buildCspDirectives({ NODE_ENV: 'test' });
    expect(directives.imgSrc).toEqual(["'self'", 'data:', 'blob:', 'https:']);
    expect(directives.imgSrc).toContain('https:');
    expect(directives.scriptSrc).toEqual([
      "'self'",
      "'sha256-y0kIh27H64hF/+757vKoTzsJfeUvDOZRYEWQCHcKQks='",
    ]);
    expect(directives.frameAncestors).toEqual(["'none'"]);
  });

  it('solo exige HTTPS cuando la app se sirve por HTTPS', () => {
    expect(servesHttps({ NODE_ENV: 'production' })).toBe(true);
    expect(servesHttps({ FRONTEND_URL: 'https://quejas.example' })).toBe(true);
    expect(servesHttps({ NODE_ENV: 'development' })).toBe(false);
    expect(
      buildCspDirectives({ NODE_ENV: 'production' }).upgradeInsecureRequests,
    ).toEqual([]);
    expect(
      buildCspDirectives({ NODE_ENV: 'development' }).upgradeInsecureRequests,
    ).toBeNull();
  });
});
