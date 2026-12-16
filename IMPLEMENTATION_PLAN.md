# SEMRMS Frontend: Implementation Plan

The UI for the SEMRMS backend (`../E-records-BD`, FastAPI + MongoDB), built in this Next.js 16 app.
The visual reference is the "Task Management" dashboard mockup, restyled as a medical-records dashboard.

> **Status: implemented.** Where the build differs from the plan below:
> - The refresh cookie uses path `/`, not `/api/auth`, because `proxy.ts` also has to read it to refresh before a page renders.
> - Refreshes are single-flight on the server (`refreshTokensOnce` in `lib/session.ts`) as well as in the browser (one per tab, coordinated across tabs with Web Locks). Without this, two tabs refreshing at once could reuse a refresh token and the backend would revoke the session.
> - Changing a password is a Server Action, not a call through the pass-through, because it revokes every session and the cookies must be cleared on the server. The pass-through allows only `auth/me` under `auth/`.
> - Forms use native inputs with zod validation, not react-hook-form. The current user is loaded on the client with React Query (`useMe`), not through a server-side `getCurrentUser`.
> - `GET /users/directory` (section 9) has been added to the backend, with a test.
> - Only doctors and lab technicians see the lab queue (the Laboratory page and the dashboard lab views), because the backend rejects `GET /lab-orders` without `patient_id` for other roles. Nurses still see lab orders on a patient's Lab tab.

---

## 1. What the backend gives us (summary of the review)

| Area | Facts that shape the UI |
|---|---|
| Base | All routes are under `/api/v1`. The backend runs on `http://localhost:8000` (`uvicorn app.main:create_app --factory`). |
| Envelope | Every response is `{ success, data, meta?, error?, request_id }`. Errors are `{ code, message, details }`. `meta` (`page, page_size, total, pages`) appears on lists only. |
| Auth | `POST /auth/login` returns `access_token` (JWT, **15 min**) and `refresh_token` (opaque, 7 days). `POST /auth/refresh` **rotates** the pair. **Presenting an old refresh token revokes the whole session**, so a refresh must never run twice in parallel. `GET /auth/me` returns the user plus `permissions[]`. |
| Roles | `admin`, `doctor`, `nurse`, `lab_technician`, `receptionist`. The UI uses `permissions[]` from `/auth/me` to decide what to show. The backend still enforces everything. |
| Strict input | Unknown body fields return **422**, so forms must send only declared fields and drop empty strings. Datetimes **must include a timezone** (send `toISOString()`). A malformed ID returns 404. |
| Patient views | `GET /patients/*` returns one of three shapes, chosen by role, with a `view` field: `summary`, `demographics` or `detail`. This becomes a TypeScript discriminated union. |
| Search | Patient search is `POST /patients/search` (body, not query string), so names and IDs stay out of URLs. Keep it that way in the UI's own URLs too. |
| Versioned records | Clinical records, vitals and lab results use the **record group id**. `GET /{id}` returns the current version and `GET /{id}/history` returns all versions. Amend or correct calls need a reason. |
| Lists | `?page=&page_size=` (max 100). |
| Errors to handle | 401 (expired → refresh), 403, 404, 409 (`POSSIBLE_DUPLICATE_PATIENT`, `APPOINTMENT_CONFLICT`, transitions), 413/415 (uploads), 422, 429 (login rate limit), 503 (Cloudinary not configured). |
| CORS | The backend `.env` already allows `http://localhost:3000`. With the architecture below the browser never calls the backend directly, so CORS is not on the critical path. |

### Gaps in the backend (decide before Phase 5)

1. **Non-admins cannot list doctors or staff.** `/users` requires `users:manage` (admin only). A receptionist booking an appointment has no way to pick a `doctor_id`, and appointment and lab lists return bare `doctor_id` and `requested_by` IDs that the UI cannot turn into names.
   **Recommendation:** add `GET /api/v1/users/directory?role=doctor` to the backend. It should be facility-scoped, return only `{id, full_name, role}`, and be gated by `appointments:read` or `facilities:read`.
2. **There is no dashboard or statistics endpoint.** At first the dashboard widgets will get their counts from list calls with `page_size=1`, reading `meta.total` per status. A later `GET /dashboard/summary` would replace several calls with one.

---

## 2. Architecture decisions

