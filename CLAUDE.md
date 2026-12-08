# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**RouteIQ's Mensajería** is the smart-dispatch messaging platform used internally by **Hospital Santander** to coordinate hospital messengers ("mensajeros") who run errands/deliveries between hospital areas. It is built and operated by a small non-technical/semi-technical team — there is no CI, no package manager, no build step, and no automated tests. Treat every change as something that must work by simply opening `index.html` in a browser.

- **Repo**: `vehiculossant-lang/-routeiq` on GitHub (**public** — do not add secrets, real PINs, or personal data to committed code or docs; see Security notes below).
- **Deploy**: Vercel (static hosting + one serverless function in `api/`) behind Cloudflare, custom domain `routeiqs.com`. There is no `vercel.json`. **A push to `main` is a production deploy**; any other pushed branch gets a Vercel preview URL.
- **Database**: Firebase Firestore (real-time, via `onSnapshot`), project `link-mensajeria-santander`.

### Branches
- `main` — production (v1 look: dark theme, includes the old fleet module).
- `v2-mensajeria` — full redesign ("RouteIQ's Mensajería"): clinical light theme, no emojis in the UI, fleet management removed, business units, no WhatsApp dependency. Merge to `main` only through a reviewed PR.

## Repo inventory

| File | Purpose |
|---|---|
| `index.html` | The whole app (~6,800 lines): markup, CSS and JS in one file. |
| `api/webhook.js` | Vercel serverless proxy that forwards events to Power Automate. The real webhook URL lives only in the Vercel env var `POWER_AUTOMATE_WEBHOOK_URL`. The app calls it via `enviarWebhookRouteIQ()` → `POST /api/webhook`. |
| `sw.js` | Service worker whose only job is forcing phones onto the latest `index.html` (network-first for navigation, clears old caches). Bump `window.APP_VERSION` at the top of `index.html` on every published change. |
| `firestore.rules` + `firebase.json` | **Draft** deny-by-default rules (require any signed-in session; validate new `solicitudes` incl. `unidadNegocio`, `fechaProgramada` and Transporte de Personal; `solicitudes_archivo` append-only; fleet collections and `config/whatsapp` read-only; `config/pins`/`config/areaPins` fully closed). **Do not deploy until Phase 2** — see Security notes. |
| `auth-snippet.js`, `verify-pin-calls.js` | Reference snippets (not loaded by the app) for moving PIN checks to Cloud Functions (`verifyPin`, `adminGetPinsConfig`, `adminSetPinsConfig`). |
| `landing.html` | Standalone marketing page, unrelated to the app runtime. |

## `index.html` layout

- **Top `<script>`**: `APP_VERSION` + service-worker registration.
- **`<script type="module">`**: Firebase init. Imports `firebase-app`, `firebase-firestore` and `firebase-auth`; calls `signInAnonymously()` and dispatches the `firebaseReady` event once a session exists (or immediately if anonymous sign-in fails, so the app never hangs). Exposes `window.db`, `window.auth`, `window.fbFns`.
- **`<style>`**: all CSS. Design tokens live in `:root`; the "v2 — tema clínico" block at the end holds icon, surface, toast and vehicle-picker styles.
- **`<body>`**: starts with the hidden **SVG icon sprite** (`<symbol id="i-…">`), then the loading screen, global access-PIN screen, header, all `screen-*` blocks, the bottom nav and the modals.
- **Main classic `<script>`** (to EOF): 100% of the app logic, in global scope because HTML calls it through inline `onclick="..."` handlers.

To test, open `index.html` directly or serve the folder with any static server. **There are no build, lint, or test commands.** Note that a local/`file://` load talks to the **production** Firestore project; anonymous sign-in fails from `file://` because the API key is referrer-restricted.

## UI conventions (v2)

