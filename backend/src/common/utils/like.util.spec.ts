import { escapeLike } from './like.util';

describe('escapeLike', () => {
  it('escapa backslash, porcentaje y guion bajo con backslash', () => {
    expect(escapeLike('50%_a\\b')).toBe('50\\%\\_a\\\\b');
  });
});
