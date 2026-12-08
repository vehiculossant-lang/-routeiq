# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

**RouteIQ's Mensajería** is the smart-dispatch messaging platform used internally by **Hospital Santander** to coordinate hospital messengers ("mensajeros") who run errands/deliveries between hospital areas. It is built and operated by a small non-technical/semi-technical team — there is no CI, no package manager, no build step, and no automated tests. Treat every change as something that must work by simply opening `index.html` in a browser.

- **Repo**: `vehiculossant-lang/-routeiq` on GitHub (**public** — do not add secrets, real PINs, or personal data to committed code or docs; see Security notes below).
- **Deploy**: Vercel (static hosting + one serverless function in `api/`) behind Cloudflare, custom domain `routeiqs.com`. There is no `vercel.json`. **A push to `main` is a production deploy**; any other pushed branch gets a Vercel preview URL.
- **Database**: Firebase Firestore (real-time, via `onSnapshot`), project `link-mensajeria-santander`.

### Branches
- `main` — production (v1 look: dark theme, includes the old fleet module).
- `v2-mensajeria` — full redesign ("RouteIQ's Mensajería"): clinical light theme, no emojis in the UI, fleet management removed. Merge to `main` only through a reviewed PR.

## Repo inventory

| File | Purpose |
|---|---|
| `index.html` | The whole app (~6,900 lines): markup, CSS and JS in one file. |
| `api/webhook.js` | Vercel serverless proxy that forwards events to Power Automate. The real webhook URL lives only in the Vercel env var `POWER_AUTOMATE_WEBHOOK_URL`. The app calls it via `enviarWebhookRouteIQ()` → `POST /api/webhook`. |
| `sw.js` | Service worker whose only job is forcing phones onto the latest `index.html` (network-first for navigation, clears old caches). Bump `window.APP_VERSION` at the top of `index.html` on every published change. |
| `firestore.rules` + `firebase.json` | **Draft** deny-by-default rules (Stage 1: require any signed-in session; `config/pins` and `config/areaPins` fully closed). Not safe to deploy as-is — see Security notes. Deploy with `firebase deploy --only firestore:rules`. |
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
- **Exception**: generated **WhatsApp message text** (`waMsg` / `msg` strings, `buildTransporteMsg()`) still contains emojis on purpose — it's message content for the WhatsApp groups, not UI.
- **Theme tokens** (`:root`): background `--bg` `#F8FAFC`, cards `--iq-surface2` `#FFFFFF`, inner wells/inputs `--iq-surface` `#F8FAFC`, borders `--iq-border` `#E2E8F0`, text `--text-primary` `#0F172A`, brand `--iq-green` `#059669` (text on brand: `--on-primary`). Status: `--red`, `--amber`, `--blue` (+ `-pale`). Business-unit accents: `--bu-hes` `#7C1D36` (HES), `--bu-hlf` `#0284C7` (HLF/CYMA/UNIMED), `--bu-mss` `#65A30D` (MSS/Oncológicos), applied with `.bu-hes|.bu-hlf|.bu-mss`. Legacy token names (`--iq-navy`, `--white`) still exist; prefer the semantic ones above in new code.

## Architecture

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

### Messenger flow (v2)
1. PIN → `mLoginOk()`. If the shift check-in (`estatus/{id}.turnoCheckinKey == getTurnoKey(id)`) is not done, show `screen-mensajero-checkin`.
2. Check-in step 1: "Sí, estoy en turno" / "Hoy no es mi turno". Step 2 (on duty): **one-tap vehicle picker** (`renderVehiculoPicker()` → `setVehiculoHoy()`), or "Elegir después".
3. The vehicle can be changed any time from the "Vehículo de hoy" card on `mensajero-home`. It is stored as `estatus/{id}.vehiculoHoy = {id, nombre, placas, turnoKey, actualizadoEn}` and is **visibility only**: shown on the messenger cards that areas see (`renderMensajeroListAreaConAusencias`) and in Coordinación's live status (`renderEstadoEnVivo`) via `vehiculoChipHTML()`. It expires automatically when the shift key changes (`getVehiculoHoy()`).
4. `mensajero-bitacora` is a simple day log (entry/exit time, incidents, summary + overtime calculator) saved to `bitacoras`. No odometer, fuel or checklist.
5. Overtime requests ("Solicitar tiempo extra") stay on `mensajero-home` → `tiempoExtra`.

