# Línea de Quejas — Panel administrativo

SPA del panel administrativo de **Línea de Quejas** para los roles `ADMIN`, `SUPPORT` y `SE`.
Construida con Vite, React 19, TypeScript, Tailwind CSS 4, React Router 7, TanStack Query 5,
zustand 5, zod 4 y lucide-react.

## Requisitos

- Node 24+ (los tests `test/*.test.ts` se ejecutan con type stripping nativo)
- API NestJS disponible en `/api/v1` (en desarrollo, proxy de Vite a `http://localhost:4000`)

## Arranque local

Copia `.env.example` a `.env` si necesitas cambiar la base del API:

```bash
cp .env.example .env
```

`VITE_API_URL` define la base del API (por defecto `/api/v1`). En desarrollo, el proxy de Vite reenvía `/api` a `http://localhost:4000`. El backend NestJS debe estar corriendo con MySQL en `13308` y la semilla cargada.

Cuentas semilla:

| Rol | Correo | Contraseña |
| --- | --- | --- |
| ADMIN | `admin@quejas.local` | `Admin12345!` |
| SUPPORT | `soporte@quejas.local` | `Soporte12345!` |
| SE | `se@quejas.local` | `Agente12345!` |
| CIUDADANO (solo API/app móvil) | `ciudadano@quejas.local` | `Ciudadano12345!` |

## Comandos

```bash
npm install
npm run dev       # servidor de desarrollo (puerto 5173, /api proxya a 4000)
npm test          # pruebas de contrato (node --test "test/*.test.ts")
npx tsc -b --noEmit
npm run lint      # oxlint --deny-warnings
npm run build     # tsc -b && vite build
```

## Estructura

- `src/pages/` — pantallas por ruta (login, dashboard, quejas, usuarios, tipos de queja, perfil, 404).
- `src/components/ui/` — primitivos de interfaz con tokens de `src/index.css`.
- `src/components/shared/` — componentes compuestos (modales, tablas, estados, paginación).
- `src/components/layout/` — shell protegido (`Sidebar`, `Header`, `MainLayout`, `ProtectedRoute`).
- `src/api/` — cliente axios único y funciones por dominio.
- `src/lib/` — lógica pura sin React, testeable con `node --test`.
- `src/stores/` — sesión (access token solo en memoria) y tema claro/oscuro/sistema.

## Tiempo real

- `src/api/realtime.ts` conecta Socket.IO al mismo origen (`path: '/socket.io'`) con el access token en `handshake.auth.token`.
- `src/api/realtimeEvents.ts` mapea eventos del servidor (`complaint.created`, `complaint.updated`, `complaint.response.created`, `complaint-type.changed`, `notification.created`) a las query keys de React Query que se invalidan (`notifications` alimenta la campana del Header).
- `App.tsx` abre la conexión solo con sesión activa y la cierra al hacer logout o limpiar el token.
- Ante `connect_error` por token inválido/expirado (`UNAUTHORIZED`), `realtime.ts` renueva el access token (single-flight) y reintenta la conexión, con máximo un refresh cada 15 s. El Header muestra “Sin conexión en vivo” si la conexión sigue caída.
- En desarrollo, Vite proxya `/socket.io` (con `ws: true`) al mismo destino que `/api` (`ADMIN_API_PROXY` o `http://localhost:4000`).
- El polling queda como respaldo con `refetchInterval` de 60 s en listado, detalle y dashboard.

## Seguridad y sesión

- El access token vive solo en memoria; el refresh viaja en la cookie HttpOnly `ql_rt`.
- `user` se persiste solo con `{ id, name, lastname, email, role, mustChangePassword }`.
- Los errores de API se muestran con su mensaje legible; nunca se registran tokens en consola.

## Sin PWA en v1

El spec no exige instalación ni funcionamiento offline. **Sin PWA en v1**: no se crean
`public/manifest.json`, `public/sw.js` ni `src/lib/pwa.ts`, y no se registra ningún service worker.
Cualquier solicitud offline o de instalación queda fuera del alcance de esta versión.

## Accesibilidad y temas

- WCAG 2.2 AA en tema claro y oscuro, con foco visible, navegación por teclado y targets táctiles.
- Responsive mobile first (360 / 768 / 1280) sin desbordes horizontales.
- `prefers-reduced-motion` desactiva animaciones y transiciones.
- Tokens de color, tipografía, radios y sombras definidos en `src/index.css` (ver `DESIGN.md`).
