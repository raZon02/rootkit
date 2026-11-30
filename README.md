# Academic Room Booking System

A full-stack **Academic Room Booking System** built with plain JavaScript (`Node.js` + `Express` + `PostgreSQL`/`Sequelize` on the backend; `React` `.jsx` + `Vite` + `Tailwind CSS` on the frontend). Students can browse rooms and request schedules for classrooms, labs, and seminar rooms, while staff and admins review (approve/reject) requests and manage rooms and users.

---

## 1. Project Overview & Requirements Checklist

### Core Functional Requirements
- [x] **Room Types & Inventory:** Support `CLASSROOM`, `LAB`, and `SEMINAR_ROOM` with name, room number, capacity, building/floor, equipment/amenities, and active/maintenance status. *(Phase 2)*
- [x] **Student Booking Requests:** Browse rooms, inspect already-booked slots for a chosen date, submit booking requests (`title`, `purpose`, `booking_date`, `start_time`, `end_time`), view own requests (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`), and cancel own `PENDING` requests. *(Phase 2–3)*
- [x] **Staff & Admin Approval Workflow:** Filterable queue (status, room type, date), approve (`APPROVED`) or reject (`REJECTED`) with a required `rejection_reason`, plus room CRUD/toggle *(Phase 2 room CRUD/toggle done; Phase 4 approval queue)*.
- [x] **Admin User Management:** View users and update roles (`STUDENT` / `STAFF` / `ADMIN`) and active status (`is_active`). *(Phase 1 foundation, Phase 5 UI/API)*
- [x] **Conflict & Race-Condition Safety:** Enforce `start_time < end_time`, reject past dates/times, prevent overlapping approved bookings (`RequestedStart < ExistingEnd AND RequestedEnd > ExistingStart`), and re-check overlaps inside a database transaction on approval while recording `reviewed_by`. *(Phase 3–4)*
- [x] **Authentication & RBAC Foundation:** `bcrypt` password hashing, short-lived JWT access token (`15m`) + `HttpOnly` refresh token (`7d`), `authenticate` & `authorize` middlewares, inactive user rejection, and privilege-escalation-safe registration (`role = 'STUDENT'`). *(Phase 1)*

### Non-Negotiable Stack Rules
- **Frontend:** React (`.jsx` ONLY — zero TypeScript), Vite, Tailwind CSS, `react-router-dom`, `axios`, `lucide-react`, `react-hot-toast`.
- **Backend:** Node.js + Express (`.js` ONLY — zero TypeScript), feature-based modular structure.
- **Database:** PostgreSQL hosted on Render (`DATABASE_URL` with SSL in production) via Sequelize ORM (plain JS).

---

## 2. Architecture Summary & Folder Trees

```text
+-------------------+       HTTPS / REST + Cookies       +-----------------------------+
|  React Frontend   | <--------------------------------> |  Express API (Node.js .js)  |
|  (Vite + JSX +    |   Authorization: Bearer <access>   |  - authMiddleware           |
|   Tailwind CSS)   |   HttpOnly Refresh Cookie          |  - roleMiddleware           |
+-------------------+                                    |  - Feature Modules          |
                                                         +--------------+--------------+
                                                                        |
                                                                 Sequelize ORM
                                                                  (SSL in prod)
                                                                        |
                                                         +--------------v--------------+
                                                         |   PostgreSQL (Render DB)    |
                                                         +-----------------------------+
```

### Planned Backend Structure (`/backend`)
```text
backend/
├── package.json
├── .env.example
└── src/
    ├── app.js
    ├── server.js
    ├── config/
    │   ├── database.js
    │   └── env.js
    ├── middlewares/
    │   ├── authMiddleware.js
    │   ├── roleMiddleware.js
    │   ├── securityMiddleware.js
    │   ├── rateLimitMiddleware.js
    │   └── errorMiddleware.js
    ├── utils/
    │   ├── ApiError.js
    │   └── jwt.js
    └── modules/
        ├── auth/
        │   ├── auth.controller.js
        │   ├── auth.routes.js
        │   ├── auth.service.js
        │   └── auth.validation.js
        ├── users/
        │   ├── user.model.js
        │   ├── user.controller.js
        │   ├── user.routes.js
        │   ├── user.service.js
        │   └── user.validation.js
        ├── rooms/
        │   ├── room.model.js
        │   ├── room.controller.js
        │   ├── room.routes.js
        │   ├── room.service.js
        │   └── room.validation.js
        ├── bookings/
        │   ├── booking.model.js
        │   ├── booking.controller.js
        │   ├── booking.routes.js
        │   ├── booking.service.js
        │   └── booking.validation.js
        ├── notifications/
        │   ├── notification.model.js
        │   ├── notification.controller.js
        │   ├── notification.routes.js
        │   └── notification.service.js
        └── policies/
            ├── policy.model.js
            ├── policy.controller.js
            ├── policy.routes.js
            └── policy.service.js
```

### Frontend Structure (`/frontend`)
```text
frontend/
├── package.json
├── .env.example
├── index.html
├── vite.config.js
├── tailwind.config.js
├── postcss.config.js
└── src/
    ├── main.jsx
    ├── App.jsx
    ├── index.css
    ├── api/
    │   └── axios.js
    ├── utils/
    │   └── icsExport.js
    ├── context/
    │   └── AuthContext.jsx
    ├── components/
    │   ├── AuthSplitShell.jsx
    │   ├── BookingVisuals.jsx
    │   ├── ConfirmDialog.jsx
    │   ├── ProtectedRoute.jsx
    │   ├── StatusBadge.jsx
    │   ├── DashboardLayout.jsx
    │   ├── RoomFormModal.jsx
    │   └── BookingRequestModal.jsx
    └── pages/
        ├── LoginPage.jsx
        ├── RegisterPage.jsx
        ├── OverviewPage.jsx
        ├── RoomsPage.jsx
        ├── SchedulePage.jsx
        ├── MyBookingsPage.jsx
        ├── ApprovalQueuePage.jsx
        ├── AnalyticsPage.jsx
        ├── UsersPage.jsx
        └── UnauthorizedPage.jsx
```

---

## 3. PostgreSQL Database Schema & Relationships

### `users` (Phase 1)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY, DEFAULT gen_random_uuid()` | User identifier |
| `name` | `VARCHAR(120)` | `NOT NULL` | Full name |
| `email` | `VARCHAR(160)` | `NOT NULL, UNIQUE` | Lowercased academic email |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | `bcrypt` hash (never returned in API) |
| `role` | `ENUM('STUDENT','STAFF','ADMIN')` | `NOT NULL, DEFAULT 'STUDENT'` | Public signup forced to `STUDENT` |
| `student_or_staff_id` | `VARCHAR(60)` | `NOT NULL, UNIQUE` | University ID |
| `is_active` | `BOOLEAN` | `NOT NULL, DEFAULT true` | Inactive users blocked with `401` |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Managed timestamps |

### `rooms` (Phase 2)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Room identifier |
| `name` | `VARCHAR(120)` | `NOT NULL` | Display name |
| `room_number` | `VARCHAR(40)` | `NOT NULL, UNIQUE` | Unique room code (e.g., `CS-302`) |
| `type` | `ENUM('CLASSROOM','LAB','SEMINAR_ROOM')` | `NOT NULL` | Room category |
| `capacity` | `INTEGER` | `NOT NULL` | Seat count (`>= 1`) |
| `building` | `VARCHAR(100)` | `NOT NULL` | Building name |
| `floor` | `VARCHAR(40)` | `NOT NULL` | Floor label |
| `amenities` | `JSONB` | `NOT NULL, DEFAULT []` | Equipment / amenities list |
| `status` | `ENUM('ACTIVE','MAINTENANCE')` | `NOT NULL, DEFAULT 'ACTIVE'` | Availability status |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Managed timestamps |

### `bookings` (Phase 3 — Approval fields used in Phase 4)
| Column | Type | Constraints | Notes |
|---|---|---|---|
| `id` | `UUID` | `PRIMARY KEY` | Booking identifier |
| `user_id` | `UUID` | `NOT NULL, FK -> users.id` | Requesting user |
| `room_id` | `UUID` | `NOT NULL, FK -> rooms.id` | Requested room |
| `title` | `VARCHAR(160)` | `NOT NULL` | Session / event title |
| `purpose` | `TEXT` | `NOT NULL` | Academic purpose |
| `booking_date` | `DATE` | `NOT NULL` | Requested date (`YYYY-MM-DD`) |
| `start_time` | `TIME` | `NOT NULL` | Slot start time (`HH:MM:SS`) |
| `end_time` | `TIME` | `NOT NULL` | Slot end time (`HH:MM:SS`) |
| `status` | `ENUM('PENDING','APPROVED','REJECTED','CANCELLED')` | `NOT NULL, DEFAULT 'PENDING'` | Request lifecycle status |
| `rejection_reason` | `TEXT` | `NULL` | Populated on rejection (Phase 4) |
| `reviewed_by` | `UUID` | `NULL, FK -> users.id` | Staff/Admin reviewer (Phase 4) |
| `reviewed_at` | `TIMESTAMPTZ` | `NULL` | Review timestamp (Phase 4) |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL` | Managed timestamps |

### Relationships
- `users (1) ---> (N) bookings` (via `user_id` as requester)
- `users (1) ---> (N) bookings` (via `reviewed_by` as staff/admin reviewer)
- `rooms (1) ---> (N) bookings` (via `room_id`)

---

## 4. Auth & RBAC Matrix

### Token & Cookie Handling
- **Access Token:** JWT signed with `JWT_ACCESS_SECRET` (`15m` expiry), sent in JSON response and stored in React memory (`AuthContext`), attached via `Authorization: Bearer <token>`.
- **Refresh Token:** JWT signed with `JWT_REFRESH_SECRET` (`7d` expiry), stored in an `HttpOnly` cookie (`refreshToken`) with `SameSite=Lax` in development and `SameSite=None; Secure` when `COOKIE_SECURE=true` / cross-origin HTTPS production.
- **Privilege Escalation Guard:** `POST /api/auth/register` always assigns `role = 'STUDENT'` regardless of request body.
- **Fresh DB Check:** `authenticate` verifies the JWT, queries PostgreSQL for the user (`id`, `name`, `email`, `role`, `is_active`, `student_or_staff_id`), and rejects missing or `is_active === false` accounts with `401 Unauthorized`.

### Endpoint Permissions Matrix
| Endpoint | Method | Auth Required | Allowed Roles | Notes |
|---|---|---|---|---|
| `/api/health` | `GET` | No | Public | Service health check |
| `/api/auth/register` | `POST` | No | Public | Forces `role = 'STUDENT'` |
| `/api/auth/login` | `POST` | No | Public | Returns access token + sets refresh cookie |
| `/api/auth/refresh` | `POST` | Cookie | Public (cookie) | Validates refresh cookie + active user |
| `/api/auth/logout` | `POST` | No | Public | Clears refresh cookie |
| `/api/auth/me` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Returns fresh `req.user` |
| `/api/users` | `GET` | Yes | `ADMIN` | Lists users with optional filters (no `password_hash`) |
| `/api/users/:id` | `PATCH` | Yes | `ADMIN` | Update user `role` & `is_active` (blocks self-demotion/deactivation) |
| `/api/rooms` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Browse & filter (`type`, `search`, `minCapacity`, `status`, `date`+`startTime`+`endTime`) |
| `/api/rooms/:id` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Get single room details |
| `/api/rooms/:id/availability` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Approved slots for `?date=YYYY-MM-DD` |
| `/api/rooms` | `POST` | Yes | `STAFF`, `ADMIN` | Create room (`403` for `STUDENT`) |
| `/api/rooms/:id` | `PATCH` | Yes | `STAFF`, `ADMIN` | Update room (`403` for `STUDENT`) |
| `/api/rooms/:id/toggle-status` | `PATCH` | Yes | `STAFF`, `ADMIN` | Flip `ACTIVE` <-> `MAINTENANCE` |
| `/api/rooms/:id` | `DELETE` | Yes | `STAFF`, `ADMIN` | Delete room (`403` for `STUDENT`) |
| `/api/bookings/schedule` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Daily/weekly confirmed (`APPROVED`) room schedule |
| `/api/bookings` | `POST` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Create single/weekly booking request (`PENDING`, policy + overlap-checked, returns `alternatives` on `409`) |
| `/api/bookings/alternatives` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Find up to 3 free alternative rooms for `?roomId=&date=&startTime=&endTime=` |
| `/api/bookings/my-requests` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Own requests only (optional `?status=`) |
| `/api/bookings/:id/cancel` | `PATCH` | Yes | Owner (`PENDING` only) | Cancel own pending request (`403` non-owner, `400` non-pending) |
| `/api/bookings` | `GET` | Yes | `STAFF`, `ADMIN` | View all requests (`?status=`, `?roomType=`, `?date=`, `?search=`) |
| `/api/bookings/analytics` | `GET` | Yes | `STAFF`, `ADMIN` | Utilization summary, top rooms, room types & peak hours |
| `/api/bookings/export.csv` | `GET` | Yes | `STAFF`, `ADMIN` | Formula-safe CSV export of filtered booking requests |
| `/api/bookings/:id/review` | `PATCH` | Yes | `STAFF`, `ADMIN` | Approve/Reject inside transaction with overlap re-check & `reviewed_by` |
| `/api/notifications` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | List user notifications & `unreadCount` |
| `/api/notifications/:id/read` | `PATCH` | Yes | Owner | Mark notification read |
| `/api/notifications/read-all` | `PATCH` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Mark all user notifications read |
| `/api/policies` | `GET` | Yes | `STUDENT`, `STAFF`, `ADMIN` | Read active campus booking policies |
| `/api/policies` | `PATCH` | Yes | `ADMIN` | Update `max_pending_per_user`, `max_duration_minutes`, `max_advance_days` |

---

## 5. Environment Variables & Render Deployment Guide

### Backend (`/backend/.env.example`)
```env
NODE_ENV=development
PORT=5000
DATABASE_URL=postgresql://user:password@localhost:5432/academic_room_booking
DB_SSL=false
JWT_ACCESS_SECRET=replace_with_long_random_access_secret
JWT_REFRESH_SECRET=replace_with_long_random_refresh_secret
JWT_ACCESS_EXPIRES_IN=15m
JWT_REFRESH_EXPIRES_IN=7d
CLIENT_ORIGIN=http://localhost:5173
COOKIE_SECURE=false
COOKIE_SAME_SITE=lax
AUTH_RATE_LIMIT_WINDOW_MS=900000
AUTH_RATE_LIMIT_MAX=30
```

### Frontend (`/frontend/.env.example`)
```env
VITE_API_URL=http://localhost:5000/api
```

### Render Deployment Guide (Summary)
A `render.yaml` Blueprint is included at the repository root along with `frontend/public/_redirects` for React Router SPA rewrites:
1. **PostgreSQL:** Create a Render PostgreSQL instance and copy the Internal/External `DATABASE_URL`. Set `DB_SSL=true` in production.
2. **Backend Web Service:** Root directory `backend`, Build command `npm install`, Start command `npm start`. Configure all backend env vars with `NODE_ENV=production`, `DB_SSL=true`, `COOKIE_SECURE=true`, `COOKIE_SAME_SITE=none` (if frontend is on another domain), strong >=32-char `JWT_ACCESS_SECRET` & `JWT_REFRESH_SECRET` (validated on startup), and `CLIENT_ORIGIN=https://<your-frontend>.onrender.com`.
3. **Frontend Static Site:** Root directory `frontend`, Build command `npm install && npm run build`, Publish directory `dist`. Set `VITE_API_URL=https://<your-backend>.onrender.com/api` and add a rewrite rule `/* -> /index.html` for React Router.

---

## 6. Phase-by-Phase Progress & Test Results

| Phase | Scope | Status | Test Results Summary |
|---|---|---|---|
| **Phase 1** | Setup, README, Auth, Users, RBAC, Login/Register, AuthContext, ProtectedRoute, DashboardLayout | `[x]` Complete | Backend `node --test`: 9/9 subtests passed (`phase1.auth-rbac.test.js`); Frontend `vite build`: passed; Zero `.ts`/`.tsx` files verified |
| **Phase 2** | `rooms` module (CRUD, filters, `STAFF`/`ADMIN` guard) & Browse Rooms / Modal UI | `[x]` Complete | Backend `node --test`: 7/7 subtests passed (`phase2.rooms.test.js`); Frontend `vite build`: passed; Zero `.ts`/`.tsx` files verified |
| **Phase 3** | Student `bookings` engine, overlap validation, & My Bookings UI | `[x]` Complete | Backend `node --test`: 6/6 subtests passed (`phase3.bookings.test.js`); Frontend `vite build`: passed; Zero `.ts`/`.tsx` files verified |
| **Phase 4** | Staff/Admin Approval Queue, transactional overlap re-check, `reviewed_by`, & UI sync | `[x]` Complete | Backend `node --test`: 6/6 subtests passed (`phase4.approvals.test.js`); Frontend `vite build`: passed; Zero `.ts`/`.tsx` files verified |
| **Phase 5** | Admin user management, daily/weekly schedule view, security hardening, Render setup, E2E | `[x]` Complete | Backend `node --test`: 5/5 subtests passed (`phase5.users-schedule-security.test.js`), 38/38 total test items passed; Frontend `vite build`: passed (7.41s); Zero `.ts`/`.tsx` files verified |

### Phase 1 Verification Log
- `GET /api/health` -> `200 OK`
- `POST /api/auth/register` -> Forces `role = 'STUDENT'` (ignores `role: 'ADMIN'`), hashes password with `bcrypt`, omits `password_hash`, sets `HttpOnly` `refreshToken` cookie, rejects duplicate email (`409`) & invalid payloads (`400`)
- `POST /api/auth/login` -> Rejects bad password (`401`), issues access token & `HttpOnly` refresh cookie (`200`)
- `POST /api/auth/refresh` -> Rejects missing/tampered cookies (`401`), rotates refresh cookie & issues access token (`200`)
- `GET /api/auth/me` (`authenticate` middleware) -> Rejects missing, malformed, and expired tokens (`401`), rejects inactive users (`401`, `"Account is inactive or not found"`), attaches fresh user (`200`)
- `GET /api/users` (`authorize('ADMIN')` middleware) -> Returns `403 Forbidden` for `STUDENT` and `STAFF`, `200 OK` for `ADMIN` with `password_hash` excluded
- `POST /api/auth/logout` -> Clears `refreshToken` cookie (`200 OK`)
- `frontend` production build (`vite build`) -> Built cleanly with zero TypeScript files (`.js`/`.jsx` only)
- Note: Phase 1 & Phase 2 API tests executed against in-memory Sequelize-compatible model doubles via an in-process Express test client because no local PostgreSQL server or Render `DATABASE_URL` is configured in this environment yet; live PostgreSQL connectivity (`sequelize.authenticate()` / `sync()`) will be verified once `DATABASE_URL` is provided in `backend/.env`.

### Phase 2 Verification Log
- `GET /api/rooms` -> Rejects unauthenticated (`401`); allows `STUDENT`, `STAFF`, `ADMIN` (`200`), accurately filters by `type`, `minCapacity`, `status`, and case-insensitive `search` across `name`, `room_number`, and `building`
- `POST /api/rooms` -> Allows `STAFF` & `ADMIN` to create `CLASSROOM`, `LAB`, and `SEMINAR_ROOM` (`201`), normalizes `amenities`, enforces field validation (`400`) & unique `room_number` (`409`), blocks `STUDENT` (`403`)
- `GET /api/rooms/:id` & `/api/rooms/:id/availability?date=YYYY-MM-DD` -> Validates date format (`400`), returns room & `bookedSlots` (`200`), returns `404` for missing room
- `PATCH /api/rooms/:id`, `PATCH /api/rooms/:id/toggle-status`, `DELETE /api/rooms/:id` -> Allows `STAFF`/`ADMIN` updates, `ACTIVE` <-> `MAINTENANCE` toggle, and deletion (`200`); blocks `STUDENT` (`403`)
- `frontend` production build (`vite build`) -> Built cleanly with `RoomsPage.jsx`, `RoomFormModal.jsx`, `BookingRequestModal.jsx`, and updated `OverviewPage.jsx` (`dist/` in 5.27s) with zero TypeScript files

### Phase 3 Verification Log
- `bookings` Sequelize model & associations (`backend/src/modules/bookings/booking.model.js`) -> Defined `bookings` table (`PENDING`, `APPROVED`, `REJECTED`, `CANCELLED`) linked to `users` (`user_id`, `reviewed_by`) and `rooms` (`room_id`).
- `POST /api/bookings` -> Validates UUID `room_id`, calendar `YYYY-MM-DD` date, `HH:MM`/`HH:MM:SS` times, `start_time < end_time`, rejects past dates/times (`400`), rejects `MAINTENANCE` rooms (`400`), checks overlaps against `APPROVED` bookings (`RequestedStart < ExistingEnd AND RequestedEnd > ExistingStart`, returning `409`), and creates `PENDING` requests (`201`).
- `GET /api/bookings/my-requests` -> Returns only the authenticated caller's requests with room summary and optional `?status=` filtering (`200`).
- `PATCH /api/bookings/:id/cancel` -> Allows the owner to cancel a `PENDING` request (`200`), rejects non-owners (`403`), and rejects non-pending bookings (`400`).
- `GET /api/rooms/:id/availability?date=YYYY-MM-DD` -> Wired `Booking` model into `createApp()` so approved bookings populate `bookedSlots`.
- Frontend (`MyBookingsPage.jsx`, `BookingRequestModal.jsx`, `OverviewPage.jsx`, `App.jsx`) -> Added My Bookings page with status tabs, rejection reason display, pending cancellation, and live student KPI counts on Overview.

### Phase 4 Verification Log
- `GET /api/bookings` -> Restricted to `STAFF` and `ADMIN` (`403` for `STUDENT`, `401` unauthenticated); returns booking requests with `room`, `requester`, and `reviewer` summaries (never `password_hash`) and supports `?status=`, `?roomType=`, `?date=`, `?roomId=`, and `?search=` filtering.
- `PATCH /api/bookings/:id/review` -> Restricted to `STAFF` and `ADMIN` (`403` for `STUDENT`); validates `APPROVED` / `REJECTED` decision (`400`), requires `rejection_reason` (>= 3 chars) when rejecting (`400`), runs inside a database transaction (`transaction` + row lock when supported), verifies room is `ACTIVE` (`400`), re-checks overlapping `APPROVED` bookings (`409 Conflict`), and records `reviewed_by` + `reviewed_at` (`200`).
- Frontend (`ApprovalQueuePage.jsx`, `DashboardLayout.jsx`, `OverviewPage.jsx`, `App.jsx`) -> Added filterable Approval Queue UI with conflict badges, Approve/Reject modal workflow, live sidebar pending badge sync, and live staff/admin Overview KPI counts.
- Tests (`backend/tests/phase4.approvals.test.js`) -> 6/6 subtests passed covering RBAC, queue filters, rejection reason validation, transactional overlap protection, student status/reason sync, and maintenance-room guard.

### Phase 5 Verification Log
- `GET /api/users` & `PATCH /api/users/:id` -> Restricted to `ADMIN` (`401` unauthenticated, `403` for `STUDENT`/`STAFF`), supports `?role=`, `?is_active=`, and `?search=` filtering, validates `role` (`STUDENT`/`STAFF`/`ADMIN`) and `is_active` (`boolean`), blocks admin self-demotion and self-deactivation (`400`), excludes `password_hash`, and enforces immediate `401` for deactivated accounts.
- `GET /api/bookings/schedule` -> Available to `STUDENT`, `STAFF`, and `ADMIN` (`401` unauthenticated); returns `APPROVED` reservations for a daily or weekly `[startDate, endDate]` range (max 31 days) with optional `roomId` and `roomType` filters and no requester PII.
- Security Hardening -> Added `securityHeaders` (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`, `Content-Security-Policy`, production `HSTS`), disabled `X-Powered-By`, enabled `trust proxy` in production, bounded JSON body limit (`100kb`), added sliding-window auth rate limiting on `/api/auth/login` and `/api/auth/register` (`429`), and added `validateProductionEnv()` checks in `server.js`.
- Frontend (`UsersPage.jsx`, `SchedulePage.jsx`, `DashboardLayout.jsx`, `OverviewPage.jsx`, `App.jsx`) -> Replaced `PlaceholderPage.jsx` with `UsersPage.jsx`, added Daily & Weekly `SchedulePage.jsx` with slot booking integration, and wired sidebar navigation and overview links.
- Render Deployment & E2E -> Added `render.yaml` Blueprint and `frontend/public/_redirects`; all 38 test items across `phase1`–`phase5` (`node --test`) and `vite build` passed with zero TypeScript files.

### Extended Features Verification Log (Implementation Complete; Pending Local Node Execution)
1. **Free Time-Window Room Search (`GET /api/rooms?date=&startTime=&endTime=`)**: Validates calendar date and time range, restricts to `ACTIVE` rooms, excludes rooms with overlapping `APPROVED` bookings, and pre-fills matching slots from [RoomsPage.jsx](file:///Users/razonsapple/ROOTKIT/frontend/src/pages/RoomsPage.jsx).
2. **Smart Alternative Room Suggestions (`GET /api/bookings/alternatives` & `409` metadata)**: Suggests up to 3 free `ACTIVE` rooms prioritizing matching room type and capacity in [BookingRequestModal.jsx](file:///Users/razonsapple/ROOTKIT/frontend/src/components/BookingRequestModal.jsx) (one-click switch) and [ApprovalQueuePage.jsx](file:///Users/razonsapple/ROOTKIT/frontend/src/pages/ApprovalQueuePage.jsx).
3. **Recurring Weekly Bookings (`recurrence_type: 'WEEKLY'`, 2–12 weeks)**: Pre-checks all weekly dates for overlaps/policy limits and creates grouped series records (`recurrence_group_id`, `recurrence_index`, `recurrence_total`).
4. **`.ics` Calendar Export & In-App Notifications (`/api/notifications`)**: Client-side RFC 5545 `.ics` download on approved bookings ([icsExport.js](file:///Users/razonsapple/ROOTKIT/frontend/src/utils/icsExport.js)) plus header notification bell & read state in [DashboardLayout.jsx](file:///Users/razonsapple/ROOTKIT/frontend/src/components/DashboardLayout.jsx).
5. **Booking Policies & Equipment Requests (`/api/policies`, `requested_equipment`)**: Enforces `max_pending_per_user`, `max_duration_minutes`, and `max_advance_days`, supports equipment selection presets, and provides an Admin policy editor modal.
6. **Room Utilization Analytics & CSV Export (`/api/bookings/analytics`, `/api/bookings/export.csv`)**: Staff/Admin [AnalyticsPage.jsx](file:///Users/razonsapple/ROOTKIT/frontend/src/pages/AnalyticsPage.jsx) with peak hours chart, space type breakdown, top rooms table, and formula-safe CSV export.
- Tests (`backend/tests/phase5.features.test.js`) -> Added 6 test groups covering all 6 features.
