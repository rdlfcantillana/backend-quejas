import { isStrongPassword, PASSWORD_POLICY_MESSAGE } from './password-policy';

describe('password-policy', () => {
  it('acepta una contraseña con mayúscula, minúscula, dígito y símbolo de 8+', () => {
    expect(isStrongPassword('Admin12345!')).toBe(true);
  });

  it('rechaza contraseñas sin símbolo, sin mayúscula o cortas', () => {
    expect(isStrongPassword('SinSimbolo12')).toBe(false);
    expect(isStrongPassword('sinmayuscula!1')).toBe(false);
    expect(isStrongPassword('Corta1!')).toBe(false);
  });

  it('expone el mensaje exacto de la política', () => {
    expect(PASSWORD_POLICY_MESSAGE).toBe(
      'La contraseña debe tener al menos 8 caracteres e incluir mayúscula, minúscula, número y símbolo',
    );
  });
});