- **No emojis in the UI.** Use the line-icon sprite. In JS templates call `ic('name')` (returns `<svg class="ic"><use href="#i-name"></use></svg>`); in static HTML write the same markup. To add an icon, add a `<symbol id="i-name" viewBox="0 0 24 24">` (24×24, stroke-based, Lucide style) to the sprite. Color indicators use `<i class="dot-g|dot-r|dot-a|dot-b|dot-k"></i>`.
- **Toasts**: `showToast(text, tone)` with tone `'ok' | 'warn' | 'info'`; the text is always set as plain text (never HTML).
- **No WhatsApp.** v2 never builds WhatsApp messages or opens `wa.me` / `chat.whatsapp.com` links. Everything happens inside the platform (see Roadmap).
- **Theme tokens** (`:root`): background `--bg` `#F8FAFC`, cards `--iq-surface2` `#FFFFFF`, inner wells/inputs `--iq-surface` `#F8FAFC`, borders `--iq-border` `#E2E8F0`, text `--text-primary` `#0F172A`, brand `--iq-green` `#059669` (text on brand: `--on-primary`). Status: `--red`, `--amber`, `--blue` (+ `-pale`). Business-unit accents (see below): `--bu-hes`, `--bu-hlf` + `--bu-hlf-alt`, `--bu-mss` + `--bu-mss-alt`, `--bu-otros`, applied with `.bu-hes|.bu-hlf|.bu-mss|.bu-otros` (sets `--bu`/`--bu-alt`), then `.bu-tag` (pill), `.bu-chip` (picker button) or `.bu-bar` (left border). Legacy token names (`--iq-navy`, `--white`) still exist; prefer the semantic ones above in new code.

## Architecture

### Business units (`UNIDADES_NEGOCIO`)
Exactly four, defined once in the script. Every new request must carry one (`solicitudes.unidadNegocio`):

| id | Label | Meaning | Accent |
|---|---|---|---|
| `HES` | HES | Hospital de Especialidades Santander | Guinda `#7C1D36` |
| `HLF` | HLF / CYMA / UNIMED | Hospital 24/7 Las Fuentes and allies | Azul clínico `#0284C7` + Rojo urgencia `#E11D48` |
| `MSS` | MSS | Multiservicios Médicos Santander | Verde olivo `#65A30D` + Azul institucional `#0077B6` |
| `OTROS` | Otros | Any other unit or allied company | Gris pizarra `#475569` |

- `OTROS` requires a free-text name in `unidadNegocioOtro` (input `#fUnidadOtro`). **There is no "Oncológicos" category** — it goes under `OTROS` with its name.
- The old "MMS" label is now **MSS**. The area keeps the id `mms` (because `config/areaPins` is keyed by area id) but is displayed as "MSS". Pre-v2 requests have no `unidadNegocio`, only `areaGroup` (`HES` | `MMS`); `unidadDeSolicitud(s)` maps `MMS` → `MSS` for display, and the history filter treats `MSS` and `MMS` as the same area.
- Form: `renderUnidadPicker()` / `selUnidadNegocio()` on `screen-area-form`; only the MSS area is preselected, every other area must choose (Laboratorio, for example, exists in both HES and HLF). `unidadFaltante()` returns the specific validation message. Cards show `unidadTagHTML(s)`.

### Global state: the `APP` object
A single global `APP` object holds all client-side state: current `role`, `user`, `area`, `mensajero`, in-memory copies of Firestore data (`APP.solicitudes`, `APP.eventos`, `APP.mensajeroEstatus`, `APP.mensajeroVehiculo`, `APP.cfgPins`, `APP.cfgAreaPins`, ...), active timers, and `onSnapshot` unsubscribe handles (`APP.unsubEstatus`, `APP.unsubSolicitudes`). There is no framework/reactivity layer — state changes are followed by explicit `render*()` calls that regenerate DOM via template strings (`innerHTML =`).

