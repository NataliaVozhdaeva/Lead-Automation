# Lead Automation

A React single-page app that connects **customers** with **partners** (service providers).

- A customer describes the service they need (what, where, when, budget).
- AI picks the top 3 matching partners for the request.
- Partners accept or decline incoming requests; an accepted request opens a chat (a "deal") between both sides.
- A partner can cancel a booking, or propose to move it, extend it, or both. The change applies only after the customer accepts.
- Partners publish a public profile (shareable via QR code), a price list and a working schedule; customers book time slots directly.

The frontend currently runs against a **mock backend** (data lives in the browser). A real backend (Laravel) is planned; the frontend is already prepared for it, see [Connecting the real backend](#connecting-the-real-backend).

## Tech stack

- React 19, React Router 8, Vite 8
- `react-day-picker` (calendars), `qrcode.react` (QR codes)
- ESLint 10
- No TypeScript, no test framework, no state library (React context only)

## Quick start

Requirements: Node.js 20+ and npm.

```bash
git clone <repo-url>
cd lead-automation
npm install
npm run dev
```

Open the URL printed by Vite (usually http://localhost:5173). The app works out of the box in mock mode, with one exception: AI matching needs an API key (see below).

Other scripts:

| Command | What it does |
| --- | --- |
| `npm run dev` | Dev server with HMR |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run lint` | Run ESLint |

## Environment variables

Vite only exposes variables prefixed with `VITE_`. There are two env files:

| File | Committed? | Purpose |
| --- | --- | --- |
| `.env` | yes | Non-secret settings shared by everyone: `VITE_API_MODE`, `VITE_API_BASE_URL` |
| `.env.local` | **no** (git-ignored) | Your personal keys. Never commit this file and never put secrets in `.env` |

Create `.env.local` in the project root:

```bash
VITE_GEMINI_API_KEY=your-key-here
VITE_GEMINI_MODEL=gemini-3.5-flash
```

All variables:

| Variable | Required | Description |
| --- | --- | --- |
| `VITE_API_MODE` | no | `real` switches every API to the real backend. Anything else (or unset) means mock mode |
| `VITE_API_BASE_URL` | no | Base URL of the real backend, defaults to `/api`. Used only in `real` mode |
| `VITE_GEMINI_API_KEY` | for AI matching | Google Gemini API key |
| `VITE_GEMINI_MODEL` | no | Gemini model name, defaults to `gemini-3.5-flash` |

Restart the dev server after changing any env file.

> **Security note:** anything with the `VITE_` prefix is bundled into the frontend and visible to every visitor in DevTools. Keys in `.env.local` are acceptable only for local development and the free-tier prototype. Do not deploy a build that contains real keys. See "Moving AI matching to the backend" below.

## Enabling AI matching

AI matching uses the Google Gemini API directly from the browser.

1. Get a free API key in [Google AI Studio](https://aistudio.google.com/apikey).
2. Put it into `.env.local` as `VITE_GEMINI_API_KEY=...`.
3. Restart `npm run dev`.

Without a key the app still works, but a new customer request is saved with no matches and shows an error saying that AI is not configured. The free tier has rate limits: on HTTP 429 the user sees "AI rate limit reached, try again in a minute".

How it works (`src/api/geminiApi.js`, `src/api/matching.js`):

1. `findMatches(request, partners)` builds a prompt with the request and a compact JSON list of all partners (industry, activities, locations, services).
2. Gemini is called in JSON mode with temperature 0 and returns `isValid`, `problem` and a `score` (0-100) with a short `reason` for each partner.
3. If the request is meaningless or illegal (`isValid: false`), it is rejected with a 422 error and not saved.
4. Scores are post-processed in code: partners below `MIN_SCORE` (40) are dropped, partners more expensive than the budget get a penalty, and partners more than `MAX_OVER_BUDGET` (10%) over budget are dropped. Budget comparison only happens when both sides use the same currency.
5. The top `TOP_COUNT` (3) are returned, sorted by budget fit first, then by score.

Tuning constants live at the top of `src/api/matching.js`; the prompt is in `buildPrompt`.

## Mock backend

"Mocks" are fake implementations of the backend API that run entirely in the browser. They let the whole frontend be developed and demoed without a server.

### How it works

- Every API area has **three files** with an identical interface:

  | Area | Switch (what the UI imports) | Mock | Real |
  | --- | --- | --- | --- |
  | Auth, profile, services | `authApi.js` | `mockAuthApi.js` | `realAuthApi.js` |
  | Customer requests and matches | `requestsApi.js` | `mockRequestsApi.js` | `realRequestsApi.js` |
  | Bookings, availability | `bookingsApi.js` | `mockBookingsApi.js` | `realBookingsApi.js` |
  | Chats and deals | `chatApi.js` | `mockChatApi.js` | `realChatApi.js` |

  The switch file picks the implementation with `import.meta.env.VITE_API_MODE !== 'real'`. UI code only ever imports the switch file (e.g. `authApi`), never the mock or real file directly.
- The mock "database" is `localStorage`. Keys: `mockDb_users`, `mockDb_requests`, `mockDb_bookings`, `mockDb_chats`.
- The current session is stored in `sessionStorage` (`mockDb_session`), so each browser tab has its own login. Open two tabs to be a customer and a partner at the same time on the same data.
- Mock calls wait ~400 ms to imitate network latency.
- Mock errors use the shared `ApiError` class (`src/api/apiError.js`) with `status` and an optional `field` (used to highlight the invalid form field). The real API wrapper throws the same class, so the UI does not care where an error came from.
- In mock mode, `authApi.js` seeds test users on startup: partners (`MOCK_PARTNERS`, with different industries for testing matching) and customers (`MOCK_CUSTOMERS`).
- `src/api/migratePartners.js` is a one-off migration of old localStorage data (the `provider` to `partner` rename). It is safe to delete together with its call in `authApi.js` once nobody has old data.

### Test accounts

All seeded accounts use the password `password123`.

| Email | Role |
| --- | --- |
| `anna.customer@example.com` | customer |
| `david.customer@example.com` | customer |
| `liam.web@example.com`, `sofia.mobile@example.com`, `noah.devops@example.com`, ... | partner (software development) |
| `olivia.garden@example.com` | partner (gardening) |
| `jack.build@example.com` | partner (construction) |

The full list is in `src/api/mockPartners.js`.

### Resetting mock data

Open DevTools, then Application, then Local Storage / Session Storage, and delete the `mockDb_*` keys (or run `localStorage.clear(); sessionStorage.clear()` in the console) and reload. Seed users are re-created automatically.

## Connecting the real backend

The frontend is written against a REST contract that the real backend should implement. Each `real*Api.js` file already contains the calls; they are untested against a live server, so expect small adjustments.

### Steps

1. Set in `.env`:
   ```bash
   VITE_API_MODE=real
   VITE_API_BASE_URL=https://your-backend.example.com/api
   ```
   If the backend is on another origin, configure CORS (with credentials) on the backend, or add a dev proxy in `vite.config.js`.
2. Make sure the backend implements the endpoints below with the same request and response shapes as the mocks. **The mock files are the source of truth for payloads**: open `mock*Api.js` next to `real*Api.js` and compare.
3. Implement auth. `realAuthApi.js` uses `credentials: 'include'` (cookie-based sessions). The comment there assumes Laravel Sanctum SPA auth, which requires calling `GET /sanctum/csrf-cookie` before login/register. Add that call if you use Sanctum. For token auth, change the `request()` helper in `realAuthApi.js`; all other real APIs reuse it.
4. Return errors in the Laravel format `{ message, errors: { field: [message] } }` with proper HTTP statuses (401, 404, 409, 422). The UI relies on the `status` and `field` of `ApiError`.
5. Move the logic that the mocks implement on the client to the server (see the next section).
6. Remove the mock-only code when it is no longer needed: `mock*.js`, `migratePartners.js`, and the seeding in `authApi.js`.

### Endpoints expected by the frontend

Auth and profile (`realAuthApi.js`):

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/auth/register` | Register customer or partner |
| POST | `/auth/login` | Log in |
| POST | `/auth/logout` | Log out |
| GET | `/auth/me` | Current user |
| PATCH | `/auth/profile` | Update profile or currency |
| PUT | `/auth/services` | Replace partner's price list |
| GET | `/users/:id` | Public profile (used by `/profile/:id` and `/scan/:id`) |

Requests (`realRequestsApi.js`):

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/requests` | Create a request; the server runs matching and returns it with `matches` |
| GET | `/requests` | Current customer's requests |
| GET | `/requests/incoming` | Requests where the current partner is in the top matches |
| PUT | `/requests/:id/response` | Partner answers `accepted` or `declined` |
| DELETE | `/requests/:id` | Delete a request |

Bookings (`realBookingsApi.js`):

| Method | Path | Purpose |
| --- | --- | --- |
| GET | `/partners/:id/slots?date&duration[&exclude]` | Free slots for a day; `exclude` is a booking id to ignore (used when rescheduling it) |
| GET | `/partners/:id/booking-options` | Settings needed to render the booking page |
| POST | `/bookings` | Create a booking |
| GET | `/bookings` | Current user's bookings |
| PUT | `/bookings/:id/cancel` | Cancel a booking |
| POST | `/bookings/:id/proposal` | Partner proposes to move and/or extend a booking (`date`, `start`, `extendBy`, `message`) |
| PUT | `/bookings/:id/proposal` | Customer accepts or declines the proposal (`accepted`) |
| GET, PUT, PATCH | `/partners/me/availability` | Read, replace weekly hours, change settings |
| POST, DELETE | `/partners/me/blocked-ranges[/:id]` | Block a time range inside one day |
| POST, DELETE | `/partners/me/blocked-periods[/:id]` | Block a period of days (time off) |

Chats (`realChatApi.js`):

| Method | Path | Purpose |
| --- | --- | --- |
| POST | `/chats` | Get or create the chat for a request and partner |
| GET | `/chats/:id` | Chat with messages |
| POST | `/chats/:id/messages` | Send a message |
| PUT | `/chats/:id/work-confirmation` | Confirm the start of work (work starts when both sides confirm) |

### What must move from the frontend to the backend

In mock mode some logic runs in the browser only because there is no server. With a real backend it belongs there:

- **AI matching.** `mockRequestsApi.createRequest` calls `findMatches` on the client. The real backend should do this on the server when `POST /requests` is received, so the Gemini key is never shipped to the browser. After that, delete `src/api/matching.js` and `src/api/geminiApi.js` from the frontend, and remove the `VITE_GEMINI_*` variables. The matching rules (prompt, thresholds, budget penalty) in `matching.js` are the specification to port.
- **Availability and slot calculation, conflict checks, deadline checks.** Shared helpers are in `src/utils/availability.js` and `src/utils/schedule.js`. The server must enforce these rules itself (double bookings, blocked periods that already contain bookings, change deadline) and not trust the client.
- **Password handling and sessions.** The mock stores plain-text passwords in localStorage. It is for tests only.
- **Ratings.** `getMockRating` in `mockRequestsApi.js` generates fake ratings; replace it with real data.

## Project structure

```
src/
  api/          API layer: switch files, mock*Api.js, real*Api.js, matching, Gemini, geo
  components/   Reusable UI pieces (button, input, modal, slot calendar, price list, ...)
  context/      authContext.jsx: current user, auth actions, detected currency
  pages/        One file per route
  styles/       Global CSS, CSS variables, per-page and per-component CSS
  utils/        Pure helpers: availability, schedule, currency, industries
  App.jsx       Routes
  main.jsx      Entry point
```

Routes:

| Path | Page |
| --- | --- |
| `/` | Home / login / registration |
| `/requests` | Customer: create requests and see matches. Partner: incoming requests |
| `/chat/:id` | Chat for a deal |
| `/profile` | Own profile and services |
| `/profile/:id` | Public profile of a partner |
| `/scan/:id` | Landing page opened from a partner's QR code |
| `/book/:id` | Booking page for a partner |
| `/bookings` | Customer's bookings |
| `/schedule` | Partner's working hours, breaks, time off and bookings |
| `/help` | Help page |
| `/templates` | Disabled: the route and nav link are commented out in `App.jsx` and `nav.jsx` |

## Conventions

- Component and page files are lowercase camelCase (`slotCalendar.jsx`); each style file is imported by its page or component.
- UI code talks to the backend only through the switch files in `src/api/`. When you add or change an endpoint, update the mock **and** the real file together so their interfaces stay identical.
- Users have the role `customer` or `partner` (the old name `provider` was renamed).
- The commit history uses conventional prefixes (`feat:`, `fix:`).

## Known limitations

- The mock backend is single-browser: data is not shared between devices.
- Real-backend API files were written ahead of the backend and have not been tested against it.
- The Gemini key is used from the browser (prototype only, see above).
- `.env` is tracked by git even though it is listed in `.gitignore`. Keep only non-secret values there.
