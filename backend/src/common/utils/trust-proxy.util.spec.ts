import { parseTrustProxy } from './trust-proxy.util';

describe('parseTrustProxy', () => {
  it('interpreta la variable TRUST_PROXY', () => {
    expect(parseTrustProxy(undefined)).toBe(1);
    expect(parseTrustProxy('false')).toBe(false);
    expect(parseTrustProxy('0')).toBe(false);
    expect(parseTrustProxy('true')).toBe(true);
    expect(parseTrustProxy('2')).toBe(2);
    expect(parseTrustProxy('otro')).toBe(1);
  });
});