### Screens, not routes
The UI is a single page with `<div class="screen" id="screen-...">` blocks: `home`, `area-select`, `area-form`, `cronograma-info`, `mensajero-select`, `preview`, `success`, `rating`, `consulta`, `mensajero-pin`, `mensajero-checkin`, `mensajero-home`, `mensajero-bitacora`, `admin-pin`, `admin-dash`, `admin-sols`, `admin-cal`, `admin-indicadores`, `admin-cfg`. Navigation: `goScreen(id)` / `goRole(role)` / `goTab(tab)` toggle `.active` — no router/URL state. Modals: `openModal(id)` / `closeModal(id)`.

### Three roles + a global access PIN
Numeric PIN screens gate each role; there is no user account system:
- **Áreas solicitantes** — gated by employee number, checked in `verificarAreaPin()` against `APP.cfgAreaPins` (from `config/areaPins`).
- **Mensajero** — PIN checked in `verifyMPin()` against `MENSAJEROS_DATA`/`APP.cfgPins`.
- **Coordinación / Admin** — PIN checked in `verifyAPin()` against `ADMINS_DATA`/`APP.cfgPins`.
- Global app-access PIN (`checkAccessPin()`/`verifyAccessPin()`) gates the page once per 24h (`localStorage['riq_access']`).

Firebase Auth is used **only** for an anonymous session; no role or identity is attached to it, so Firestore rules cannot yet distinguish roles (see Security notes).

### Requester flow (v2)
`area-select` → area PIN → `cronograma-info` → `area-form` (name, **business unit**, priority, need, date/time, destination; Transporte de Personal swaps in its itinerary form) → `mensajero-select` (or the Bolsa de Vueltas for future requests) → `preview` shows an **in-app summary** (`resumenSolicitudHTML()`) → "Enviar solicitud" (`sendSolicitud()`) saves to `solicitudes` and shows the folio. Follow-up happens in-app with the folio (`screen-consulta`). Coordinación assigns from `admin-sols`; messengers take Bolsa requests with `tomarSolicitud()` and ask for help with `pedirApoyo()` (shown to peers by `renderApoyoAlerts()`).

### Messenger flow (v2)
1. PIN → `mLoginOk()`. If the shift check-in (`estatus/{id}.turnoCheckinKey == getTurnoKey(id)`) is not done, show `screen-mensajero-checkin`.
2. Check-in step 1: "Sí, estoy en turno" / "Hoy no es mi turno". Step 2 (on duty): **one-tap vehicle picker** (`renderVehiculoPicker()` → `setVehiculoHoy()`), or "Elegir después".
3. The vehicle can be changed any time from the "Vehículo de hoy" card on `mensajero-home`. It is stored as `estatus/{id}.vehiculoHoy = {id, nombre, placas, turnoKey, actualizadoEn}` and is **visibility only**: shown on the messenger cards that areas see (`renderMensajeroListAreaConAusencias`) and in Coordinación's live status (`renderEstadoEnVivo`) via `vehiculoChipHTML()`. It expires automatically when the shift key changes (`getVehiculoHoy()`).
4. `mensajero-bitacora` is a simple day log (entry/exit time, incidents, summary + overtime calculator) saved to `bitacoras`. No odometer, fuel or checklist.
5. Overtime requests ("Solicitar tiempo extra") stay on `mensajero-home` → `tiempoExtra`.

