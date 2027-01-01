import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (p: string): string => readFileSync(new URL(`../src/${p}`, import.meta.url), 'utf8');

test('LoginPage: marca, campos, redirección por rol y recuperación', () => {
  const src = read('pages/login/LoginPage.tsx');
  for (const token of [
    'Inicia sesión',
    'Correo o CI',
    'homePathForRole',
    '¿Olvidaste tu contraseña?',
  ]) {
    assert.ok(src.includes(token), `LoginPage.tsx debe contener ${token}`);
  }
});

test('ForgotPasswordDialog: aviso neutral y flujo de recuperación', () => {
  const src = read('components/auth/ForgotPasswordDialog.tsx');
  for (const token of [
    'Si el correo está registrado, recibirás un código de recuperación.',
    'forgotPassword',
    'verifyResetCode',
    'resetPassword',
  ]) {
    assert.ok(src.includes(token), `ForgotPasswordDialog.tsx debe contener ${token}`);
  }
});

test('ChangePasswordModal: campos, modo forzado no descartable y error de contraseña actual', () => {
  const src = read('components/auth/ChangePasswordModal.tsx');
  for (const token of [
    'Contraseña actual',
    'dismissible={false}',
    'La contraseña actual no es correcta.',
  ]) {
    assert.ok(src.includes(token), `ChangePasswordModal.tsx debe contener ${token}`);
  }
});
