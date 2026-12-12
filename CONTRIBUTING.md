# Contributing to Chat_Z

Thanks for helping improve Chat_Z. This guide covers repository setup, email configuration, tests, and pull requests. For an overview of the architecture, see [README.md](README.md); for the release history, see [CHANGE.md](CHANGE.md).

## Code of conduct

Keep discussion respectful and inclusive. Be open to differing viewpoints, accept constructive feedback, and focus on what is best for the project and its users.

## Development prerequisites

- Git.
- Node.js 22 and npm. The Docker image uses Node.js 22; the package manifests do not specify a supported engine range.
- MongoDB, either local or a reachable MongoDB deployment. The main Compose file does not start MongoDB.
- Redis. Docker Compose starts Redis for local use.
- Docker Desktop with Docker Compose for containerized development.
- Grafana k6 only when running the performance smoke or load scripts.

## Repository layout

```text
backend/src/controllers/   HTTP request handlers
backend/src/routes/        Express route definitions
backend/src/models/        Mongoose models and indexes
backend/src/middlewares/   Authentication, role, rate-limit, and error middleware
backend/src/sockets/       Socket.IO message, chat, and typing handlers
backend/src/config/        Database, Socket.IO, and Redis configuration
backend/src/services/      Presence service
backend/src/utils/         Email service and shared helpers
backend/tests/             Node.js tests
frontend/src/              React application, pages, components, context, and styles
k6/                        Socket.IO smoke/load scripts and result artifacts
Dockerfile                 Multi-stage frontend build and backend runtime
compose.yaml               Local backend and Redis services
compose.k6.yaml            Isolated MongoDB/Redis/backend stack for k6
```

The root npm package uses workspaces for `backend` and `frontend`. The Dockerfile is at the repository root; there is no `backend/Dockerfile`.

## Environment configuration

Copy `backend/.env.example` to `backend/.env` and fill in values locally. Do not commit `.env` files, passwords, JWTs, API keys, or production connection strings.

| Variable | Purpose |
| --- | --- |
| `MONGO_URI` | MongoDB connection string. Use a database that the selected runtime can reach. |
| `JWT_SECRET` | Private signing secret for authentication tokens. |
| `REDIS_URL` | Redis connection. Native local development defaults to `redis://127.0.0.1:6379`; Compose overrides it with `redis://redis:6379`. |
| `PORT` | Backend port; local example is 5000 and Compose sets the container port to 5000. |
| `FRONTEND_URL` | Allowed frontend origin, such as `http://localhost:5173` in local development. |
| `VITE_BACKEND_URL` | Optional local backend proxy target for Vite; defaults to `http://localhost:5000`. |
| `VITE_API_URL` | Optional deployed API base URL for a separately hosted frontend; include `/api`. |
| `RESEND_API_KEY`, `EMAIL_FROM` | Resend API key and sender address. Keep the key private. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD` | SMTP provider settings retained by the email service. |
| `EMAIL_WEBHOOK_URL`, `EMAIL_API_KEY` | Optional email webhook URL and Bearer token. |
| `GOOGLE_CLIENT_ID` | Optional Google sign-in configuration. |

The example file includes local MongoDB and Redis values. For Docker Compose, MongoDB must be at a host reachable from inside the container; `localhost` inside the backend container refers to that container, not the developer's host. The main Compose file includes Redis but no MongoDB service.

## Development workflow

1. Clone the project and install its workspace dependencies:

   ```bash
   git clone https://github.com/Spandan2106/Chat-Z.git
   cd Chat-Z
   npm install
   ```

2. Copy and edit the backend environment example:

   ```powershell
   Copy-Item backend/.env.example backend/.env
   ```

   Configure `MONGO_URI`, `JWT_SECRET`, and `REDIS_URL`. Start Redis with Compose if it is not already running:

   ```bash
   docker compose up -d redis
   ```

3. Run the backend and frontend in separate terminals from the repository root:

   ```bash
   npm run dev --workspace=backend
   ```

   ```bash
   npm run dev --workspace=frontend
   ```

   The API listens on port 5000 and Vite serves the UI on port 5173. Vite proxies `/api`, `/socket.io`, and `/uploads` to the backend.

4. To run the containerized backend and Redis instead, configure `backend/.env` with a MongoDB URI reachable from the container, then run:

   ```bash
   docker compose up --build -d
   docker compose ps
   docker compose logs -f backend
   ```

   The service is available at `http://localhost:5001`. The health endpoint is `http://localhost:5001/api/health`; it reports API status, database connection state, and uptime. Stop the stack with `docker compose down`. Redis data is stored in the named `redis_data` volume; `docker compose down -v` deletes it.

