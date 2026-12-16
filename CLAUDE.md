# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**RouteIQ's Mensajería** is the smart-dispatch messaging platform used internally by **Hospital Santander** to coordinate hospital messengers ("mensajeros") who run errands/deliveries between hospital areas. It is built and operated by a small non-technical/semi-technical team — there is no CI, no package manager, no build step, and no automated tests. Treat every change as something that must work by simply opening `index.html` in a browser.

- **Repo**: `vehiculossant-lang/-routeiq` on GitHub (**public** — do not add secrets, real PINs, or personal data to committed code or docs; see Security notes below).
- **Deploy**: Vercel (static hosting + one serverless function in `api/`) behind Cloudflare, custom domain `routeiqs.com`. There is no `vercel.json`. **A push to `main` is a production deploy**; any other pushed branch gets a Vercel preview URL.
- **Database**: Firebase Firestore (real-time, via `onSnapshot`), project `link-mensajeria-santander`.

### Branches
- `main` — production (v1 look: dark theme, includes the old fleet module).
- `v2-mensajeria` — full redesign ("RouteIQ's Mensajería"): clinical light theme, no emojis in the UI, fleet management removed, business units, no WhatsApp dependency. **Phases 2A, 2B and 2C are implemented here** (2A: 5 units, `mensajeros` collection, Bolsa de Vueltas without blocking, shift cascade, per-request chat, Apoyo Operativo; 2B: requester circuit tracker, Coordinación-only live GPS map, mandatory logistics notices; 2C: executive indicators + CSV export, Google Sheets / Muse IA connector, feedback inbox, saturation protocol with area self-service; **Phase 3**: PINs removed, Firebase Auth accounts with roles in `usuarios/{uid}`, role-based `firestore.rules`). Merge to `main` only through a reviewed PR.

## Repo inventory

| File | Purpose |
|---|---|
| `index.html` | The whole app (~7,500 lines): markup, CSS and JS in one file. |
| `api/webhook.js` | Vercel serverless proxy that forwards events to Power Automate. The real webhook URL lives only in the Vercel env var `POWER_AUTOMATE_WEBHOOK_URL`. The app calls it via `enviarWebhookRouteIQ()` → `POST /api/webhook`. |
| `sw.js` | Service worker whose only job is forcing phones onto the latest `index.html` (network-first for navigation, clears old caches). Bump `window.APP_VERSION` at the top of `index.html` on every published change. |
| `firestore.rules` + `firebase.json` | **Phase 3** role-based, deny-by-default rules (roles read from `usuarios/{uid}` with `get()`; no Cloud Functions or custom claims). See Accounts and roles and Security notes. Written and tested in the local emulator, **not deployed yet**: deploying them before Phase 3 reaches `main` breaks production (same Firebase project). |
| `auth-snippet.js`, `verify-pin-calls.js` | **Obsolete** reference snippets from the old plan to verify PINs in Cloud Functions. Phase 3 replaced PINs with Firebase Auth accounts; not loaded by the app. |
| `landing.html` | Standalone marketing page, unrelated to the app runtime. |
| `scripts/sync-muse-ia.gs` + `scripts/appsscript.json` | Google Apps Script (pasted into a Google Sheet, not loaded by the app) that reads Firestore over REST with the runner's OAuth/IAM token and rebuilds 4 tabs for Muse IA: `Vueltas_Operacion`, `Productividad_Mensajeros`, `Incidencias_y_Quejas`, `Auditoria_Uso_Areas`. Hourly trigger via `instalarDisparador()`. Never reads `config/pins`/`config/areaPins`; confidential feedback is exported without author or text. Its classification rules must stay in sync with the app's Indicadores (see Phase 2C). |

## `index.html` layout

- **Top `<script>`**: `APP_VERSION` + service-worker registration.
- **`<script type="module">`**: Firebase init. Imports `firebase-app`, `firebase-firestore` and `firebase-auth` (email/password; **no anonymous sign-in**). Exposes `window.db`, `window.auth`, `window.fbFns` (incl. `writeBatch`) and `window.authFns` (`signInWithEmailAndPassword`, `createUserWithEmailAndPassword`, `signOut`, `sendPasswordResetEmail`). `onAuthStateChanged` dispatches `firebaseReady` once and `authChanged` (`detail` = user or null) on every change.
- **`<style>`**: all CSS. Design tokens live in `:root`; the "v2 — tema clínico" block at the end holds icon, surface, toast and vehicle-picker styles.
- **`<body>`**: starts with the hidden **SVG icon sprite** (`<symbol id="i-…">`), then the loading screen, header, all `screen-*` blocks, the bottom nav and the modals.
- **Main classic `<script>`** (to EOF): 100% of the app logic, in global scope because HTML calls it through inline `onclick="..."` handlers.

To test, open `index.html` directly or serve the folder with any static server. **There are no build, lint, or test commands.** Note that a local/`file://` load talks to the **production** Firestore project; Auth calls fail from `file://` because the API key is referrer-restricted; serve the folder over http(s) from an authorized domain.

## UI conventions (v2)