### Firestore collections (source of truth is the app, not a schema file)
**Used by v2:**
- `solicitudes` — courier requests. Folio `MSJ-DDMMYY-NNN`. Key fields: `areaId`, `area`, `areaGroup` (legacy), `unidadNegocio` (HES/HLF/MSS/OTROS) + `unidadNegocioOtro`, `solicitante`, `necesidad`, `destino`, `hora`, `fechaProgramada`, `prioridad` (alta/media/baja), `mensajeroId`/`mensajeroNombre`, `codigo` (52/58/59), `status` (pendiente/en_proceso/completada), `resultado` (completada/sin_paquete/cerrado/reprogramada/otro) + `resultadoNota`, `pendienteAsignar` (Bolsa de Vueltas), `transporte` (map with `tipo`, `empresa`, `direccion`, `contacto`, `traslados[{personas,status,puntos[{lugar,hora}]}]`; only for `areaId:'transporte'`, otherwise `null`).
- `solicitudes_archivo` — requests moved out by the 15-day auto-archive.
- `estatus/{mensajeroId}` — live status (disponible/ruta/alimentos/fuera_turno/libre), `turnoCheckinKey`, timer end timestamps, `vehiculoHoy`.
- `agendas/{mensajeroId}`, `timers/{mensajeroId}`, `eventos` (absences/events), `bloqueos_agenda` (messenger self-blocked time), `cronogramaVueltas`, `calificaciones` (rating per folio), `tiempoExtra`, `bitacoras`.
- `config/pins`, `config/areaPins`, `config/empresa` — runtime settings (including the *actual* PINs), read with `getDoc` in `loadConfig()` and written in `saveCfg()`.

**Historical only — disconnected from the v2 UI, never delete:** `flotaMovimientos`, `flotaDocs`, `flotaConfig`, `flotaSolicitudes`, `checklists_vehiculos`, `config/whatsapp` (old WhatsApp group links). Fleet management (odometer, fuel, 40-point checklist, reservations, maintenance, documents) moved to another platform; the data stays in Firestore for audit.

### The one non-negotiable Firestore query pattern
**Never chain two `where()` clauses in the same Firestore query.** The codebase deliberately avoids composite indexes: fetch with at most one `where` (or none) and filter the rest in memory over already-loaded arrays (`APP.solicitudes`, `APP.mensajeroEstatus`, ...). Violating this produces a Firestore "missing index" runtime error in production.

### Reference data (hardcoded in the script)
- `MENSAJEROS_DATA`: `ivan` (9–19), `moises` and `pedro` (8–18) on the morning shift; `victor` and `ebert` on the night shift (19:00–06:00). `activo:false` hides a messenger from assignment.
- `VEHICULOS_MENSAJERIA`: the vehicle-picker catalog (`urban`, `figo`, `np300`, `aveo`, `yaris` — Toyota Yaris 2025, plates `XBE-856-C`) plus the implicit "Sin vehículo" option.
- `AREAS`: requesting areas (`icon` is a sprite icon markup string, `group` HES/MSS — legacy grouping, not the business unit).
- `UNIDADES_NEGOCIO`: see Business units.

## Business rules that must not regress

These behaviors are intentional product decisions, not bugs — do not "fix" or simplify them away without checking with the user first:

- **Past date/time is blocked** when requesting a courier; the error must say specifically whether the date or the time is wrong.
- **Required-field validation is specific**: "Ver mensajeros" names exactly which field is missing (nombre, prioridad, unidad de negocio / its name when Otros, necesidad, hora, destino).
- **Exactly four business units** (HES, HLF / CYMA / UNIMED, MSS, Otros + mandatory name). Never add Oncológicos or any other unit as its own category.
- **Priority semaphore has fixed criteria**: Red = patient at risk / area can't operate / VIP / direct instruction from management. Amber = needed today and time is closing in. Green = flexible timing.
- **Transporte de Personal is a distinct request type**: one request per day, trip type, company, multi-point/multi-time itinerary, headcount, status, responsible contact. The itinerary is stored in Firestore and must render on the courier's card and in the request summary (`transporteDetalleHTML()`).
- **Future-scheduled requests** (`fechaProgramada` after today) appear on Coordinación's calendar and the courier's upcoming events, and auto-activate on the scheduled day.
- **One active courier minimum**: on-shift couriers can never all go non-disponible at once (`checkUltimoDisponible()`).
- **Meal timer (30/45/60/90 min)** auto-reverts the courier to Disponible with vibration/sound; areas only see "En alimentos", never the countdown.
- **Run progress codes are fixed**: 52 Enterado, 58 En ruta (paints the block proportionally to the estimated duration), 59 Terminada (forces the "resultado real" modal).
- **Non-"completada" results require a note** (sin_paquete/cerrado/reprogramada/otro).
- **Requests older than 15 days are auto-archived** (`checkAutoArchive()` → `archivarVueltas()`, runs on Coordinación login).
- **Vehicle of the day is visibility only** — it must stay a single tap, with no odometer/fuel/checklist capture (those rules belong to the external fleet platform now).