## Email testing

The email service selects a provider in this order:

1. Resend if `RESEND_API_KEY` is set. `EMAIL_FROM` is required for sending. Resend receives the recipient, subject, text, and HTML over HTTPS with Bearer-token authentication.
2. SMTP if Resend is not configured and the required SMTP host, user, password, and valid port are present.
3. The webhook if neither Resend nor a valid SMTP configuration is selected and `EMAIL_WEBHOOK_URL` is set.

If Resend is selected and its request fails, the service reports an error and does not fall back to SMTP/webhook. The existing forgot-password controller keeps its generic response and clears the reset token if delivery fails. Verification email uses the same provider selection.

To test Resend, set `RESEND_API_KEY` and `EMAIL_FROM` in `backend/.env` or the backend deployment environment. Do not put real credentials in this guide, source files, commits, issue reports, or test output. Resend's default `onboarding@resend.dev` sender is restricted to allowed test recipients; use a verified sender domain for regular production recipients. Inspect the backend logs for the generic delivery-failure marker; the existing controller does not log the provider's HTTP status or response body. Check Resend's dashboard for provider-side delivery information. Never log a reset URL or token.

The backend has no dedicated email test command, and this guide does not recommend sending real email from automated tests. Do not trigger a forgot-password request against an account unless you intend to send that email.

## Tests and quality checks

Run the existing backend tests from `backend`:

```bash
node --test
```

Run the frontend lint script from the repository root:

```bash
npm run lint --workspace=frontend
```

There is no backend lint script in the current package manifest. For behavior that depends on MongoDB, Redis, authentication, or email providers, also exercise the relevant flow in a local environment with test credentials and non-production data. Update documentation when commands, configuration, or user-visible behavior changes.

## Performance testing

The k6 smoke test checks a configured authenticated Socket.IO connection and room access with one virtual user and sends no messages. A load test uses the k6 load script and may persist tagged test messages when `testMode` and `enableMessages` are enabled. These have different purposes: run smoke first; use load only after configuring a dedicated local test account, authorized chat, loopback URL, and isolated `chat_z_k6` database.

The ignored `k6/test-config.json` is created from `k6/test-config.example.json`. Follow the detailed and safety-checked commands in [k6/BENCHMARK_COMPARISON.md](k6/BENCHMARK_COMPARISON.md). Do not point tests at a production database or public deployment. Clean up tagged test messages using the guarded script described there. Higher-concurrency tests can consume significant CPU, memory, database capacity, and network resources; coordinate them before running them on shared infrastructure.

## Bugs, suggestions, and pull requests

For bug reports, give a clear title, reproducible steps, observed behavior, and expected behavior. For enhancement proposals, explain the use case and the desired result.

For a pull request:

1. Fork the repository and branch from `main`. Use a descriptive branch name for the change.
2. Keep changes focused and include tests for code changes where practical.
3. Update documentation when APIs, configuration, or behavior changes.
4. Run applicable tests and lint checks and include the results in the pull-request description.
5. Describe user-visible changes and any required environment setup.

Commit messages should use the imperative mood and present tense (for example, “Update email setup guide”), keep the first line at or below 72 characters, and put issue references after the summary when relevant.
