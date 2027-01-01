# Migración app Expo a TypeScript

## Resumen

- Repo: `/Users/rodolfocantillana/proyectos/complaints-line` (rama `rudolfdev`).
- Commit: `1f3cf43` — `refactor(app): migra la app Expo a TypeScript estricto con tipos de contrato API y tests en TS`.
- Sin push. `dist` no commiteado (ignorado por git).
- Sin tocar `.env`.

## Archivos renombrados (git mv)

- `App.js` → `App.tsx`.
- Todos los `src/**/*.jsx` → `.tsx`: componentes (`BottomSheet`, `Button`, `CommentModal`, `ComplaintFormModal`, `ErrorText`, `InlineMessage`, `Input`, `LocationMap`, `LocationMap.web`, `RatingModal`, `Screen`, `ScreenState`, `StatusBadge`), contextos (`AuthContext`, `ThemeContext`) y pantallas (`ForgotPasswordScreen`, `HomeScreen`, `HomeTabs`, `LoginScreen`, `MainScreen`, `NotificationsScreen`, `ProfileScreen`, `RegisterScreen`, `ResponsesScreen`).
- Todos los `src/**/*.js` → `.ts`: `src/api/*` (auth, client, complaints, notifications, realtime), `src/hooks/*`, `src/lib/*`, `src/theme.ts`.
- `test/*.test.mjs` → `test/*.test.ts` (9 archivos, mismos 56 tests).

Archivos nuevos: `tsconfig.json`, `src/types.ts`, `src/navigation/types.ts`, `src/lib/errors.ts`, `test/package.json` (`{"type":"module"}` para ejecución ESM nativa de tests sin warning).

## Tipos añadidos

- `src/types.ts`: `Role`, `ComplaintStatus`, `Priority`, `CancelReason`, `UserRef`, `User`, `AuthUser`, `AuthSession`, `AuthPayload`, `SessionUpdate`, `ComplaintType`, `Complaint`/`ComplaintListItem`, `ComplaintDetail`, `ComplaintResponseItem`, `ComplaintMessage`, `MyResponseItem`, `NotificationItem`, `PaginatedMeta`, `ApiResponse<T>`, `Paginated<T>`, `ApiFieldError`, `ApiErrorDetail`, `ApiErrorEnvelope`, `RequestConfigExtras`, `RawApiError`.
- `src/api/*`: client con `AuthHooks`, `AuthConfig` (`_skipAuth`, `_retried`), interceptor de refresh tipado; `complaints.ts` con genéricos `Paginated<Complaint>`, `Paginated<MyResponseItem>`, `createComplaint`, `buildRatingPayload`; `notifications.ts` con `NotificationItem`; `realtime.ts` con `Socket`, handlers y `subscribeRealtime`.
- `src/context/AuthContext.tsx`: `AuthContextValue` completo (`user`, `accessToken`, `isLoading`, `login`, `logout`, `refresh`, `restore`, `updateUser`, `applySession`).
- `src/context/ThemeContext.tsx`: `ThemeValue` con `Palette`.
- `src/theme.ts`: `Palette`, `PaletteInput`, `StatusTone` (tokens `as const`).
- `src/hooks/*`: retornos tipados (`useReducedMotion(): boolean`, `UnreadNotificationsState`).
- Componentes: props interfaces (`BottomSheetProps`, `ButtonProps` + `ButtonVariant`, `InputProps`, `ErrorTextProps`, `InlineMessageProps` + `InlineMessageTone`, `ScreenProps`, `LoadingStateProps`, `ErrorStateProps`, `EmptyStateProps`, `StatusBadgeProps`, `LocationMapProps`/`MapCoordinate` en nativo y web, `ComplaintFormModalProps`, `RatingModalProps`, `CommentModalProps`), `createStyles(colors: Palette)`.
- Pantallas: `RootStackParamList`, `HomeTabParamList` (`src/navigation/types.ts`), `StackScreenProps<RootStackParamList, ...>` en Main/Login/Register/ForgotPassword, `createStackNavigator<RootStackParamList>()`, `createBottomTabNavigator<HomeTabParamList>()`, props de `ComplaintCard`, `ResponseCard`, `NotificationRow`, y estados tipados (`Complaint[]`, `MyResponseItem[]`, `NotificationItem[]`, `ComplaintMessage[]`, `FormErrors`).
- `src/lib/*`: firmas estrictas pero pragmáticas para validadores/formatos que reciben `unknown` (mantiene tolerancia runtime a `null`/`undefined`); `ApiError` con campos `status`, `code`, `fields`; `errors.ts` helper `getErrorMessage(error: unknown, fallback)`.

## tsconfig

`extends: expo/tsconfig.base`, `strict: true`, `noEmit: true`, `allowImportingTsExtensions: true`, `types: ["node", "react", "react-native"]`, `jsx: "react-native"`, `include: ["App.tsx", "src/**/*.ts", "src/**/*.tsx", "test/**/*.ts"]`, `exclude: ["node_modules", "dist", "android", "ios"]`. Sin alias `@/*`.

## Dependencias

devDependencies añadidas: `typescript ~5.6`, `@types/react 18.2`, `@types/node ^24`, `@types/react-native-vector-icons ^6.4.18` (los demás paquetes ya traían tipos). `package.json`: scripts `test: node --test test/*.test.ts` y `typecheck: tsc --noEmit`.

## Importaciones y compatibilidad Node 24

- Node 24 ejecuta los tests con type stripping nativo; los módulos importados por tests usan extensión explícita `.ts` (`../src/lib/apiError.ts`, `../src/api/complaints.ts`, `../src/lib/status.ts` → `../theme.ts`), y la cadena `api/complaints.ts` → `client.ts`/`apiError.ts`/`lib/realtimeAuth.ts` también.
- Metro/Expo web resuelve correctamente esas extensiones `.ts` (verificado con export).
- Resto de imports de UI quedan extensionless como antes.
- Tests usan solo sintaxis TS erasable (anotaciones, genéricos, `import type` en fuente; sin enums/namespaces/parameter properties).

## Verificación

- `npx tsc --noEmit`: OK, sin errores.
- `npm test`: 9 archivos, **56 tests / 56 pass / 0 fail**.
- `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear`: OK, bundle 657 módulos, 7 archivos exportados a `dist` (incluye `index.html`, bundle y assets).
- Sin `.js/.jsx/.mjs` restantes en `complaints-line/src`, `App.tsx` reemplazó a `App.js`, tests todos `.ts`.

## Ajustes mínimos de comportamiento

- `CommentModal` y `RatingModal`: guardan si `complaintId` es `null` antes de llamar a la API (evita llamada con id nulo).
- `client.ts`: `onSessionExpired()` ahora se espera (`await`) dentro del refresh fallido (antes no se aguardaba); mismo efecto final, evita condición de carrera al limpiar sesión.
- Resto del comportamiento runtime es idéntico.

## Pendientes / notas

- No hay workflow CI en el repo de la app que referencie `.mjs` o scripts de tests; root workflow del backend no afectado.
- Warnings de `npm audit` (63 vulnerabilidades en dependencias existentes) no relacionados con esta migración.