- **No emojis in the UI.** Use the line-icon sprite. In JS templates call `ic('name')` (returns `<svg class="ic"><use href="#i-name"></use></svg>`); in static HTML write the same markup. To add an icon, add a `<symbol id="i-name" viewBox="0 0 24 24">` (24×24, stroke-based, Lucide style) to the sprite. Color indicators use `<i class="dot-g|dot-r|dot-a|dot-b|dot-k"></i>`.
- **Toasts**: `showToast(text, tone)` with tone `'ok' | 'warn' | 'info'`; the text is always set as plain text (never HTML).
- **No WhatsApp.** v2 never builds WhatsApp messages or opens `wa.me` / `chat.whatsapp.com` links. Everything happens inside the platform (see Roadmap).
- **Theme tokens** (`:root`): background `--bg` `#F8FAFC`, cards `--iq-surface2` `#FFFFFF`, inner wells/inputs `--iq-surface` `#F8FAFC`, borders `--iq-border` `#E2E8F0`, text `--text-primary` `#0F172A`, brand `--iq-green` `#059669` (text on brand: `--on-primary`). Status: `--red`, `--amber`, `--blue` (+ `-pale`). Business-unit accents (see below): `--bu-hes`, `--bu-hlf` + `--bu-hlf-alt`, `--bu-cyma`, `--bu-mms` + `--bu-mms-alt`, `--bu-otros`, applied with `.bu-hes|.bu-hlf|.bu-cyma|.bu-mms|.bu-otros` (sets `--bu`/`--bu-alt`), then `.bu-tag` (pill), `.bu-chip` (picker button) or `.bu-bar` (left border). Legacy token names (`--iq-navy`, `--white`) still exist; prefer the semantic ones above in new code.

## Architecture

### Business units (`UNIDADES_NEGOCIO`)
**Agreed rule (2026-12-16): exactly five units.** Every new request must carry one (`solicitudes.unidadNegocio`):

| id | Label | Meaning | Accent |
|---|---|---|---|
| `HES` | HES | Hospital de Especialidades Santander | Guinda `#7C1D36` |
| `HLF` | HLF | Hospital 24/7 Las Fuentes | Azul clínico `#0284C7` + Rojo urgencia `#E11D48` |
| `CYMA` | CYMA / UNIMED | CYMA / UNIMED (independent unit, no longer grouped with HLF) | Azul cian institucional `#0369A1` |
| `MMS` | MMS | Multiservicios Médicos Santander | Verde olivo `#65A30D` + Azul institucional `#0077B6` |
| `OTROS` | Otros | Any other unit or allied company | Gris pizarra `#475569` |

- **Implemented (Phase 2A).** Backward compatibility goes through `normUnidadId()`: requests saved with `unidadNegocio:'MSS'` display and filter as `MMS`; requests saved as `HLF` before the CYMA split stay `HLF`. `unidadNombre(id)` gives the label.
- `OTROS` requires a free-text name in `unidadNegocioOtro` (input `#fUnidadOtro`). **There is no "Oncológicos" category** — it goes under `OTROS` with its name.
- The area id stays `mms` (because `config/areaPins` is keyed by area id); its display name is now `MMS`. Pre-v2 requests have no `unidadNegocio`, only `areaGroup` (`HES` | `MMS`); the history filter must keep treating `MSS` and `MMS` as the same unit.
- Form: `renderUnidadPicker()` / `selUnidadNegocio()` on `screen-area-form`; only the MMS area is preselected, every other area must choose (Laboratorio, for example, exists in both HES and HLF). `unidadFaltante()` returns the specific validation message. Cards show `unidadTagHTML(s)`.
- **Destination is free text.** The request form's destination is an open text field ("Destino exacto", placeholder "Escribe el lugar, banco, paquetería o dirección...") with optional quick-fill chips (`HES`, `HLF`, `CYMA / UNIMED`, `MMS`, `Bancos`; `DESTINO_RAPIDO` → `renderDestinoChips()` / `llenarDestino()`, which only prefix the text). Never turn it into a closed catalog/dropdown that blocks a destination the list doesn't contain.

### Messenger coverage matrix
| Messenger | Units covered | Shift |
|---|---|---|
| Humberto | `HLF`, `CYMA / UNIMED` | 08:00–17:00 (`gps:true` flag from Phase 2A; since Phase 2B every active messenger shares GPS while on shift) |
| Pedro | `HES`, `MMS` | 08:00–18:00 |
| Iván | `HES` | 09:00–19:00 |
| Ebert, Víctor | `HES`, `HLF`, `CYMA / UNIMED` (shared) | Night shift 19:00–07:00, rotating 3x3 (3 nights on, 3 off) |

This matrix lives in code as `MENSAJEROS_BASE` (`unidades`, `inicio`, `fin`, `turno`, `tipo`, `rotacion`, `gps`; **no PINs**). Moisés was removed from the team: he only stays in `MENSAJEROS_HISTORICOS` (`activo:false`, `historico:true`) so past requests still show his name. **Never hardcode new people** (e.g. a relief messenger): they are added at runtime from Coordinación → Configuración → "Equipo y Perfiles" into the Firestore `mensajeros` collection.

