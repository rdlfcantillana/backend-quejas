# Rediseño de identidad visual y acabado de la app Expo (Línea de Quejas)

Fecha: 2026-12-31
Repositorio app: `/Users/rodolfocantillana/proyectos/complaints-line` (rama `rudolfdev`)
Carpeta app: `complaints-line/`
Commit: `46ae5ed` — `feat(app): nueva identidad cívica y pulido visual de componentes y pantallas` (sin push)

## Design Read y dials

**Design Read:** "Reading this as: citizen-facing civic-service mobile app (Operate mode) for everyday Latin American residents, many older or less tech-savvy, with a trust-first, calm, human language, leaning toward native iOS/Android system patterns (SF/Roboto, native controls, bottom sheets) with a deep petrol + marigold civic palette over warm paper surfaces."

**Dials:** `DESIGN_VARIANCE: 4` (una sola composición asimétrica: el héroe de Main; resto disciplinado y predecible), `MOTION_INTENSITY: 3` (feedback y una entrada orquestada; sin animación ambiental), `VISUAL_DENSITY: 4` (tarjetas con aire, jerarquía marcada, targets grandes).

**Skills aplicadas (todas las disponibles en el entorno):** `frontend-design`, `design-taste-frontend` (anti-slop adaptado a móvil: sin emoji, sin morado/azul IA, sin eyebrows ni tarjetas plantilla; candados de paleta y radios), `project-theme-adapter` (perfil civic/consumer trust-first, no SaaS), `impeccable` (craft-floor + polish: contraste, estados completos, superficies de navegador, movimiento con un solo momento) y `impeccable detect`, `react-native-best-practices` (memo, FlatList, estabilidad de callbacks), `a11y-wcag-checker` (AA 2.2: contraste, foco, targets, roles, no depender del color).
Las skills `expo-native-ui`, `expo-design-system` y `expo-animation` no están instaladas en `~/.config/opencode/skills`; se aplicó su equivalente (HIG/Material: tipografía del sistema, colores semánticos, controles nativos, animación con `Animated` nativo) sin instalar dependencias nuevas.

## Identidad y tokens (`src/theme.js`)

Paleta cívica: **petróleo profundo** como marca, **amarillo maravilla** como único acento (FAB, "Sin leer", paso actual, estrellas), superficies de **papel cálido** en claro y verde-tinta profundo en oscuro. Sin morado, sin degradados, sin glass. Todos los hex viven solo en `src/theme.js`; los componentes consumen la paleta por `useTheme()` (`src/context/ThemeContext.jsx`, sigue el esquema del sistema con `useColorScheme`).

| Rol | Claro | Oscuro |
|---|---|---|
| background (papel) | `#F4EFE4` | `#0D1615` |
| surface / surfaceMuted | `#FFFDF8` / `#EFE8DA` | `#15211F` / `#1D2C2A` |
| primary / primaryPressed | `#0E4F52` / `#093B3E` | `#6DC9BD` / `#8DDAD1` |
| primarySoft / onPrimary | `#DBEBE7` / `#FFFFFF` | `#173C3A` / `#032220` |
| accent / accentPressed / accentInk | `#E8A21C` / `#C9880F` / `#8F5E07` | `#F0B345` / `#D99A2C` / `#F0B345` |
| onAccent / accentSoft | `#221A06` / `#FBEBCB` | `#251A04` / `#3B2C0C` |
| textPrimary / textSecondary / textMuted | `#142321` / `#4B5A55` / `#58665F` | `#EEF3EE` / `#A9B7B1` / `#8B9A94` |
| border / borderStrong | `#DDD5C3` / `#8A8574` | `#2B3936` / `#6E7F7A` |
| danger / dangerPressed / dangerBg / onDanger | `#A83824` / `#87291A` / `#F9E4DE` / `#FFFFFF` | `#F58B79` / `#FFB3A6` / `#3A1813` / `#2B0703` |
| success / successBg | `#1C6B45` / `#DCEFE3` | `#7AD3A0` / `#143325` |
| warning / warningBg | `#8A5A00` / `#FBEBCB` | `#F3C15E` / `#3A2B0B` |
| info / infoBg | `#0E4F52` / `#D9EAE7` | `#8FD8CF` / `#123C3A` |
| disabled / overlay / shadow | `#E7DFCF` / `rgba(10,28,27,.55)` / `#0A2423` | `#233230` / `rgba(2,10,10,.65)` / `#000000` |
| PENDIENTE (texto / fondo / punto) | `#8A5A00` / `#FBEBCB` / `#B0730B` | `#F3C15E` / `#3A2B0B` / `#F0B345` |
| EN_PROCESO | `#0E4F52` / `#D9EAE7` / `#147379` | `#8FD8CF` / `#123C3A` / `#5CC0B4` |
| REALIZADO | `#1C6B45` / `#DCEFE3` / `#2E8A5B` | `#7AD3A0` / `#143325` / `#5DC48A` |
| ANULADA (neutro) | `#4B5A55` / `#E7DFCF` / `#6B7773` | `#A9B7B1` / `#233230` / `#71807B` |

