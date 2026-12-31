# Task 11 — Verificación integral (app Expo complaints-line)

**Fecha:** 2026-12-30
**Repo app:** `/Users/rodolfocantillana/proyectos/complaints-line` (rama `main`, app en `complaints-line/`)
**Backend:** `/Users/rodolfocantillana/proyectos/backend-quejas/backend` (sin modificaciones)

## Resultado

**PASS.** `npm test` verde (31/31), export web exitoso, greps de contrato/seguridad limpios y walkthrough E2E completo contra backend local en 360x800 y 768x1024. Se aplicaron y commitearon dos correcciones menores en la app.

## 11.1 Build y tests

Comandos ejecutados en `/Users/rodolfocantillana/proyectos/complaints-line/complaints-line`:

- `npm test`
  - Resultado: `tests 31`, `pass 31`, `fail 0` (apiError, format, status, validation).
- `EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web`
  - Primer intento falló: `It looks like you're trying to use web support but don't have the required dependencies installed. Please install @expo/metro-runtime@~3.2.3`.
  - Corrección: `EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo install @expo/metro-runtime` (instaló `@expo/metro-runtime ~3.2.3`).
  - Reejecución exitosa: `Web Bundled ... (611 modules)`, `App exported to: dist`.
  - Tras los fixes se reejecutó el export: `App exported to: dist` (bundle final `AppEntry-e705e80279c3002e0630e879b6c16758.js`).
- No se necesitó la alternativa android/expo-doctor: web exportó correctamente. No se ejecutó build nativo.

## 11.2 Greps de contrato y seguridad

Ejecutados en `complaints-line/complaints-line` sobre el estado final:

| Chequeo | Resultado |
|---|---|
| `grep -rn 'Bearer \${' src` | sin salida |
| `grep -rn 'console.log' src App.js` | sin salida |
| `grep -rn 'railway.app' src` | solo `src/api/client.js:6` |
| `grep -rn 'localhost\|127.0.0.1' src App.js` | sin salida |
| `grep -rnE '#[0-9A-Fa-f]{3,8}' src/screens src/components App.js` | sin salida |
| `git ls-files \| grep -E 'complaints-line/(\.env$\|debug\.keystore$)'` | sin salida |
| `grep -rn 'access_token\|currentRoute\|currentTab\|activeTab' src App.js` | sin salida |
| `grep -rn "client: 'app'" src/api/auth.js` | presente en `src/api/auth.js:8` |

## 11.3 Walkthrough E2E contra backend local

### Servicios levantados

- Backend: compilado (`dist/src/main.js` ya estaba al día) y levantado en puerto 4010 con MySQL `127.0.0.1:13308/quejas` y seed aplicado.
  - **Nota CORS:** el backend sin `FRONTEND_URL` solo permite `http://localhost:5173`, y ese puerto está ocupado en esta máquina (admin en `127.0.0.1:5173` y otra app en `[::1]:5173`). Por eso se levantó con `FRONTEND_URL=http://localhost:8090` (solo variable de entorno; no se tocó código del backend):
    `DATABASE_URL=mysql://root:dev@127.0.0.1:13308/quejas JWT_SECRET=0123456789abcdef0123456789abcdef PORT=4010 NODE_ENV=development FRONTEND_URL=http://localhost:8090 node dist/src/main.js`
  - Antes de agregar `FRONTEND_URL` el preflight devolvió `No 'Access-Control-Allow-Origin' header` para `Origin: http://localhost:8090`; con la variable el backend respondió `access-control-allow-origin: http://localhost:8090`.
- Web export servido con `python3 -m http.server 8090 --directory dist` en `complaints-line/complaints-line`.
- Playwright MCP contra `http://localhost:8090` en viewport 360x800 y 768x1024.

### Flujos verificados

1. **Sin sesión:** abre en `MainScreen` con `Línea de Quejas`, botones `Iniciar sesión` y `Registrarme`.
2. **Registro (360x800):**
   - Envío vacío muestra errores por campo (`Ingresa tu nombre.`, `Ingresa tu apellido.`, `Ingresa tu cédula.`, `Ingresa tu correo electrónico.`, política de contraseña, `Ingresa nuevamente tu contraseña.`).
   - Registro exitoso con CI `99000001`, email `walkthrough360@quejas.local`, password `Prueba12345!`; navega a `Login` (`/auth/register` 201).
3. **Login inválido / no ciudadano:**
   - Contraseña incorrecta para ciudadano: mensaje legible `Credenciales inválidas` (`401`).
   - `admin@quejas.local / Admin12345!`: rechazado (`403`), mensaje mostrado `Esta app es solo para ciudadanos`, sin sesión (`localStorage` vacío).
4. **Login ciudadano:** `ciudadano@quejas.local / Ciudadano12345!` entra directo a `HomeTabs` con tab inicial `Quejas` (`Mis quejas`).
5. **Estado vacío:** primera vez muestra `Aún no has creado quejas` / `Pulsa el botón + para registrar tu primera queja.`.
6. **Crear queja:**
   - FAB `Crear queja` (`accessibilityLabel="Crear queja"`, 60x60) abre modal `Nueva queja`.
   - Envío vacío: `La descripción es obligatoria.`, `Selecciona un tipo de queja.`, `Marca la ubicación en el mapa o usa "Usar mi ubicación".`.
   - Descripción `Corta`: `La descripción debe tener al menos 10 caracteres.`.
   - `Usar mi ubicación` sin permiso: muestra `Permiso de ubicación denegado. Actívalo en los ajustes o marca la ubicación en el mapa.` (sin crash).
   - Con geolocalización concedida por Playwright (`grantPermissions(['geolocation'])` + coordenadas `-16.5, -68.13` vía `setGeolocation`), `Usar mi ubicación` muestra `-16.5, -68.13` y limpia errores.
   - Tipo elegido `Agua` en el picker; `Enviar queja` con loading cierra modal y la tarjeta aparece en la lista con tipo `Agua`, badge `Pendiente`, fecha `30/12/2026 23:27` y coordenadas `-16.5, -68.13`.