- `MENSAJEROS_DATA` is the runtime map (≈40 call sites read it). `rebuildMensajeros()` rebuilds it from base + `APP.mensajerosDyn` (live `onSnapshot` on `mensajeros` via `listenMensajeros()`) + historical last, then refreshes `CRON_MENSAJEROS` (`rebuildCronMensajeros()`) and the selects (`renderSelectsMensajeros()`).
- **3x3 rotation**: `config/empresa.rotacionNocturna = {ancla:'YYYY-MM-DD', inicia:'ebert'|'victor'}` (set in Configuración, loaded into `APP.cfgRotacion`). `nocturnoEnRotacion()` alternates 3-night blocks from the anchor; before noon it counts the previous night. With no anchor, both night messengers count as on shift. `enTurno(id, date, margin)` is the single shift check.
- **`mensajeros` docs**: id `m_<normalized name>`; `{nombre, nombreNorm, contacto, contactoNorm, tipo:'fijo'|'temporal', unidades[], inicio:'HH:MM', fin:'HH:MM', estado:'activo'|'pendiente'|'baja', origen, creadoEn, creadoPor}`. **Anti-duplicate lock** (`buscarDuplicadoMensajero()`): rejects a normalized name already active (base or dynamic) and a contact (`contactoNorm`, email or last 10 phone digits) already used, via a single `where('contactoNorm','==',x)`. A profile in `baja` is reactivated on the same id instead of duplicated. Coordinación creates `activo` profiles ("Añadir Mensajero", id `m_<slug>`); a new messenger's "Registro por primera vez" creates a `pendiente` ficha with **id = their Auth uid**, activated when Coordinación approves the account. Both write, in the same batch, unique index docs `indices_mensajeros/n_<name>` and `c_<contact>` (rules allow create-only, so a duplicate makes the whole batch fail). No PINs anywhere.

### Global state: the `APP` object
A single global `APP` object holds all client-side state: current `role`, `user`, `area`, `mensajero`, in-memory copies of Firestore data (`APP.solicitudes`, `APP.eventos`, `APP.mensajeroEstatus`, `APP.mensajeroVehiculo`, `APP.cfgPins`, `APP.cfgAreaPins`, ...), active timers, and `onSnapshot` unsubscribe handles (`APP.unsubEstatus`, `APP.unsubSolicitudes`). There is no framework/reactivity layer — state changes are followed by explicit `render*()` calls that regenerate DOM via template strings (`innerHTML =`).

### Screens, not routes
The UI is a single page with `<div class="screen" id="screen-...">` blocks: `home` (login), `registro`, `pendiente`, `area-form`, `cronograma-info`, `mensajero-select`, `preview`, `success`, `rating`, `consulta`, `area-activas`, `area-buzon`, `mensajero-checkin`, `mensajero-home`, `mensajero-bitacora`, `admin-dash`, `admin-sols`, `admin-cal`, `admin-indicadores`, `admin-cfg`. Navigation: `goScreen(id)` / `goRole(role)` / `goTab(tab)` toggle `.active` — no router/URL state. Modals: `openModal(id)` / `closeModal(id)`.

### Accounts and roles (Phase 3) — no PINs
Every person signs in with **Firebase Auth email + password**; a phone number is accepted as the username and mapped to the synthetic email `<10 digits>@tel.routeiqs.com` (`identificadorAEmail()`). The account belongs to the person, not the device, so rotating company phones does not need a new account. All PIN screens, PIN code and the global access PIN are gone.

- **Profile** `usuarios/{uid}`: `{nombre, nombreNorm, contacto, contactoNorm, rol:'solicitante'|'mensajero'|'coordinacion', estado:'pendiente'|'activo'|'baja', creadoEn}` + for requesters `areaId`, `area`, `unidadNegocio` (one of the 5) and `unidadNegocioOtro`; for messengers `mensajeroId` (linked ficha) and optionally `mensajeroSolicitado` (the ficha they asked to be linked to).
- **"Registro por primera vez"** (`screen-registro`, `registrarCuenta()`): requesters give name, department/area and a mandatory business unit (Otros + name); messengers either ask to link to an existing ficha (Coordinación confirms on approval) or create a new `pendiente` ficha `mensajeros/{uid}` (fijo or apoyo temporal) under the anti-duplicate lock. Every self-registration is `pendiente`; if the profile batch fails the half-created Auth account is deleted.
- **Session routing** (`onAuthCambio()` → live `onSnapshot` on `usuarios/{uid}` → `entrarSegunRol()`): `pendiente`/`baja`/no profile → `screen-pendiente`; `coordinacion` → `APP.role='admin'` + `aLoginOk()`; `mensajero` → `APP.user = {id: mensajeroId, uid, ...MENSAJEROS_DATA[mensajeroId]}` + `mLoginOk()`; `solicitante` → `APP.areaSesion`/`APP.area` from the profile, unit preselected, straight to `cronograma-info`. Firestore listeners start only after sign-in. Sign-out, or a role/ficha/estado change while signed in, reloads the page so no listener or state survives.
- **Coordinación manages accounts** in Config → "Usuarios y roles" (`listenUsuariosAdmin()`, `renderUsuarios()`, `guardarUsuario()`): approve, change role, link a messenger account to a ficha (if the ficha was linked to another account — e.g. a new phone or email — that account is set to `baja`), deactivate/reactivate. Nobody can change their own role or status. Bootstrap: the first coordinators (Diana, Rubén) register and their `usuarios` docs are set to `rol:'coordinacion'`, `estado:'activo'` from the Firebase Console.

