# Task 3 Report — Validaciones puras

**Status:** DONE_WITH_CONCERNS
**Commit:** ed5d75a (`feat(app): validaciones puras de formularios con tests`)
**Repo:** /Users/rodolfocantillana/proyectos/complaints-line (branch main, app en `complaints-line/`)

## Implementación

- `complaints-line/src/lib/validation.js` (ESM, sin imports de React Native, expo, axios ni AsyncStorage). Exports:
  - `isValidEmail(value)`: regex `/^[^\s@]+@[^\s@]+\.[^\s@]+$/` sobre `String(value).trim().toLowerCase()`; null/undefined → false.
  - `isValidCi(value)`: regex `/^\d{5,10}$/` sobre `String(value).trim()`.
  - `validatePassword(value)`: `null` si cumple 8+ caracteres, mayúscula, minúscula, dígito y símbolo `/[^A-Za-z0-9\s]/`; si no, mensaje de policy.
  - `validateLoginForm({ identifier, password })`: `'Ingresa tu cédula o correo.'`, `'Ingresa tu contraseña.'`.
  - `validateRegisterForm({ name, lastname, ci, email, password, confirmPassword })`: mensajes exactos del plan (nombre, apellido, cédula vacía/longitud, correo vacío/inválido, policy de contraseña, confirmación vacía/distinta).
  - `validateForgotPasswordForm({ email })`: correo vacío/inválido.
  - `validateComplaintForm({ description, typeId, locationLat, locationLon })`: descripción obligatoria / mínimo 10 / máximo 2000 (sobre texto con `trim`), tipo obligatorio, ubicación con ambos números finitos; mensajes exactos.
  - `validateProfileForm({ name, lastname, email })`: mismos mensajes de nombre/apellido/correo que registro.
  - `validateChangePasswordForm({ currentPassword, newPassword, confirmPassword })`: actual obligatoria, policy para nueva, confirmación igual que registro.
  - `hasErrors(errorsObject)`: `true` solo si objeto con al menos una clave; `null`/`undefined`/`{}` → false.
- `complaints-line/test/validation.test.mjs`: 10 tests puros con `node:test`; cubren todos los casos exigidos en el plan (email válido/inválido/espacios, límites de CI, password sin cada clase, descripción 9/10/2000/2001/solo espacios, `validateComplaintForm` sin `typeId` y con `locationLat:null`, confirmación distinta, `hasErrors({})`) más login, registro, forgot, perfil y cambio de contraseña.

## TDD

1. Test creado antes de la implementación.
2. `npm test` falló con `ERR_MODULE_NOT_FOUND` para `src/lib/validation.js` (los 11 tests previos de `status`/`format` pasaban).
3. Implementación creada.
4. `npm test`: 21 pass, 0 fail.

## Verificación ejecutada

- `npm test` → 21/21 pass (`status`, `format`, `validation`), 0 fail.
- `grep -n "export function" src/lib/validation.js` → 10 funciones listadas: `isValidEmail`, `isValidCi`, `validatePassword`, `validateLoginForm`, `validateRegisterForm`, `validateForgotPasswordForm`, `validateComplaintForm`, `validateProfileForm`, `validateChangePasswordForm`, `hasErrors`.

## Concerns

1. **Mensaje de `validatePassword` no fijado en el plan**: el plan define la policy pero no el string exacto. Se eligió `'La contraseña debe tener al menos 8 caracteres, con mayúscula, minúscula, número y símbolo.'`, coherente con el helper de `RegisterScreen` (`'Mínimo 8 caracteres, con mayúscula, minúscula, número y símbolo.'`). Los tests verifican tipo string / null, no el texto literal. Si el backend usa un mensaje distinto, ajustarlo en un solo lugar (`PASSWORD_POLICY_ERROR`).
2. **`validateProfileForm` exige los tres campos no vacíos**: el plan dice "campos vacíos se omiten al enviar" en Task 10 y "mismos mensajes de nombre/apellido/email" en Task 3. Se implementó validación de los tres campos como en registro; la omisión de campos vacíos corresponde al payload en ProfileScreen. Si Task 10 requiere permitir enviar solo un campo, habrá que ajustar `validateProfileForm` o construir el objeto antes de validar.
3. **Contraseña con espacios**: `validatePassword` no hace `trim` (los espacios son parte de la contraseña); un espacio final no invalida una contraseña que ya cumple la policy. Los formularios sí tratan campos solo-espacios como vacíos para actual/nueva/confirmación.