## Roadmap: native app and in-platform notifications

The project will be packaged as a **native mobile app with Capacitor** (Google Play and App Store), with **real push notifications through Firebase Cloud Messaging (FCM)**. WhatsApp is no longer part of any flow: each area and each user receives replies, assignments and status changes **directly in their own panel**, and as a push notification once FCM is in place. Implications for current work:

- Keep the app a static single page that runs unchanged inside a Capacitor WebView (no server-side rendering, no reliance on `window.open` to external apps for core flows).
- Notification-worthy events (new request, assignment, 52/58/59 changes, help requests, cancellations) must first be persisted in Firestore so the panels update via `onSnapshot`; FCM delivery will be triggered from Cloud Functions off those writes, not from the client.
- Per-user FCM tokens need an identity, which arrives with Firebase Auth in Phase 2.

## Operational rules (product spec — not yet implemented unless noted)

These are agreed product rules for the next screens. Build new features to match them; do not contradict them.

1. **Internal chat per request.** Each run has a live message thread inside its detail, shared by the requester, the assigned messenger and Coordinación, for notes and pickup locations/links, so nobody has to leave to WhatsApp. Planned storage: subcollection `solicitudes/{folio}/mensajes` (`autorRol`, `autorNombre`, `texto`, `creadoEn`), read with `onSnapshot` on that subcollection only (no compound `where`). A commented rule block is already in `firestore.rules`.
2. **Visible availability and overlap blocking.** The request form itself shows each messenger's busy agenda (area, destination and estimated return time) and blocks overlapping times, including a travel margin. A request may only be **added to an existing route** when the zone matches and the messenger has not left yet. Today `checkConflictos()`, `renderDisponibilidadInteligente()` (±30 min) and the hard block in `goToPreview()` cover part of this; the agenda detail and the same-zone rule are pending.
3. **Automatic cascade by shift schedule.** The system evaluates active shifts (e.g. Humberto at HLF until 17:00, Pedro at HES/MSS until 18:00, Iván at HES until 19:00, then Ebert and Víctor on the night shift). When a shift ends (Humberto at 17:00) or Coordinación activates a relief for an absence/trip, new runs for that unit (e.g. HLF Laboratorio) go automatically to the active pool of the messengers still on shift, without blocking the requester. Note: Humberto is **not yet** in `MENSAJEROS_DATA`; the per-messenger unit/shift mapping must be added before implementing this.
4. **Private paramedic / ambulance support protocol.** Completely hidden from the requesters' UI. Only from Coordinación's panel, when no messenger is available and the case is critical (e.g. HLF/HES Laboratorio, or others Coordinación authorizes), the admin can assign the run to "Apoyo Operativo / Paramédicos" and the area is notified inside the app. Requesters only see that the run was assigned; nothing in their screens may reveal the option exists.

## Security notes

- Firestore is effectively open: the app reads and writes with only an anonymous session (or none), and the real PINs (`config/pins`, `config/areaPins`) are plain-text documents readable with a `getDoc`.
- `firestore.rules` is a draft and **must not be deployed until Phase 2** (PINs migrated to Firebase Auth / Cloud Functions): it closes `config/pins`/`config/areaPins` while `loadConfig()`/`saveCfg()` still access them directly, so deploying it now would break PIN validation and the config screen. It already covers `solicitudes_archivo` and validates new requests (`unidadNegocio`, `fechaProgramada`, Transporte de Personal).
- Any change touching auth, PINs or Firestore access is security-sensitive: prefer moving PIN verification server-side (Cloud Functions with custom claims) over adding new client-side PIN comparisons, and never commit new plaintext secrets to this public repo.