### Requester flow (v2)
Sign-in as `solicitante` (sets `APP.areaSesion` from the profile, shows the requester bottom nav "Nueva solicitud" / "Activas hoy" / "Buzón" via `renderAreaNav()`, and checks logistics notices) → `cronograma-info` → `area-form` (name, **business unit**, priority, need, date/time, destination; Transporte de Personal swaps in its itinerary form) → `mensajero-select` (or the Bolsa de Vueltas) → `preview` shows an **in-app summary** (`resumenSolicitudHTML()`) → "Enviar solicitud" (`sendSolicitud()`) saves to `solicitudes` and shows the folio.

- **Coverage and anti-block**: `coberturaUnidad(unidad, fechaHora)` returns `{modo:'propia'|'cascada'|'bolsa'|'pendiente', ids, nota}` (excludes absences and, for today, `fuera_turno`). `renderCoberturaForm()` shows it in `#coberturaBox` with each messenger's "Libre/Ocupado a las HH:MM". When the mode is `bolsa` (e.g. OTROS, CYMA without coverage, MMS with Pedro absent) or everyone is busy, the form **never blocks**: it shows the emerald `#btnFormBolsa` "Enviar a Bolsa de Vueltas (Coordinación asignará)" → `navegarAMensajeros(true)` sets `APP.enviarABolsa` and jumps to the preview.
- **Cascade** (`CASCADA_UNIDADES = ['HLF','CYMA']`): if no own messenger is on shift but others are, the pool is everyone on shift; `renderMensajeroListAreaConAusencias()` shows `#cascadaNotice` and preselects `getMensajeroRecomendado()`.
- `esPendienteAsignar()` decides Bolsa: `APP.enviarABolsa`, future without messenger, or no messenger. Bolsa requests are saved with `pendienteAsignar:true`, `enviadaABolsa:true`, `mensajeroId:null`, `mensajeroNombre:'PENDIENTE DE ASIGNAR'`.
- **Follow-up** (`screen-consulta`) is real time: `consultarEstatus()` keeps an `onSnapshot` on the folio doc (`APP.unsubConsulta`, `APP.consultaSol`) and `renderConsulta()` shows who took it, their vehicle (`getVehiculoHoy()` or the `vehiculoAsignado` snapshot), the "Asignada por Coordinación" badge and the chat button. `consultaAsignado()` hides name/vehicle for Apoyo Operativo.
- Coordinación assigns from `admin-sols`; messengers take Bolsa requests with `tomarSolicitud()` and ask for help with `pedirApoyo()` (shown to peers by `renderApoyoAlerts()`).

### Requester circuit tracker (Phase 2B) — no per-request map
- `screen-area-activas` ("Activas hoy", `renderAreaActivas()`): today's requests of `APP.areaSesion` with unit tag, assigned messenger + vehicle, "Asignada por Coordinación" badge, **milestone timeline** (`hitosSolicitud()` / `hitosHTML()`: Solicitada → Enterado 52 → En circuito / En ruta 58 → *Paquete recolectado — En regreso a sede* (only when `recoleccion:true`) → Entregada 59) and a "Chat directo" button. Re-rendered from the `solicitudes` and `estatus` listeners.
- Milestone times live in `solicitudes.hitos` (`solicitada`, `c52`, `c58`, `recolectado`, `c59`), written by `sendSolicitud()`, `markCode()` (dotted `hitos.cNN`), the 59 result modal and `marcarRecolectado()` (messenger button "Paquete recolectado" on pickup-and-return runs). The form checkbox `#fRecoleccion` sets `recoleccion`.
- **Circuit position** (`circuitoDeSolicitud()` / `circuitoTexto()`): the messenger's open runs of today, ordered by already-58 first, then `hora`, then creation → "En circuito activo — Tu solicitud es la parada N de M".

### Live GPS (Phase 2B) — Coordinación only
- Messengers write `ubicaciones_mensajeros/{mensajeroId}` = `{lat, lng, timestamp ISO, precision, activo, nombre}` via `navigator.geolocation.watchPosition` (`gpsIniciar()`), throttled to 30 s / 25 m. `gpsDebeEstarActivo()` = messenger logged in, status not `fuera_turno`, and on shift (`enTurno`) or with an `en_proceso` run today. `gpsEvaluar()` runs on status changes, listener updates and every 60 s; `gpsDetener()` writes `activo:false` (also on logout). `#mGpsEstado` tells the messenger whether location is shared.
- The live map (Leaflet 1.9.4 from unpkg with SRI, OpenStreetMap tiles, lazy-loaded by `cargarLeaflet()`) is only on `admin-dash` (`#mapaEquipo`, `initMapaEquipo()`, `listenUbicacionesAdmin()`); positions older than 20 min or `activo:false` are hidden.
- Exception switch: each assigned admin card has "Compartir mapa con solicitante" (`toggleCompartirMapa()` → `solicitudes.compartirMapa`, **off by default**, for long out-of-town trips / special cases). Only then does the requester get "Ver ubicación" (`verMapaSolicitante()`, modal `#mapaSolModal`). The requester never reads `ubicaciones_mensajeros`: the messenger's GPS writer also copies its position to `solicitudes/{id}/ubicacion_compartida/actual` for its open runs of today with `compartirMapa:true` (`gpsCompartirConSolicitantes()`), and rules let only Coordinación and the request's creator (`creadorUid`) read it while the switch is on. Never for Apoyo Operativo.