### Firestore collections (source of truth is the app, not a schema file)
**Used by v2:**
- `solicitudes` — courier requests. Folio `MSJ-DDMMYY-NNN`. Key fields: `areaId`, `solicitante`, `necesidad`, `destino`, `hora`, `fechaProgramada`, `prioridad` (alta/media/baja), `mensajeroId`/`mensajeroNombre`, `codigo` (52/58/59), `status` (pendiente/en_proceso/completada), `resultado` (completada/sin_paquete/cerrado/reprogramada/otro) + `resultadoNota`.
- `solicitudes_archivo` — requests moved out by the 15-day auto-archive.
- `estatus/{mensajeroId}` — live status (disponible/ruta/alimentos/fuera_turno/libre), `turnoCheckinKey`, timer end timestamps, `vehiculoHoy`.
- `agendas/{mensajeroId}`, `timers/{mensajeroId}`, `eventos` (absences/events), `bloqueos_agenda` (messenger self-blocked time), `cronogramaVueltas`, `calificaciones` (rating per folio), `tiempoExtra`, `bitacoras`.
- `config/pins`, `config/areaPins`, `config/whatsapp`, `config/empresa` — runtime settings (including the *actual* PINs), read with `getDoc` in `loadConfig()` and written in `saveCfg()`.

**Historical only — disconnected from the v2 UI, never delete:** `flotaMovimientos`, `flotaDocs`, `flotaConfig`, `flotaSolicitudes`, `checklists_vehiculos`. Fleet management (odometer, fuel, 40-point checklist, reservations, maintenance, documents) moved to another platform; the data stays in Firestore for audit.

### The one non-negotiable Firestore query pattern
**Never chain two `where()` clauses in the same Firestore query.** The codebase deliberately avoids composite indexes: fetch with at most one `where` (or none) and filter the rest in memory over already-loaded arrays (`APP.solicitudes`, `APP.mensajeroEstatus`, ...). Violating this produces a Firestore "missing index" runtime error in production.

### Reference data (hardcoded in the script)
- `MENSAJEROS_DATA`: `ivan` (9–19), `moises` and `pedro` (8–18) on the morning shift; `victor` and `ebert` on the night shift (19:00–06:00). `activo:false` hides a messenger from assignment.
- `VEHICULOS_MENSAJERIA`: the vehicle-picker catalog (`urban`, `figo`, `np300`, `aveo`, `yaris`) plus the implicit "Sin vehículo" option.
- `AREAS`: requesting areas (`icon` is a sprite icon markup string, `group` HES/MMS).

## Business rules that must not regress

These behaviors are intentional product decisions, not bugs — do not "fix" or simplify them away without checking with the user first:

- **Past date/time is blocked** when requesting a courier; the error must say specifically whether the date or the time is wrong.
- **Required-field validation is specific**: "Ver mensajeros" names exactly which field is missing (nombre, prioridad, necesidad, hora, destino).
- **Priority semaphore has fixed criteria**: Red = patient at risk / area can't operate / VIP / direct instruction from management. Amber = needed today and time is closing in. Green = flexible timing.
- **Transporte de Personal is a distinct request type**: one request per day, trip type, company, multi-point/multi-time itinerary, headcount, status, responsible contact. The itinerary is stored in Firestore and must render on the courier's card and in the WhatsApp message.
- **Future-scheduled requests** (`fechaProgramada` after today) appear on Coordinación's calendar and the courier's upcoming events, and auto-activate on the scheduled day.
- **One active courier minimum**: on-shift couriers can never all go non-disponible at once (`checkUltimoDisponible()`).
- **Meal timer (30/45/60/90 min)** auto-reverts the courier to Disponible with vibration/sound; areas only see "En alimentos", never the countdown.
- **Run progress codes are fixed**: 52 Enterado, 58 En ruta (paints the block proportionally to the estimated duration), 59 Terminada (forces the "resultado real" modal).
- **Non-"completada" results require a note** (sin_paquete/cerrado/reprogramada/otro).
- **Requests older than 15 days are auto-archived** (`checkAutoArchive()` → `archivarVueltas()`, runs on Coordinación login).
- **Vehicle of the day is visibility only** — it must stay a single tap, with no odometer/fuel/checklist capture (those rules belong to the external fleet platform now).

## Security notes

- Firestore is effectively open: the app reads and writes with only an anonymous session (or none), and the real PINs (`config/pins`, `config/areaPins`) are plain-text documents readable with a `getDoc`.
- `firestore.rules` is a draft and **must not be deployed as-is**: it omits collections the app still uses (`solicitudes_archivo`, and the historical fleet collections if anything still needs them), and it closes `config/pins`/`config/areaPins` while `loadConfig()`/`saveCfg()` still access them directly — deploying it would break PIN validation and the config screen until the Cloud Functions in `verify-pin-calls.js` exist.
- Any change touching auth, PINs or Firestore access is security-sensitive: prefer moving PIN verification server-side (Cloud Functions with custom claims) over adding new client-side PIN comparisons, and never commit new plaintext secrets to this public repo.