- **Espaciado 4/8:** `4, 8, 12, 16, 20, 24, 32, 48`.
- **Radios (regla):** controles (botones, inputs) `14` (`md`); tarjetas y modales `20` (`lg`); hojas inferiores y héroe `28` (`xl`); píldoras/badges/FAB `999`; bloques internos `10` (`sm`).
- **Tipografía:** sistema nativo (SF Pro en iOS / Roboto en Android; pila del navegador en web), sin fuentes empaquetadas. Escala `12/14/16/18/22/28/34` con interlineados `16/20/24/26/28/34/40`, pesos `400/600/700/800` y tracking `-0.8` display, `-0.3` título, `0.2` etiqueta.
- **Elevación:** sombras con tinte petróleo (`#0A2423`), nunca negro puro; niveles `card`, `raised`, `fab`, `sheet`.
- **Targets:** `touchTarget = 48`, `controlHeight = 52` (por encima de 44).

## Cambios por componente

- **Button** (`components/Button.jsx`): `Pressable` con feedback de presión (cambio de tono + escala 0.985), variantes `primary`, `secondary`, `danger`, `link`, estado deshabilitado legible (no solo opacidad), `loading`, icono opcional izquierda/derecha (`Ionicons`), `accessibilityState` busy/disabled.
- **Input** (`components/Input.jsx`): etiqueta arriba siempre; caja con borde `borderStrong` (≥3:1), foco con borde de 2 px petróleo, error con borde y mensaje con icono, ayuda, multilínea, `selectionColor` de marca y **botón mostrar/ocultar contraseña** con target de 48 y etiqueta en español.
- **ErrorText / InlineMessage** (`components/ErrorText.jsx`, `components/InlineMessage.jsx` nuevo): mensajes con icono + texto (nunca solo color); tonos éxito/error/aviso/info; `role=alert` en errores.
- **StatusBadge** (`components/StatusBadge.jsx`, `lib/status.js`): píldora suave con punto de color + texto; `getStatusPresentation(status, palette)` acepta la paleta activa y conserva la firma/resultados que validan los tests (ANULADA = `textSecondary` sobre `disabled`).
- **ScreenState** (`components/ScreenState.jsx`): estados vacío/carga/error con ficha de icono (sin clip-art), título + copy orientado a la acción y botón Reintentar con icono; mensajes de carga en español por pantalla ("Cargando tus quejas…", etc.).
- **BottomSheet** (`components/BottomSheet.jsx` nuevo): hoja inferior compartida por los 3 modales: tirador, título, subtítulo, cierre de 44×44 con etiqueta "Cerrar", cuerpo desplazable y pie fijo con acciones; tope de ancho 560 en web; respeta `insets.bottom`.
- **ComplaintFormModal / CommentModal / RatingModal**: migrados a `BottomSheet`; picker con borde de marca, coordenadas con icono de pin, mensajes de ubicación como aviso, estrellas como botones de 48 con iconos `star/star-outline` y etiqueta `Calificar con N estrellas` (test de `ratingStarLabel` intacto), contador de caracteres como ayuda.
- **LocationMap.web**: bloque informativo con icono de mapa en `primarySoft`.
- **MainScreen**: héroe de app ciudadana: marca (sello petróleo con megáfono) + titular "Tu barrio se escucha.", bajada clara, vista previa real del producto (queja de ejemplo con `StatusBadge` "En proceso" y línea de avance Recibida → En revisión → Resuelta), y acciones "Iniciar sesión" / "Registrarme" + nota "Gratuito y para toda la comunidad." Entrada orquestada con `Animated.stagger` (420 ms, ease-out); se anula con movimiento reducido. Scroll seguro en pantallas bajas.
- **LoginScreen / RegisterScreen / ForgotPasswordScreen**: título 28/800, subtítulo, formulario en tarjeta de superficie, `InlineMessage` para errores/éxito, enlaces de 48 px ("Crear cuenta", "¿Olvidaste tu contraseña?"), botón secundario de regreso.
- **HomeScreen**: encabezado "Mis quejas" + contador; `FlatList` con `React.memo` en la tarjeta, `useCallback` estable, `initialNumToRender/windowSize`, pull-to-refresh de marca; tarjeta con jerarquía: tipo (18/700) + píldora de estado, descripción 16/24, metadatos con iconos (calendario, ubicación), fila "Ver detalle" con chevron y `accessibilityState.expanded`; zona expandida: bloque neutro de anulación (motivo + nota), calificación con estrellas, acciones secundarias con icono, burbujas de comentarios, feedback en línea. `LayoutAnimation` al expandir (omitido con movimiento reducido). FAB maravilla 60×60 con icono `add`, sombra y escala al pulsar; padding inferior para que el último ítem no quede bajo el FAB.
- **ResponsesScreen**: tarjeta con respuesta destacada en bloque `primarySoft`, descripción de la queja, agente y fecha con iconos; estados vacío/carga/error con icono propio.
- **NotificationsScreen**: fila con píldora maravilla "Sin leer" (punto + texto, no solo color), borde petróleo y texto en negrita para no leídas; fecha siempre alineada a la derecha; "Marcar todas como leídas" con icono; subtítulo "N sin leer" / "Estás al día".
- **ProfileScreen**: tarjeta de identidad con avatar de iniciales, nombre y correo; secciones "Datos personales" y "Cambiar contraseña" en tarjetas; `InlineMessage` de éxito/error; "Cerrar sesión" con variante danger e icono.
- **HomeTabs**: barra temada (superficie, borde, sombra), iconos rellenos cuando activo / contorno cuando inactivo, badge de no leídas maravilla con texto oscuro, etiquetas en español.
- **App.js**: `ThemeProvider`, `StatusBar` según esquema, tema de navegación (fondo, tarjeta, texto, borde), cabeceras de stack sin sombra con botón atrás etiquetado "Volver" (en español), y `WebBrowserStyles` (solo web) que tiñe foco visible (`:focus-visible` 3 px petróleo), selección de texto, cursor de escritura y scrollbar con la paleta activa.