### Logistics notices (Phase 2B)
- Collection `avisos_logisticos`: `{unidad:'TODAS'|HES|HLF|CYMA|MMS|OTROS, fecha, horaInicio, horaFin, mensaje (≤600), activo, creadoEn, creadoPor}`; retired with `activo:false` (never deleted). Coordinación publishes from `admin-dash` (`publicarAviso()`), sees today's and future ones (`listenAvisosAdmin()`, single `where('fecha','>=',hoy)`) and retires them (`retirarAviso()`).
- Requesters: `revisarAvisosLogisticos(unidad)` (single `where('fecha','==',hoy)`, rest filtered in memory by `avisoVigenteAhora()`) runs on entering the area (unit = area group) and on picking a business unit. Unconfirmed notices open the mandatory `#avisosModal`; "Continuar" stays disabled until "Leí y entendí las indicaciones de logística" is checked. Confirmed ids are kept per browser session in `sessionStorage['riq_avisos_ok']`.

### Executive indicators, feedback and saturation (Phase 2C)
- **Resolution type** (`solicitudes.resolucion`, set by `sendSolicitud()` and the assignment paths): `mensajero` | `cascada` (sent while `APP.cobertura.modo==='cascada'`) | `pendiente` (Bolsa) | `apoyo_paramedicos` | `autoservicio_area`. `tipoResolucion()` maps it to Mensajero / Cascada / Apoyo Paramédicos / Autoservicio Área / Pendiente (same mapping in the Apps Script).
- **Incident attribution** (`IMPUTABLE_RESULTADO`): área = `sin_paquete` (Paquete no listo); **ruta / externo** = `cerrado` (Lugar cerrado: bank, supplier or courier closed does not depend on the area), `reprogramada`, `otro`. **Circuit grouping** (`idsEnCircuito()`): a run was en route (58→59) at the same time as another run of the same messenger. Attention time = creation→52 (or 58); delivery time = 58→59.
- **Indicadores tab** (`renderIndicadoresDirectivos()`): date range + unit chips (Todas + 5 units); KPIs, per-messenger load/productivity table (incl. temporary support, overtime from `tiempoExtra`), area ranking, **"Áreas sin actividad reciente"** (areas with an active requester account or history and > 5 business days without runs, `areasSinActividad()`), bidirectional incidents (área vs ruta vs area complaints) and `exportarReporteCSV()` (UTF-8 BOM CSV, Excel-ready). Data = live `solicitudes` + `solicitudes_archivo` + `tiempoExtra`, loaded by `cargarDatosIndicadores()` for the **current month only** by default (single `where('tiempoCreado','>=',…)` / `where('fecha','>=',…)`); picking an earlier "Desde" reloads from that date (`cambioRangoIndicadores()`) and "Ampliar a todo el histórico archivado" loads everything (`ampliarHistoricoIndicadores()`). Self-service and Apoyo Operativo never count toward messengers.
- **Feedback inbox** (`retroalimentacion`): requester tab "Buzón" (`screen-area-buzon`, `enviarRetroalimentacion()`: tipo sugerencia/queja/reconocimiento/falla, optional folio `MSJ-DDMMYY-NNN`, message, "Enviar confidencial solo a Coordinación"); each author sees their own entries and replies via a single `where('autorUid','==',uid)`. Coordinación reads it in the highlighted **"Buzón" sub-tab inside Indicadores** (`verSubIndicadores()`, `#indPanel-buzon`, `listenRetroAdmin()`, unread badge `#buzonBadge` + dot on the Indicadores tab via `actualizarBadgeBuzon()`): reply in-app (`respuestas[]`), mark *En revisión* / *Resuelto*.
- **Saturation protocol** (`evaluarSaturacion()` / `renderSaturacion()`): when nobody is on shift at the requested time or everyone on shift is busy then, the form shows `#saturacionBox` with Option A "Enviar a Bolsa de Vueltas" and Option B "Hacer vuelta por cuenta propia (Autoservicio)" (`elegirAutoservicio()` → `APP.autoservicio`). A self-service request is saved closed: `resolucion:'autoservicio_area'`, `resultado:'autoservicio_area'`, `status:'completada'`, no messenger, not in the Bolsa; the success screen links to Control Vehicular (`URL_CONTROL_VEHICULAR` = `https://control-vehicular-routiqs.web.app`) to request a utility vehicle.