7. **Recarga de lista sin duplicar:** navegar/recargar mantiene exactamente 1 queja (`Bache grande en la avenida principal frente al mercado`).
8. **Respuestas:** tab `Respuestas` muestra estado vacío `Aún no hay respuestas a tus quejas` sin errores. No había respuestas creadas por backend; la rama con respuesta real y `complaint` nulo no se ejercitó en runtime (solo revisión de código con optional chaining).
9. **Perfil:**
   - Carga datos desde `/auth/me` (`Ciudadano`, `Demo`, `ciudadano@quejas.local`).
   - Editar nombre a `Ciudadano Editado` y `Guardar cambios` muestra `Perfil actualizado.` (`PATCH /auth/me` 200).
   - Cambiar contraseña con confirmación distinta: error local `Las contraseñas no coinciden.`.
   - Cambio correcto a `NuevaClave12345!`: `Contraseña actualizada.` (`PATCH /auth/change-password` 200).
   - `Cerrar sesión` vuelve a `MainScreen` y limpia `localStorage`.
   - Re-login con la nueva contraseña funciona y entra a `Quejas`.
   - Se restauraron luego nombre (`Ciudadano`) y contraseña original (`Ciudadano12345!`) usando la misma UI; login con la contraseña original verificado.
10. **Refresh / restore:**
   - Recargar con sesión activa ejecuta `POST /auth/refresh` 200 y mantiene la sesión en `Quejas`.
   - Inyectar `ql_refresh_token=invalid-refresh-token-123` en `localStorage` y recargar: `refresh` 401, limpia storage y queda en `MainScreen` sin pantalla de error.
11. **Logout con backend caído:** con backend detenido, `Cerrar sesión` deja la app en `MainScreen` y limpia `localStorage` sin crash.

## 11.4 Layout, capturas y targets

- Capturas exactas (13): `docs/superpowers/sdd/screenshots/task11/`
  - 360x800: `360-main.png`, `360-login.png`, `360-quejas-empty.png`, `360-quejas-with.png`, `360-modal.png`, `360-respuestas.png`, `360-perfil.png`
  - 768x1024: `768-login.png`, `768-quejas-empty.png`, `768-quejas-with.png`, `768-modal.png`, `768-respuestas.png`, `768-perfil.png`
- Sin scroll horizontal (`document.documentElement.scrollWidth === innerWidth` en 360 y 768) ni controles cortados.
- Auditoría DOM de interactivos (`button, a, input, select, textarea, [role=button/link/tab/combobox]`) en Quejas, Modal, Perfil y Login:
  - Todos los controles propios miden ≥44 px de alto tras el fix del picker.
  - El selector web `Tipo de queja` medía 19 px de alto; corregido a 48 px (`controlHeight`) en `ComplaintFormModal.jsx` y re-verificado en export final (360 y 768).
  - Botón back del header de React Navigation mide 30x30 visualmente en web, pero el componente define `hitSlop` de 16 px por lado (área efectiva 62x62). No se modificó.

## Fixes aplicados (commits)

1. `26af832` — `fix(app): agrega @expo/metro-runtime para exportar a web`
   - `complaints-line/package.json`, `complaints-line/package-lock.json`: agrega `@expo/metro-runtime ~3.2.3`, requerido por Expo SDK 51 para `expo export --platform web`.
2. `92d7d53` — `fix(app): asegura altura táctil del selector de tipo de queja`
   - `complaints-line/src/components/ComplaintFormModal.jsx`: `pickerContainer` con `minHeight: controlHeight` y `picker` con `minHeight: controlHeight` (48).

## Estado final y limpieza

- `git -C /Users/rodolfocantillana/proyectos/complaints-line status --short` → limpio.
- Últimos commits: `92d7d53`, `26af832`.
- Procesos locales iniciados para la verificación (backend 4010, http.server 8090) detenidos al terminar.
- Datos de prueba creados en DB: usuario `walkthrough360@quejas.local` (CI `99000001`) y queja `Bache grande en la avenida principal frente al mercado` (Agua, Pendiente) del ciudadano seed. Nombre y contraseña del ciudadano seed quedaron restaurados a `Ciudadano` / `Ciudadano12345!`.
- `complaints-line/dist` es artefacto ignorado por git; no se commiteó.

## Hallazgos / observaciones

1. **Mensaje de rol no ciudadano:** el plan esperaba `'Esta app es para ciudadanos'` (mensaje de fallback del cliente si el backend devolviera un login exitoso con rol no CIUDADANO), pero el backend rechaza antes con 403 y mensaje `'Esta app es solo para ciudadanos'` (según spec §6.1). La app muestra correctamente el mensaje del backend; no se cambió porque el contrato API manda ese texto. Queda la discrepancia literal entre plan y comportamiento real.
2. **CORS del backend:** el default `http://localhost:5173` no sirve para servir el export en 8090 sin `FRONTEND_URL`; documentado arriba. No requiere cambio de app, pero conviene tenerlo en cuenta para pruebas locales.
3. **Respuestas reales:** no se creó ninguna respuesta vía backend; solo se verificó el estado vacío. La tarjeta de respuesta con datos y el caso `complaint: null` quedan sin cubrir por E2E (código usa optional chaining y fallbacks).
4. **Back button del header:** caja visual 30x30 con hitSlop ampliado por React Navigation; aceptable si se mide el área táctil efectiva, pero un chequeo estricto por bounding box CSS lo marcaría <44.