## Movimiento, accesibilidad y rendimiento

- Movimiento: una sola entrada orquestada (Main), feedback táctil en botones/FAB/estrellas y `LayoutAnimation` al expandir tarjetas. `useReducedMotion` lee `prefers-reduced-motion` (web, síncrono) y `AccessibilityInfo` (nativo); con movimiento reducido no se anima nada.
- A11y: 82 pares de contraste verificados (claro + oscuro) con script sobre las paletas reales, todos ≥4.5:1 texto / ≥3:1 no textual. Foco visible propio en web (3 px petróleo, verificado en Playwright: `outline: solid 3px rgb(14,79,82)`). Navegación con Tab + Enter verificada (activa el primer botón y navega). Targets medidos en Perfil: 0 controles menores a 44×44. Etiquetas en español en botones de icono (ojo, cerrar, FAB, tabs, atrás "Volver"). Roles: `header`, `alert`, `progressbar`, `button`, `link`; estado expandido y seleccionado expuestos.
- Perf: `React.memo` en `ComplaintCard`, `ResponseCard` y `NotificationRow`; callbacks estables en los efectos de las listas; sin hex fuera de `theme.js`.

## Verificación

- `npm test`: **56 tests, 56 pass, 0 fail** (no se tocó ningún test).
- Export web: `EXPO_NO_DOTENV=1 EXPO_PUBLIC_API_URL=http://localhost:4010/api/v1 npx expo export --platform web --clear` → OK (bundle 1.11 MB) tras la limpieza final.
- Playwright (Chromium headless) contra el build servido en `http://localhost:8090`, API local en 4010. Login ciudadano `ciudadano@quejas.local / Ciudadano12345!`.
- Sin desbordamiento horizontal a 360 px en Main, Login, Home, hoja "Nueva queja", Respuestas, Avisos y Perfil (`scrollWidth === clientWidth === 360`).
- Consola: solo 1 warning único de librería (`Animated: useNativeDriver is not supported...` en web, de React Navigation); 0 errores de página.
- `impeccable detect --viewport 390x844 http://localhost:8090` y `impeccable detect src App.js` → exit 0, **0 hallazgos** (el detector web no modela props de estilo de React Native; por eso la verificación de contraste, foco, overflow y reduced motion se hizo con los scripts descritos).
- Capturas en `docs/superpowers/sdd/screenshots/design-app/` (29 archivos):
  - Claro 390×844: `01-main-390`, `02-login-390`, `03-registro-390`, `04-home-390`, `05-home-detalle-390`, `06-comentar-390`, `07-nueva-queja-390`, `08-respuestas-390`, `09-avisos-390`, `10-perfil-390`, `11-perfil-abajo-390`, `25-home-vacia-390`, `26-respuestas-vacia-390`, `27-avisos-vacia-390`, `28-login-errores-390`, `29-registro-enviado-390`.
  - Oscuro 390×844: `12-main-dark-390`, `13-login-dark-390`, `14-home-dark-390`, `15-home-detalle-dark-390`, `16-nueva-queja-dark-390`, `17-avisos-dark-390`, `18-perfil-dark-390`, `19-respuestas-dark-390`.
  - Claro 360×800: `20-main-360`, `21-registro-360`, `22-home-360`, `23-nueva-queja-360`, `24-perfil-360`.

