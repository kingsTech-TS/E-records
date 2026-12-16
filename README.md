# E-records

The web frontend for **SEMRMS** (Secure Electronic Medical Records Management System). It is a Next.js 16 app that connects to the FastAPI backend in [`../E-records-BD`](../E-records-BD).

> Academic project. Use synthetic or anonymised data only.

The design and the reasoning behind it are in [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md).

---

## Pages

| Route | Who can open it | What it shows |
| --- | --- | --- |
| `/` | Everyone | Animated home page with the hero, the "Healthcare" showcase, the services and the footer |
| `/login`, `/reset-password` | Everyone | Staff sign-in and password reset |
| `/dashboard` | Signed-in staff | Role-specific overview: timeline, board, next up, efficiency rings, 7-day chart |
| `/patients`, `/patients/new`, `/patients/[id]` | Staff who can read patients | Search, registration, and the patient record (clinical notes, vitals, prescriptions, lab, appointments, files, history) |
| `/appointments` | Staff who can read appointments | Timeline, board and list views; book, check in, complete, cancel |
| `/lab` | Doctors and lab technicians | Lab queue: order → claim → result |
| `/admin/users`, `/admin/facilities`, `/admin/audit` | Administrators | Staff accounts, facilities, audit log with chain verification |
| `/account` | Signed-in staff | Profile, password change, sign out of all sessions |

The UI hides what a role can't use, and the backend enforces every permission regardless.

---

## Getting started

### 1. Choose a backend

The deployed backend runs on Render at `https://e-records-bd.onrender.com`. To run one locally instead, from `../E-records-BD`:

```bash
uvicorn app.main:create_app --factory --port 8000
```

### 2. Configure the frontend

The backend base URL lives in `.env`. Copy `.env.example` if you don't have one yet:

```bash
API_BASE_URL=https://e-records-bd.onrender.com   # deployed backend
# API_BASE_URL=http://localhost:8000              # local backend
```

- `API_BASE_URL` is read only on the server (`lib/env.ts`). The browser never calls the backend directly. It goes through this app's `/api/backend/*` pass-through, and the tokens stay in httpOnly cookies.
- The app refuses to start with a plain `http://` URL unless the backend is on `localhost`.

### 3. Install and run

```bash
npm install
npm run dev
```

Open <http://localhost:3000>.

### Demo accounts

Seed the backend with synthetic data (`scripts/seed_synthetic.py` in the backend repo), then sign in with any of these accounts, using the password the script prints:

| Username | Role |
| --- | --- |
| `demo_admin` | Administrator |
| `demo_doctor` | Doctor |
| `demo_nurse` | Nurse |
| `demo_lab_technician` | Lab technician |
| `demo_receptionist` | Receptionist |

---

## Deployed backend (Render)

The backend's Render service needs these environment variables for this frontend to work:

| Variable | Value | Why |
| --- | --- | --- |
| `ALLOWED_HOSTS` | `e-records-bd.onrender.com` | The backend rejects any other `Host` header with `400 Invalid host header` |
| `CORS_ORIGINS` | Can stay empty | Browsers never call the backend directly, only this app's server does |

The start command must keep `--proxy-headers --forwarded-allow-ips="*"` (see the backend README). Together with the `X-Forwarded-For` header this app sends, that lets the backend rate-limit and audit each real user instead of treating all traffic as coming from one server.

Render's free tier puts the service to sleep when idle, and the first request can take up to a minute. The app waits up to 70 seconds per call. If the server still doesn't answer, it shows "The records server is unavailable right now" and keeps the user signed in, and pages retry by themselves.

To check the backend is reachable:

```bash
curl https://e-records-bd.onrender.com/health
```

---

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the development server |
| `npm run build` | Production build |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript, no emit |
| `npm run test:e2e` | Playwright smoke tests (see below) |

### End-to-end smoke tests

The tests need a running frontend and a backend seeded with the demo accounts. They create patients, appointments and lab orders, so point them at a **test database**, never at real data.

```bash
E2E_BASE_URL=http://localhost:3000 E2E_PASSWORD='<demo password>' E2E_CHANNEL=msedge npm run test:e2e
```

| Variable | Meaning |
| --- | --- |
| `E2E_BASE_URL` | URL of the running frontend |
| `E2E_PASSWORD` | Demo password printed by the seed script |
| `E2E_CHANNEL` | Installed browser to use (`msedge` or `chrome`). Leave it out to use Playwright's bundled Chromium (`npx playwright install chromium`) |

---

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, Cache Components, `proxy.ts` route guard), React 19 |
| Styling | Tailwind CSS 4; theme tokens in `app/globals.css` |
| Data | TanStack Query on the client, Server Actions for sign-in and password flows |
| Validation | zod |
| Icons | lucide-react |
| Animation | [React Bits](https://reactbits.dev) components, using `motion` and `gsap` |
| Tests | Playwright |

### Colour palette (60 / 30 / 10)

| Share | Colour | Used for |
| --- | --- | --- |
| 60% | `#EAF4F5` mist | Backgrounds, panels, input fills |
| 30% | `#087F8C` teal | Identity: navigation, headings, data, links |
| 10% | `#F2B84B` amber | The main action on each screen, urgent states, focus |

---

## Project structure

```text
app/
  page.tsx                Home page (public)
  (auth)/                 Sign-in and password reset, with the shared brand layout
  (app)/                  Signed-in pages: dashboard, patients, appointments, lab, admin, account
  api/backend/[...path]/  Pass-through to the backend (adds the access token, blocks auth routes)
  api/auth/refresh/       Token refresh endpoint
  icon.svg                Favicon (the SEMRMS logo)
  apple-icon.tsx          iOS home-screen icon, generated at build time
components/
  home/                   Home page sections
  reactbits/              Vendored React Bits components (see its README)
  patients/               Patient record tabs and forms
  shell.tsx               App frame: sidebar, top bar, breadcrumb
  ui.tsx                  Shared UI primitives
  logo.tsx                The SEMRMS logo mark
lib/
  env.ts                  Server-only backend URL
  session.ts              Cookie session and refresh (single-flight)
  auth-actions.ts         Server Actions: login, logout, password change and reset
  api/                    Fetch client and response envelope helpers
  permissions.ts          Permission names and navigation rules
proxy.ts                  Route guard and early token refresh
e2e/                      Playwright smoke tests
```

---

## Security notes

- Tokens live in httpOnly, SameSite=Lax cookies, which are also Secure in production. JavaScript never sees them.
- Refreshes are single-flight on the server and coordinated across browser tabs. This stops two tabs from reusing a refresh token, which would make the backend revoke the session.
- The pass-through checks the request's Origin, rejects malformed paths, and never forwards `auth/*` routes except `auth/me`. It never relays redirects from the backend.
- The backend URL must be HTTPS (except on `localhost`) and must not contain credentials.
- Every backend call has a 70-second timeout.
- A refresh that fails because the backend is down or slow keeps the session. Only a refresh token the backend rejects signs the user out.
- Each backend call carries the user's IP (`X-Forwarded-For`) and browser (`User-Agent`), so rate limits and the audit log apply per user. The IP is the right-most `X-Forwarded-For` entry, the one the hosting proxy adds, so deploy this app behind a proxy that sets that header (Vercel, Render and most hosts do).
- Changing a password signs the user out everywhere and clears their cookies on the server.
