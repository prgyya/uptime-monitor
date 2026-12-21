# Uptime Monitor

A full-stack uptime monitoring application built with the MERN stack. Users register, add websites or APIs to watch, and see current status, response times and check history on a dashboard.

## Problem Statement

Teams need to know quickly when a website or API goes down. Uptime Monitor checks each registered URL on a schedule, records the result, and shows the current status, uptime percentage and response-time history in one place.

## Features

### Authentication
- User registration and login
- JWT-based authentication
- Password hashing with bcryptjs
- Protected service routes, with every query scoped to the logged-in user

### Service Management
- Add a service with a name, URL and check interval (1, 5, 10, 15, 30 or 60 minutes)
- Edit, pause, resume and delete services from the dashboard
- Trigger an immediate check with "Check now"

### Monitoring
- A cron job (`node-cron`) runs every minute and checks services whose interval has elapsed
- Records UP or DOWN, HTTP status code, response time, timestamp and error message
- Treats 4xx and 5xx responses as DOWN, and timeouts or unreachable hosts as DOWN with the error recorded
- 10-second timeout per check; due checks run in batches of at most 10
- Redirect following is disabled
- SSRF protection: the hostname is resolved, private, loopback and reserved addresses are rejected, and the connection is pinned to the validated IP address to guard against DNS rebinding
- Old check results are deleted automatically after 30 days (MongoDB TTL index)

### Dashboard
- Status cards (UP, DOWN, PAUSED, PENDING) that refresh every 30 seconds
- Service detail page with uptime percentage, average response time and check count for the last 24 hours
- Response-time chart for the last 50 checks
- Paginated check history with an UP/DOWN filter
- Loading guards on add/edit, pause/resume and delete actions to prevent duplicate requests

## Technologies Used

| Category | Technologies |
|---|---|
| Frontend | React, Vite, React Router, Recharts |
| Backend | Node.js, Express.js |
| Database | MongoDB, Mongoose |
| Authentication | JWT, bcryptjs |
| HTTP checks | Axios, ipaddr.js |
| Scheduling | node-cron |
| Validation | express-validator |
| Testing | Jest, Supertest |

## Architecture

```text
React (Vite)  --/api-->  Express API  -->  MongoDB
                              ^
                   node-cron job (every minute)
                   finds due services, checks them, saves results
```

1. The user logs in and receives a JWT, which the React app sends with every request.
2. The user adds a service. The server validates the name, URL (http or https only) and interval.
3. Every minute the cron job loads active services, picks the ones whose interval has elapsed, checks them and saves a `CheckResult`. It also updates the service's last status.
4. The dashboard reads services, statistics and history through authenticated API routes.

### Data models
- **User:** name, email (unique), hashed password (`select: false`)
- **Service:** owner, name, URL, interval, active flag, last status, last checked time, last response time
- **CheckResult:** service, up/down, status code, response time, error, checked time (indexed by service and time, with a 30-day TTL)

## Project Structure

```text
uptime-monitor/
|-- client/
|   |-- src/
|       |-- pages/          (AuthPage, Dashboard, ServiceDetail)
|       |-- api.js          (axios instance, token handling)
|       |-- AuthContext.jsx
|       |-- App.jsx
|       |-- main.jsx
|-- server/
|   |-- src/
|   |   |-- config/         (database connection)
|   |   |-- controllers/
|   |   |-- jobs/           (checker and cron scheduler)
|   |   |-- middleware/     (auth, validation, error handling)
|   |   |-- models/
|   |   |-- routes/
|   |   |-- app.js
|   |   |-- server.js
|   |-- tests/
|   |-- .env.example
|-- docs/screenshots/
|-- AI_LOG.md
|-- README.md
```

## Getting Started

### Prerequisites
- Node.js (LTS) and npm
- MongoDB Community Server running locally, or a MongoDB Atlas connection string
- Git

### 1. Clone the repository

```bash
git clone https://github.com/prgyya/uptime-monitor.git
cd uptime-monitor
```

### 2. Set up the backend

```bash
cd server
npm install
```

Create a `.env` file by copying the example, then set a strong secret:

```bash
copy .env.example .env      # Windows
# cp .env.example .env      # macOS / Linux
```

`.env` values:

```env
PORT=5000
MONGO_URI=mongodb://127.0.0.1:27017/uptime-monitor
JWT_SECRET=replace_with_a_long_random_string
JWT_EXPIRES_IN=7d
CLIENT_URL=http://localhost:5173
```

Generate a secret with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```

### 3. Run the backend

```bash
npm run dev
```

Look for `MongoDB connected`, `Server on port 5000` and `Monitor job started`. Health check: `http://localhost:5000/api/health`

### 4. Set up and run the frontend

In a second terminal:

```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173`, register an account and add your first service.

## API Endpoints

All service endpoints require `Authorization: Bearer <token>`.

### Authentication

| Method | Endpoint | Description |
|---|---|---|
| POST | `/api/auth/register` | Register a new user |
| POST | `/api/auth/login` | Log in and receive a token |
| GET | `/api/auth/me` | Get the current user |

### Services

| Method | Endpoint | Description |
|---|---|---|
| GET | `/api/services` | List the user's services |
| POST | `/api/services` | Create a service |
| GET | `/api/services/:id` | Get one service |
| PUT | `/api/services/:id` | Update a service |
| DELETE | `/api/services/:id` | Delete a service and its history |
| PATCH | `/api/services/:id/toggle` | Pause or resume monitoring |
| POST | `/api/services/:id/check` | Run a check immediately |
| GET | `/api/services/:id/checks` | Check history (`?page=&limit=&status=up\|down`) |
| GET | `/api/services/:id/stats` | Uptime percentage and average response time (`?hours=`) |

A service that belongs to another user returns `404`, so its existence is not revealed.

## Testing

Backend tests use Jest and Supertest. Run them from the `server` folder:

```bash
npm test
```

The tests use a separate database, `uptime-monitor-test`. Current result: **4 suites, 21 tests passing**.

They cover:
- The health endpoint
- Registration, login, duplicate email, invalid input and wrong password
- Service creation, update and deletion, validation, and authentication requirements
- Ownership checks (one user cannot access another user's service)
- Check history and statistics
- URL safety checks for local, private and public addresses

I also tested manually in Postman and checked the stored data in MongoDB Compass: a working URL (UP), a nonexistent domain (DOWN, `ENOTFOUND`), an HTTP 400 response (DOWN with status code), a redirect loop (DOWN), a hashed password in the database, and 401, 400, 404 and 409 error responses.

## Known Limitations

- Monitoring runs only while the backend server is running.
- Scheduled checks assume a single server instance; running several instances would produce duplicate checks.
- The SSRF protection is a baseline, not a complete production-grade defence.
- The URL safety check runs when a check executes, not when a service is saved. A service with a blocked address can still be created, and it is reported DOWN with an explanatory error.
- Redirects are not followed, so a URL that returns a redirect (3xx) is reported UP based on the redirect response itself, without checking the final page.
- The JWT is stored in `localStorage`, and there is no rate limiting or password-strength policy on the auth endpoints.
- The dashboard refreshes by polling every 30 seconds, not in real time.
- There are no email or push alerts, and no frontend tests.

## Future Improvements

- Email or webhook notifications when a service goes down
- Rejecting blocked URLs when a service is saved
- Rate limiting and stronger password rules
- Uptime reports over longer periods
- Frontend tests
- Distributed checks so multiple server instances do not duplicate work

## AI Development Experience (Code0)

I used the Code0 (CodeZero) VS Code extension with an OpenRouter free model, in "asks first" mode so it had to request approval before editing files or running commands. I approved only read-only commands. The full log, including what I verified myself and what I rejected, is in [AI_LOG.md](AI_LOG.md).

1. **Check logic review:** reviewed timeout, redirect and error handling in `checker.js`. I then tested a redirect loop, a 4xx response and an unreachable domain myself.
2. **Authentication review:** reviewed the user model, auth middleware and controller, and the use of `select: false`. I verified every case in Postman and with automated tests.
3. **Frontend error-handling review:** traced API errors, loading states and the JWT interceptor, found missing loading guards on dashboard actions, and then added those guards.
4. **Test coverage review:** reviewed the Jest suites. Code0 wrongly reported that SSRF protection was missing, and I rejected that finding after checking the source and the passing tests.
5. **Final project review:** Asked Code0 to review the project structure, backend, frontend, README and AI_LOG for important bugs, security concerns and documentation mismatches. I independently checked its findings, rejected incorrect claims about redirect-based SSRF, dashboard loading guards and MongoDB TTL expiration, and kept the remaining suggestions as possible future improvements. No files were changed during this review.

I also used general-purpose AI assistants (Claude and ChatGPT) for planning, scaffolding, troubleshooting and the SSRF hardening. This is disclosed in [AI_LOG.md](AI_LOG.md).

## Screenshots

| Login | Dashboard |
|---|---|
| ![Login](docs/screenshots/login.png) | ![Dashboard](docs/screenshots/dashboard.png) |

| Service details (stats and chart) | Service details (check history) |
|---|---|
| ![Details 1](docs/screenshots/details1.png) | ![Details 2](docs/screenshots/details2.png) |

| Tests passing |
|---|
| ![Tests](docs/screenshots/tests.png) |

## Author

**Pragya**
GitHub: https://github.com/prgyya