## Límites y notas

- **Datos de prueba:** para capturar los estados vacíos se registraron dos ciudadanos de prueba desde la UI (`vecina.6217698@quejas.local` y `vecina.6381485@quejas.local`); no se modificaron las quejas ni notificaciones del ciudadano demo. El ciudadano demo no tiene quejas `REALIZADO` ni `ANULADA` en el seed actual, así que **RatingModal y el bloque de queja anulada** no aparecen en las capturas (código migrado a `BottomSheet` y compilado, sin captura visual). Tampoco se capturó el modal de calificación.
- El tema oscuro se implementó completo con `useColorScheme`; las capturas oscuras usan `colorScheme: 'dark'` de Playwright.
- No se ejecutó build/emulador nativo iOS/Android; la verificación visual fue sobre export web con viewport móvil. Las sombras usan props `shadow*`/`elevation` nativas y se ven como sombra teñida en web.
- No se añadieron dependencias: sin `expo-haptics` (no hay vibración táctil), sin `expo-blur` (la barra de pestañas y cabeceras son sólidas, no translúcidas).
- Recursos de app (`assets/icon.png`, `alarma.png`, `splash.png`, `app.json` con splash `#ffffff`) no se cambiaron para respetar "sin hex fuera de `src/theme.js`" y el alcance; el icono/splash antiguos siguen siendo el único resto de la identidad anterior.
- `impeccable detect` no encontró hallazgos, pero su cobertura sobre React Native/JSX es limitada (ver arriba).