### 2.1 Backend-for-frontend (tokens never reach browser JS)

```
Browser ──(httpOnly cookie)──► Next.js server ──(Authorization: Bearer)──► FastAPI (API_BASE_URL)
```

* Login is a **Server Action**. It calls `/auth/login` and stores both tokens in **httpOnly, SameSite=Lax** cookies (`Secure` in production). The refresh cookie's `path` is limited to `/api/auth`.
* **Server Components** fetch through a server-only `lib/api/server.ts` that reads the cookie and adds the Bearer header.
* **Client Components** (forms, boards) call a **catch-all Route Handler** at `app/api/backend/[...path]/route.ts`. It forwards the method, body and query to `${API_BASE_URL}/api/v1/...` with the token attached, including multipart uploads.
* **Refresh:**
  * `proxy.ts` (the Next 16 replacement for `middleware.ts`) checks an `access_expires_at` cookie on each navigation. When the token is under 60 s from expiry, it refreshes once and rewrites the cookies. Navigation is serialized, so this avoids parallel refreshes.
  * A client wrapper `apiFetch()` handles a 401 with a **single-flight** promise: concurrent calls share one `POST /api/auth/refresh`. It retries once, then redirects to `/login`.
* Logout is a Server Action. It calls `/auth/logout`, then clears the cookies.

**Why:** the backend's refresh-token reuse detection makes a naive "every tab refreshes on 401" approach log users out at random. httpOnly cookies also keep medical-record session tokens out of reach of XSS.

### 2.2 Base URL in `.env`

```dotenv
# .env  (git-ignored: the existing .gitignore already ignores .env*)
API_BASE_URL=http://localhost:8000
```

```dotenv
# .env.example  (committed: add `!.env.example` to .gitignore)
API_BASE_URL=http://localhost:8000
```

* Server-only, so **no `NEXT_PUBLIC_` prefix**. Only the Next server talks to the backend. `NEXT_PUBLIC_` values are baked into the JS bundle at build time and would expose the backend address.
* `lib/env.ts` (`import 'server-only'`) reads it once, fails fast with a clear error if it is missing, and strips any trailing slash. This is the only place `process.env.API_BASE_URL` is read.

### 2.3 Cache Components

`next.config.ts` already sets `cacheComponents: true`. Reading `cookies()` outside a `<Suspense>` boundary is then a **build error**, so:

* The app shell (sidebar, header, page titles) stays static and prerendered.
* Anything that reads the session (user card, widgets, tables) sits behind `<Suspense>` with skeleton fallbacks.
* `getCurrentUser()` uses `'use cache: private'`, following `node_modules/next/dist/docs/app/guides/authentication-with-cache-components.md`.
* Clinical data is **never** put in a shared `use cache`.

### 2.4 Libraries (kept small)

| Need | Choice |
|---|---|
| Styling | Tailwind v4 (already installed), with design tokens in `@theme` |
| Forms and validation | `react-hook-form` + `zod`, with schemas that mirror the backend's Pydantic constraints |
| Client data | `@tanstack/react-query` for boards and tables that need mutations and refetching |
| Icons | `lucide-react` |
| Charts | Hand-written SVG and CSS components (timeline bars, ring gauges, bar chart). The mockup's charts are simple, so no chart library is needed. |

---

## 3. Design system

### 3.1 Color (60 / 30 / 10)

```css
/* app/globals.css */
@theme {
  --color-mist:        #EAF4F5;  /* 60%: page background, panels, inputs */
  --color-teal:        #087F8C;  /* 30%: sidebar active state, headings, primary bars, links */
  --color-teal-700:    #066670;  /* hover/pressed */
  --color-teal-100:    #CFE7EA;  /* soft fills, track of ring gauges */
  --color-amber:       #F2B84B;  /* 10%: primary CTA, "needs attention", STAT/urgent, focus ring */
  --color-amber-100:   #FCEFD4;
  --color-surface:     #FFFFFF;  /* cards sit on mist */
  --color-ink:         #12343A;  /* body text (teal-tinted near-black, AA on mist and white) */
  --color-ink-muted:   #5B7479;
  --color-danger:      #C2412D;  /* critical lab flags, destructive actions only */
}
```

Usage rules:

* **60% mist** is the app background (the mockup's light grey-blue), plus table zebra rows and input fills. Cards are white on mist.
* **30% teal** covers the logo, active nav item, page title, primary chart series, card headers and links.
* **10% amber** is kept for things that need action: the main CTA per screen ("New patient", "Book appointment"), STAT/urgent badges, "checked in, waiting" and unread counts. If everything is amber, nothing stands out.
* Text on amber is `--color-ink`, not white, for contrast. White text on teal passes AA.
* **Chart and status palette:** the mockup's blue, purple, pink and yellow bars become tints of the brand colors:

  | Status | Color |
  |---|---|
  | `scheduled` | teal-100, with a teal border |
  | `checked_in` | amber |
  | `completed` | teal |
  | `cancelled` / `no_show` | ink-muted |
  | `critical` | danger |

  Status is always shown with a text label as well, never by color alone.

### 3.2 Layout, mapped from the mockup

| Mockup element | SEMRMS equivalent |
|---|---|
| Left icon + label sidebar (Dashboard, Message, Tasks…) | Dashboard, Patients, Appointments, Clinical, Lab, Prescriptions, then admin-only Users, Facilities, Audit log. Items are filtered by `permissions[]`. |
| Top bar: breadcrumb "Tasks > Today" and right-hand links | Breadcrumb ("Appointments › Today"), plus global patient search, facility name, and the user menu (change password, logout) |
| Title "Task Management" + "01 Division / 01 Department / A Team" | Page title + "Facility / Role / Date" sub-breadcrumb |
| Gantt timeline with labeled rows and % pills | **Appointments timeline.** Rows are doctors (or patients, for a doctor's own view) and columns are hours of today or days of the week. Pills show the patient name and status. |
| Kanban: Draft / In progress / Editing / Done | **Status board.** Lab orders for lab technicians and doctors: Requested → In progress → Completed (Cancelled is collapsed). Appointments for reception and nurses: Scheduled → Checked in → Completed (No-show). Cards show patient, priority badge and assignee. Card actions call the matching transition endpoint (claim, check in, complete). |
| Right panel: avatar + name | Logged-in user card from `/auth/me`: name, role, facility |
| "Plan" time slots | "Next up": the user's next 3 appointments |
| "Efficiency" ring gauges A–D | Ring gauges: % of today's appointments completed, % of lab orders completed, no-show rate, open STAT orders |
| "Completed tasks" bar chart | Completed appointments (or lab results) per day for the last 7 days |

**Responsive behavior:**

* Below `lg`, the right panel moves under the main content.
* Below `md`, the sidebar collapses to an icon rail or drawer, and the timeline scrolls horizontally.

### 3.3 Components (`components/ui`)

`Button` (primary=amber, secondary=teal outline, ghost), `Card`, `Badge`/`StatusPill`, `Avatar` (initials), `Input`/`Select`/`Textarea`/`DateTimeInput`, `Dialog`, `ConfirmWithReason` (many endpoints require a reason), `DataTable` (server pagination via `meta`), `EmptyState`, `Skeleton`, `Toast`, `RingGauge`, `BarChart`, `TimelineBar`, `KanbanColumn`.

Use the current Geist font from `layout.tsx`. Use 16–20 px radii and soft shadows to match the mockup's rounded cards.

---

## 4. Folder structure

```
app/
  (auth)/login/page.tsx            login form (Server Action)
  (auth)/reset-password/page.tsx   request + confirm flows
  (app)/layout.tsx                 shell: Sidebar + Header + <Suspense> user panel
  (app)/dashboard/page.tsx
  (app)/patients/page.tsx          list + search (POST body, not URL)
  (app)/patients/new/page.tsx
  (app)/patients/[id]/page.tsx     tabs: Overview | Clinical | Vitals | Prescriptions | Lab | Files | History
  (app)/appointments/page.tsx      timeline + board + list
  (app)/lab/page.tsx               queue board
  (app)/admin/users/page.tsx
  (app)/admin/facilities/page.tsx
  (app)/admin/audit/page.tsx
  api/backend/[...path]/route.ts   authenticated pass-through
  api/auth/refresh/route.ts        single refresh endpoint for the client
  layout.tsx, globals.css, not-found.tsx, error.tsx
proxy.ts                           route guard + proactive refresh
lib/
  env.ts                           API_BASE_URL (server-only, validated)
  session.ts                       cookie read/write helpers (server-only)
  api/server.ts                    serverFetch<T>() for Server Components / Actions
  api/client.ts                    apiFetch<T>() with single-flight refresh
  api/envelope.ts                  ApiResponse<T>, ApiError class, unwrap()
  api/endpoints/*.ts               typed functions per backend group (auth, patients, ...)
  auth.ts                          getCurrentUser(), requirePermission()
  permissions.ts                   Permission union + nav config
  types/*.ts                       enums + DTOs mirrored from app/schemas & app/models/enums.py
components/ui/*  components/layout/*  components/dashboard/*  components/patients/* ...
.env  .env.example
```

---

## 5. Phases

Each phase ends in a working, demoable state.

### Phase 0: Setup and connectivity (½ day)

1. Create `.env` and `.env.example` with `API_BASE_URL`, and add `!.env.example` to `.gitignore`.
2. Write `lib/env.ts` and `lib/api/envelope.ts` (envelope types, an `ApiError` carrying `code`, `status`, `requestId` and `details`).
3. Install dependencies: `zod react-hook-form @hookform/resolvers @tanstack/react-query lucide-react server-only`.
4. Add a temporary server page that calls `GET {API_BASE_URL}/health` and shows the result.

**Done when** the health check renders "ok" with the backend running, and the app throws a clear error when `API_BASE_URL` is removed.

### Phase 1: Design system and shell (1–2 days)

1. Add the color tokens to `globals.css` and remove the default dark-mode block.
2. Build `components/ui` primitives and the app shell (Sidebar, Header, RightPanel slot) as static markup that matches the mockup.
3. Make a placeholder dashboard with mock data in every widget, to get the visual pixel-close before wiring data.

**Done when** the screenshot is side-by-side comparable with the mockup at 1440 px, responsive down to 375 px, and the colors visibly follow the 60/30/10 split.

### Phase 2: Authentication (1–2 days)

1. Write the login page and Server Action. Map errors: 401 → "Invalid username or password" (generic, matching the backend); 429 → "Too many attempts, try again later"; locked accounts get the same generic message.
2. Write the cookie helpers, `proxy.ts` (redirects unauthenticated users to `/login?next=…`, proactive refresh, redirects logged-in users away from `/login`), and `getCurrentUser()`.
3. Write the `api/backend/[...path]` pass-through and `apiFetch()` with single-flight refresh.
4. Add logout, logout-all, change password, and password reset (request + confirm). In development the reset token appears in the backend console.
5. Filter navigation by `permissions[]`. Add an `/forbidden` view for direct URL access without permission.

**Done when** you can log in as each `demo_<role>` user from `scripts/seed_synthetic.py`. After the access token expires (set `JWT_ACCESS_TOKEN_EXPIRE_MINUTES=1` on the backend to test), the session survives with several tabs open and no reuse-detection logout. Logout invalidates the session.

### Phase 3: Patients (2–3 days)

1. Build the list with pagination and filters (`gender`, `status`, `sort`), and search via `POST /patients/search` (free text, patient number, national ID, phone, DOB range).
2. Build the registration form (zod schema mirroring `PatientCreate`). Handle `409 POSSIBLE_DUPLICATE_PATIENT` with a dialog that lists the candidates and allows "Register anyway" with a required reason (`force_duplicate` + `duplicate_override_reason`).
3. Build the patient detail header and Overview tab. Render by `view` type: summary for lab techs, demographics for reception and admin, detail with care team for clinicians.
4. Add edit demographics (receptionist), archive with reason (admin), care-team add/remove (nurse/admin), and the history tab.

**Done when** each role sees exactly what the backend returns for it, a duplicate registration shows the override dialog, and no patient identifier appears in any URL except the opaque `id`.

### Phase 4: Clinical (2–3 days; doctor and nurse)

1. **Clinical records:** list per patient, create form (encounter type, complaint, symptoms tags, diagnoses repeater), amend with reason, mark entered-in-error, and a version history viewer that diffs versions.
2. **Vitals:** record form with the backend ranges as client validation, and correct with reason. Add a small trend chart (BP, pulse, temperature) on the patient Overview tab.
3. **Prescriptions:** items repeater, discontinue with reason, and a status filter.

**Done when** a doctor can create, amend and view history, and a nurse sees read-only clinical content plus vitals entry, matching `docs/ROLES.md`.

### Phase 5: Appointments and lab, the dashboard's data sources (3 days)

*Needs the doctor-directory decision from §1.*

1. **Appointments:**
   * Timeline view (the mockup's Gantt) for today and this week.
   * Board view by status.
   * Book and reschedule form with a doctor picker. Times are sent as ISO strings with a timezone.
   * `409 APPOINTMENT_CONFLICT` highlights the conflicting slot.
   * Cancel with reason, and status transitions that follow the allowed graph (`scheduled → checked_in | no_show`, `checked_in → completed` for doctors and nurses only).
2. **Lab:**
   * Doctor: create order with priority, and cancel.
   * Technician: queue board sorted STAT → urgent → routine, claim, submit result (values repeater with flags), and correct with reason.
   * Doctor: result viewer with critical flags in `danger`.

**Done when** the full lab flow from `docs/API.md` and a full appointment lifecycle work through the UI.

### Phase 6: Dashboard wiring (1–2 days)

1. Replace the mock data with real queries per role:
   * Timeline ← `GET /appointments?date_from&date_to`
   * Board ← lab orders or appointments by status
   * Ring gauges and bar chart ← `meta.total` counts per status and per day
2. Give each widget its own `<Suspense>` and error boundary, so one failing call doesn't blank the page.
3. Build the admin dashboard variant: user counts by role, locked accounts, recent audit events, and audit chain status (`GET /audit-logs/verify`).

**Done when** the dashboard loads per role, shows correct counts against the seeded data, and degrades gracefully when one call fails.

### Phase 7: Uploads and admin (2 days)

1. **Uploads:** patient photo, documents and lab attachments (multipart through the pass-through). Download via `GET /uploads/{id}/url`, opening the 5-minute signed URL straight away rather than storing it. Show 503 as "File storage not configured", and 413/415 with a size or type message.
2. **Admin:** users CRUD, role change, activate/deactivate/unlock, admin password reset; facilities CRUD; audit log table with filters.

### Phase 8: Hardening and polish (1–2 days)

1. Add a global error mapping that shows `request_id` on error toasts (the backend asks users to quote it), plus loading skeletons and empty states everywhere.
2. **Accessibility:** keyboard navigation through the board and dialogs, focus rings in amber, labels on all inputs, and color never the only signal.
3. **Security headers:** a CSP via `next.config.ts` headers (see `node_modules/next/dist/docs/app/guides/content-security-policy.md`). Never log response bodies, and set no client-side caching of clinical pages (`Cache-Control: no-store` on the pass-through).
4. **Tests:** unit tests for `envelope.ts`, the single-flight refresh, and the zod schemas; Playwright smoke test of login → register patient → book appointment → lab flow against a local backend with seeded data.
5. Write a README section on running both apps.

---

## 6. Running locally

```bash
# backend
cd ../E-records-BD && .venv\Scripts\activate
uvicorn app.main:create_app --factory --reload --no-server-header   # :8000
python scripts/seed_synthetic.py      # prints the shared demo password

# frontend
cd ../e-records
cp .env.example .env                  # API_BASE_URL=http://localhost:8000
npm run dev                           # :3000 (already in the backend's CORS_ORIGINS)
```

## 7. Risks

| Risk | Mitigation |
|---|---|
| Refresh-token reuse detection logs users out when tabs refresh concurrently | Proactive refresh in `proxy.ts` plus a single-flight client refresh (§2.1). Test explicitly in Phase 2. |
| `cookies()` outside `<Suspense>` breaks the build under Cache Components | The shell stays static. All session reads sit in Suspense-wrapped components (§2.3). |
| 422 from stray fields (empty strings, UI-only fields) | One `toPayload()` helper strips `""` and `undefined`, and zod schemas `.strict()`. |
| Timezone-less datetimes rejected | Always send `Date.toISOString()`. Display in the user's local time. |
| No doctor directory for non-admins | Backend endpoint proposed in §1. Blocks Phase 5 booking. |
| Dashboard does many count calls | Acceptable for an academic demo. A `/dashboard/summary` endpoint is a later optimization. |

**Estimate:** about 15–20 working days for one developer.