### Coordinación assignment (Phase 2A)
- `renderAdminSols()` puts the **Bolsa tray** (`renderBolsaCoordinacion()`, `#bolsaCoordWrap`) on top: unit-colored `.bolsa-card`, quick "Asignar mensajero" select (`opcionesAsignacionHTML()`: on-shift first, fijo/apoyo temporal, status and current load), chat and cancel.
- Every assignment goes through `asignarMensajeroASolicitud(solId, mid)`: `pendienteAsignar:false`, `status:'en_proceso'`, `asignadaPorCoordinacion:true`, `asignadaEn`, `asignadaPor`, `vehiculoAsignado` snapshot. The messenger card shows the "Asignada por Coordinación" badge (`renderMVueltas()`).
- **Apoyo Operativo / Paramédicos** (`asignarApoyoOperativo()`, `.btn-paramedico`, admin only): writes `mensajeroId:'apoyo_operativo'`, `apoyoOperativo:true`, `mensajeroNombre:'Asignada por Coordinación'`. Only admin views (`nombreAsignadoAdmin()`) say "Apoyo Operativo / Paramédicos"; requester screens never do.

### Per-request chat
`#chatModal`; `abrirChat(solId)` subscribes to `solicitudes/{id}/mensajes` with `orderBy('creadoEn')` only; `enviarChat()` adds `{autorRol:'area'|'mensajero'|'coordinacion', autorNombre, texto (≤1000), creadoEn ISO}`; `chatAutor()` derives the author from `APP.role`. Text is escaped; URLs are linkified. Available from the Bolsa tray, the admin list, the messenger cards and the requester follow-up.

### Messenger flow (v2)
1. Sign-in with a `mensajero` account linked to a ficha → `mLoginOk()`. If the shift check-in (`estatus/{id}.turnoCheckinKey == getTurnoKey(id)`) is not done, show `screen-mensajero-checkin`.
2. Check-in step 1: "Sí, estoy en turno" / "Hoy no es mi turno". Step 2 (on duty): **one-tap vehicle picker** (`renderVehiculoPicker()` → `setVehiculoHoy()`), or "Elegir después".
3. The vehicle can be changed any time from the "Vehículo de hoy" card on `mensajero-home`. It is stored as `estatus/{id}.vehiculoHoy = {id, nombre, placas, turnoKey, actualizadoEn}` and is **visibility only**: shown on the messenger cards that areas see (`renderMensajeroListAreaConAusencias`) and in Coordinación's live status (`renderEstadoEnVivo`) via `vehiculoChipHTML()`. It expires automatically when the shift key changes (`getVehiculoHoy()`).
4. `mensajero-bitacora` is a simple day log (entry/exit time, incidents, summary + overtime calculator) saved to `bitacoras`. No odometer, fuel or checklist.
5. Overtime requests ("Solicitar tiempo extra") stay on `mensajero-home` → `tiempoExtra`.

### Firestore collections (source of truth is the app, not a schema file)
**Used by v2:**
- `solicitudes` — courier requests. Folio `MSJ-DDMMYY-NNN`. Key fields: `areaId`, `area`, `areaGroup` (legacy), `unidadNegocio` (HES/HLF/CYMA/MMS/OTROS; legacy `MSS` = MMS) + `unidadNegocioOtro`, `solicitante`, `necesidad`, `destino`, `hora`, `fechaProgramada`, `prioridad` (alta/media/baja), `mensajeroId`/`mensajeroNombre`, `codigo` (52/58/59), `status` (pendiente/en_proceso/completada), `resultado` (completada/sin_paquete/cerrado/reprogramada/otro) + `resultadoNota`, `pendienteAsignar` / `enviadaABolsa` (Bolsa de Vueltas), `asignadaPorCoordinacion` + `asignadaEn`/`asignadaPor`/`vehiculoAsignado`, `apoyoOperativo` (private, admin only), `recoleccion` / `recolectado`, `hitos`, `compartirMapa`, `resolucion` (audit, Phase 2C), `creadorUid` (Phase 3, Auth uid of the requester), subcollections `mensajes` (chat) and `ubicacion_compartida` (shared map copy), `transporte` (map with `tipo`, `empresa`, `direccion`, `contacto`, `traslados[{personas,status,puntos[{lugar,hora}]}]`; only for `areaId:'transporte'`, otherwise `null`).
- `solicitudes_archivo` — requests moved out by the 15-day auto-archive.
- `ubicaciones_mensajeros/{mensajeroId}` — live GPS (Phase 2B). `avisos_logisticos` — logistics notices (Phase 2B). `retroalimentacion` — feedback inbox `{tipo, folio, mensaje, confidencial, areaId, area, autorNombre, autorUid, estado:'nuevo'|'en_revision'|'resuelto', respuestas[{texto,autor,creadoEn}], creadoEn}` (Phase 2C).
- `usuarios/{uid}` — accounts, roles and status (Phase 3, see Accounts and roles).
- `mensajeros` — dynamic team profiles (see Messenger coverage matrix). Never deleted; `estado:'baja'` retires a profile. `indices_mensajeros` — create-only uniqueness index (`n_<name>`, `c_<contact>`).
- `estatus/{mensajeroId}` — live status (disponible/ruta/alimentos/fuera_turno/libre), `turnoCheckinKey`, timer end timestamps, `vehiculoHoy`.
- `agendas/{mensajeroId}`, `timers/{mensajeroId}`, `eventos` (absences/events), `bloqueos_agenda` (messenger self-blocked time), `cronogramaVueltas`, `calificaciones` (rating per folio), `tiempoExtra`, `bitacoras`.
- `config/empresa` (incl. `rotacionNocturna`) — runtime settings, read in `loadConfig()` and written in `saveCfg()` (Coordinación only). `config/pins` and `config/areaPins` are **obsolete** (no longer read or written; closed by the rules; delete them from the Console once Phase 3 is in production).

