import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PASSWORD_REGEX,
  getPasswordChecks,
  isPasswordValid,
  generateInitialPassword,
  isValidCi,
} from '../src/lib/validation.ts';

test('política de contraseña', () => {
  assert.equal(isPasswordValid('Admin12345!'), true);
  assert.equal(isPasswordValid('admin12345!'), false);
  assert.equal(isPasswordValid('Admin12345'), false);
  assert.equal(isPasswordValid('Admin1!'), false);
});

test('getPasswordChecks marca cada requisito', () => {
  assert.deepEqual(getPasswordChecks('Admin12345!'), {
    length: true,
    upper: true,
    lower: true,
    number: true,
    symbol: true,
  });
  assert.deepEqual(getPasswordChecks('admin12345!'), {
    length: true,
    upper: false,
    lower: true,
    number: true,
    symbol: true,
  });
  assert.deepEqual(getPasswordChecks('Admin12345'), {
    length: true,
    upper: true,
    lower: true,
    number: true,
    symbol: false,
  });
  assert.deepEqual(getPasswordChecks('Admin1!'), {
    length: false,
    upper: true,
    lower: true,
    number: true,
    symbol: true,
  });
});

test('generateInitialPassword cumple la política en 200 iteraciones y mide 16', () => {
  for (let i = 0; i < 200; i += 1) {
    const password = generateInitialPassword();
    assert.equal(password.length, 16);
    assert.match(password, PASSWORD_REGEX);
  }
});

test('isValidCi valida solo dígitos de 5 a 10', () => {
  assert.equal(isValidCi('12345678'), true);
  assert.equal(isValidCi('123'), false);
  assert.equal(isValidCi('12.345.678'), false);
  assert.equal(isValidCi('12345678901'), false);
});