**Historical only — disconnected from the v2 UI, never delete:** `flotaMovimientos`, `flotaDocs`, `flotaConfig`, `flotaSolicitudes`, `checklists_vehiculos`, `config/whatsapp` (old WhatsApp group links). Fleet management (odometer, fuel, 40-point checklist, reservations, maintenance, documents) moved to another platform; the data stays in Firestore for audit.

### The one non-negotiable Firestore query pattern
**Never chain two `where()` clauses in the same Firestore query.** The codebase deliberately avoids composite indexes: fetch with at most one `where` (or none) and filter the rest in memory over already-loaded arrays (`APP.solicitudes`, `APP.mensajeroEstatus`, ...). Violating this produces a Firestore "missing index" runtime error in production.

### Reference data (hardcoded in the script)
- `MENSAJEROS_BASE` (the 5 base messengers, see matrix) and `MENSAJEROS_HISTORICOS` (`moises`); `MENSAJEROS_DATA` is derived at runtime. `activo:false` hides a messenger from assignment.
- `VEHICULOS_MENSAJERIA`: the vehicle-picker catalog (`urban`, `figo`, `np300`, `aveo`, `yaris` — Toyota Yaris 2025, plates `XBE-856-C`) plus the implicit "Sin vehículo" option.
- `AREAS`: requesting areas (`icon` is a sprite icon markup string, `group` HES/MMS — legacy grouping, not the business unit).
- `UNIDADES_NEGOCIO`: see Business units.

## Business rules that must not regress

These behaviors are intentional product decisions, not bugs — do not "fix" or simplify them away without checking with the user first:

- **Past date/time is blocked** when requesting a courier; the error must say specifically whether the date or the time is wrong.
- **Required-field validation is specific**: "Ver mensajeros" names exactly which field is missing (nombre, prioridad, unidad de negocio / its name when Otros, necesidad, hora, destino).
- **Exactly five business units** (HES, HLF, CYMA / UNIMED, MMS, Otros + mandatory name). Never add Oncológicos or any other unit as its own category.
- **Destination is an open text field** with optional quick-fill chips, never a closed catalog.
- **Priority semaphore has fixed criteria**: Red = patient at risk / area can't operate / VIP / direct instruction from management. Amber = needed today and time is closing in. Green = flexible timing.
- **Transporte de Personal is a distinct request type**: one request per day, trip type, company, multi-point/multi-time itinerary, headcount, status, responsible contact. The itinerary is stored in Firestore and must render on the courier's card and in the request summary (`transporteDetalleHTML()`).
- **Future-scheduled requests** (`fechaProgramada` after today) appear on Coordinación's calendar and the courier's upcoming events, and auto-activate on the scheduled day.
- **One active courier minimum**: on-shift couriers can never all go non-disponible at once (`checkUltimoDisponible()`).
- **Meal timer (30/45/60/90 min)** auto-reverts the courier to Disponible with vibration/sound; areas only see "En alimentos", never the countdown.
- **Run progress codes are fixed**: 52 Enterado, 58 En ruta (paints the block proportionally to the estimated duration), 59 Terminada (forces the "resultado real" modal).
- **Non-"completada" results require a note** (sin_paquete/cerrado/reprogramada/otro).
- **Requests older than 15 days are auto-archived** (`checkAutoArchive()` → `archivarVueltas()`, runs on Coordinación login).
- **The request form never blocks for lack of coverage**: if the unit has no own active messenger, the emerald "Enviar a Bolsa de Vueltas (Coordinación asignará)" button replaces the dead end.
- **The live map is Coordinación-only**; a requester sees a messenger's location only when Coordinación turns on "Compartir mapa con solicitante" for that request. Messengers share location only while on shift or with an active circuit.
- **Saturation never dead-ends the requester**: Bolsa (A) or Autoservicio (B). Self-service runs are audited per area and excluded from messenger metrics.
- **Confidential feedback is for Coordinación only** (also masked in the Sheets export).
- **Active logistics notices must be acknowledged** (checkbox) before the requester continues.
- **Apoyo Operativo / Paramédicos stays invisible to requesters** (no option, no label, no name in their screens).
- **No duplicate messenger profiles** (same normalized name or contact), and no hardcoded new team members.
- **No PINs and no anonymous sessions** (Phase 3): one Firebase Auth account per person; self-registration is always `pendiente` until Coordinación approves it; only Coordinación assigns or changes roles; requesters must belong to one of the 5 units.
- **Vehicle of the day is visibility only** — it must stay a single tap, with no odometer/fuel/checklist capture (those rules belong to the external fleet platform now).

## Roadmap: native app and in-platform notifications

The project will be packaged as a **native mobile app with Capacitor** (Google Play and App Store), with **real push notifications through Firebase Cloud Messaging (FCM)**. WhatsApp is no longer part of any flow: each area and each user receives replies, assignments and status changes **directly in their own panel**, and as a push notification once FCM is in place. Implications for current work:

- Keep the app a static single page that runs unchanged inside a Capacitor WebView (no server-side rendering, no reliance on `window.open` to external apps for core flows).
- Notification-worthy events (new request, assignment, 52/58/59 changes, help requests, cancellations) must first be persisted in Firestore so the panels update via `onSnapshot`; FCM delivery will be triggered from Cloud Functions off those writes, not from the client.
- Per-user FCM tokens need an identity, which Phase 3 provides (Firebase Auth uid in `usuarios/{uid}`).

## Operational rules (product spec — status noted per rule)

These are agreed product rules for the next screens. Build new features to match them; do not contradict them.

1. **Internal chat per request.** Each run has a live message thread inside its detail, shared by the requester, the assigned messenger and Coordinación, for notes and pickup locations/links, so nobody has to leave to WhatsApp. **Implemented in Phase 2A** (see Per-request chat); rules block active in the `firestore.rules` draft.
2. **Visible availability and overlap blocking.** The request form itself shows each messenger's busy agenda (area, destination and estimated return time) and blocks overlapping times, including a travel margin. A request may only be **added to an existing route** when the zone matches and the messenger has not left yet. Today `checkConflictos()`, `renderDisponibilidadInteligente()` (±30 min), the per-messenger "Libre/Ocupado a las HH:MM" in `renderCoberturaForm()` and the hard block in `goToPreview()` (skipped for Bolsa requests) cover part of this; the full agenda detail and the same-zone rule are pending.
3. **Automatic cascade by shift schedule.** The system evaluates active shifts per the Messenger coverage matrix: Humberto (HLF + CYMA / UNIMED) until 17:00 → Pedro (HES + MMS) until 18:00 → Iván (HES) until 19:00 → Ebert and Víctor on the rotating 3x3 night shift. When a shift ends (Humberto at 17:00) or Coordinación activates a relief for an absence/trip ("Cobertura / Relevo HLF–HES"), new runs for that unit (e.g. HLF Laboratorio or CYMA / UNIMED) go automatically to the active pool of the messengers still on shift, without blocking the requester. **Implemented in Phase 2A** via `coberturaUnidad()` (17:00–18:00 → Pedro and Iván, 18:00–19:00 → Iván, from 19:00 → the active night messenger). The manual "Cobertura / Relevo" switch is pending; absences registered in `eventos` already remove a messenger from the pool.
4. **Private paramedic / ambulance support protocol.** Completely hidden from the requesters' UI. Only from Coordinación's panel, when no messenger is available and the case is critical (e.g. HLF/HES Laboratorio, or others Coordinación authorizes), the admin can assign the run to "Apoyo Operativo / Paramédicos" and the area is notified inside the app. Requesters only see that the run was assigned; nothing in their screens may reveal the option exists. **Implemented in Phase 2A** (`asignarApoyoOperativo()`). Note the `apoyoOperativo` flag is a field of `solicitudes`, which every active account can read (requesters need the requests list); the UI never shows it to requesters.

## Security notes

- **Phase 3 rules** (`firestore.rules`): every rule requires a signed-in account whose `usuarios/{uid}` is `activo`; the role is read with `get()`. Highlights: only `coordinacion` reads `ubicaciones_mensajeros` and confidential `retroalimentacion` (authors read only their own via `autorUid`); each messenger writes only its own location/`estatus`/`agendas`/`timers`; requesters create requests only for their own area with `creadorUid == uid` and cannot touch assignment, `compartirMapa` or `apoyoOperativo`; `usuarios` self-create is `pendiente` only and only Coordinación updates roles; 5-unit validation on requests, registrations and notices; `solicitudes_archivo` and fleet history are Coordinación-only; `config/pins`/`config/areaPins` closed. Tested in the local emulator.
- **Deploy order** (rules are shared by every branch, because `main` and `v2-mensajeria` use the same Firebase project): 1) enable Email/Password in Authentication; 2) coordinators register and get `rol:'coordinacion'`, `estado:'activo'` in the Console; 3) merge Phase 3 to `main` (production stops using anonymous sessions and PINs); 4) only then `firebase deploy --only firestore:rules`. Deploying earlier locks production out.
- Rules cannot enforce the "never two `where()`" rule; Firestore already rejects such queries without a composite index.
- The old access PIN and demo PINs remain in this public repo's git history: treat them as burned and never reuse them.
- Never commit secrets to this public repo. Any change touching auth, roles or Firestore access is security-sensitive: keep authorization in the rules, never in client-only checks.
