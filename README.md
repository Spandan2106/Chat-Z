# Chat_Z — Real-Time Messaging Platform

Chat_Z is a real-time communication application built with React and Vite, Node.js and Express, MongoDB, and Socket.IO. Its backend uses Redis and the Socket.IO Redis adapter to share events between Node.js instances when the deployment runs more than one instance. Docker Compose provides a local backend and Redis setup. Authentication and verification emails can be delivered through Resend's HTTPS API, SMTP, or a configured email webhook.

See [CONTRIBUTING.md](CONTRIBUTING.md) for development guidance and [CHANGE.md](CHANGE.md) for the Version 1 and Version 2 history.

## Technology stack

| Area | Technologies |
| --- | --- |
| Frontend | React 19, Vite 7, React Router, Axios |
| Backend | Node.js 22 runtime (Docker image), Express 4 |
| Database | MongoDB with Mongoose |
| Real-time communication | Socket.IO server and client |
| Distributed communication | Redis 7 in Compose, `redis` Node client, Socket.IO Redis adapter |
| Email service | Resend Email API over HTTPS, SMTP via Nodemailer, optional HTTP webhook |
| Containerization and infrastructure | Docker, Docker Compose |
| Performance testing | Grafana k6 |

## Features

- Direct and group conversations, message history, replies, forwarding, editing, reactions, and read receipts.
- Real-time messages, typing indicators, and online presence.
- Image, file, audio, and video message attachments.
- JWT-based authentication, email verification, password reset, account settings, blocking, and role-based support/admin tools.
- Searchable conversation lists and users, unread counts, profile avatars, light/dark/system themes, and loading and empty states.

The server contains call-signaling events, but this repository does not include a complete video-call client flow; video calling is not listed as a finished feature.

## Architecture

```mermaid
flowchart LR
  Browser[React and Vite client] -->|HTTP and Socket.IO| Backend[Node.js and Express backend<br/>serves built frontend]
  Backend -->|models and queries| MongoDB[(MongoDB)]
  Backend -->|publisher and subscriber| Redis[(Redis)]
  Backend -->|Socket.IO Redis adapter| Adapter[Cross-instance event channel]
  Adapter -. shared by additional instances when deployed .-> OtherBackend[Optional additional backend instance]
  Backend -->|HTTPS email API| Resend[Resend]
  Backend -->|optional configured providers| SMTP[SMTP or email webhook]
  Compose[Docker Compose<br/>backend + Redis] -. runs locally .-> Backend
  Compose -. runs locally .-> Redis
```

The Vite development server proxies API, Socket.IO, and upload requests to the backend. The root Dockerfile builds the frontend and the backend serves the resulting static files. The main Compose file runs one backend container and one Redis service; MongoDB remains external and is configured with `MONGO_URI`. The adapter makes Socket.IO broadcasts available across backend instances connected to the same Redis service. A multi-instance deployment also needs suitable instance routing and a hosting plan that supports multiple instances; this repository does not configure a load balancer.

## MongoDB message-history improvements

Message history uses cursor-based pagination ordered by `createdAt` and `_id`, with a default page size of 50 and a maximum of 100. The compound index `{ chatId: 1, createdAt: -1, _id: -1 }` supports this chat-scoped ordering and cursor lookup. The query applies a projection, populates only the required sender fields, and uses `.lean()` for read-only message results. Other reads also use projections and `.lean()` where appropriate. The shared Mongoose connection is configured with a pool (`maxPoolSize: 20`, `minPoolSize: 2`) and a bounded server-selection timeout.

These choices reduce unnecessary fields and document hydration in read paths and give MongoDB an index aligned with message-history filters and sorting. They are implementation choices; they do not imply a guaranteed latency improvement on every dataset or deployment.

## Email delivery

The email service sends password-reset and email-verification messages using the existing templates. Provider priority is:

1. **Resend**, whenever `RESEND_API_KEY` is present. It sends the existing recipient, subject, text, and HTML over HTTPS using Bearer-token authentication. The sender is `EMAIL_FROM`. If Resend fails or `EMAIL_FROM` is missing, the request fails; it does not silently try another provider.
2. **SMTP**, when Resend is not configured and valid SMTP settings are present.
3. **Email webhook**, when Resend and valid SMTP settings are absent and `EMAIL_WEBHOOK_URL` is configured.

Resend provides an API-based option for environments where SMTP ports are restricted. Render Free web services block outbound SMTP traffic on ports 25, 465, and 587; HTTPS APIs use port 443. See [Render's Free plan limitations](https://render.com/docs/free). SMTP has not been removed.

Set these variables in the backend environment:

```env
RESEND_API_KEY=
EMAIL_FROM=
```

Keep the API key in the deployment's secret environment settings and never commit it. Resend's `onboarding@resend.dev` testing sender is restricted to permitted test recipients; configure and verify a sender domain in Resend for production recipient delivery. SMTP uses `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, and `SMTP_PASSWORD`. The optional webhook uses `EMAIL_WEBHOOK_URL` and can use `EMAIL_API_KEY` for Bearer authentication.

Delivery errors are returned to the existing forgot-password flow without revealing provider credentials. If delivery fails after a reset token is created, the current controller clears that token and returns a generic failure response. Reset tokens remain single-use and expire after 15 minutes.

## Run locally

### Prerequisites

- Node.js 22 and npm. Node 22 is the version used by the root Dockerfile; package manifests do not currently declare a Node engine range.
- Docker Desktop with Docker Compose for the containerized backend/Redis setup.
- A MongoDB instance reachable by the backend (for example, MongoDB Atlas or a local MongoDB server).
- A Redis instance. The main Compose file supplies Redis for local development.

### Native development servers

1. Clone the repository and install the root npm workspace dependencies:

   ```bash
   git clone https://github.com/Spandan2106/Chat-Z.git
   cd Chat-Z
   npm install
   ```


2. Create `backend/.env` from `backend/.env.example`. Set `MONGO_URI` to a reachable MongoDB database, `JWT_SECRET` to a private random value, and `REDIS_URL` to your Redis URL. The example values target local MongoDB and Redis. Configure `FRONTEND_URL` as `http://localhost:5173` for local Vite development. Email variables are optional unless you are testing verification or password-reset email.

   For Google sign-in and authentication-provider setup, see [backend/AUTH_SETUP.md](backend/AUTH_SETUP.md).

3. Start Redis if it is not already running:

   ```bash
   docker compose up -d redis
   ```

4. Start the backend in one terminal and the frontend in another:

   ```bash
   npm run dev --workspace=backend
   ```

   ```bash
   npm run dev --workspace=frontend
   ```

   Vite runs on `http://localhost:5173` and proxies requests to the backend at `http://localhost:5000`. Set `VITE_BACKEND_URL` if the backend uses a different local port. For a separately deployed frontend, set `VITE_API_URL` to the backend API base URL, including `/api`.

### Docker Compose backend and Redis

The Compose stack expects `backend/.env` to exist and provide a valid `MONGO_URI` and `JWT_SECRET`. It overrides the container `PORT` to 5000 and `REDIS_URL` to `redis://redis:6379`. MongoDB is not a service in the main Compose file, so use an Atlas URI or another address reachable from the backend container.

```bash
docker compose up --build -d
docker compose ps
docker compose logs -f backend
```

The backend is available at `http://localhost:5001`, Redis at `127.0.0.1:6379`, and the health endpoint at `http://localhost:5001/api/health`. The health response reports API status, MongoDB connection state, and uptime. Stop the containers with:

```bash
docker compose down
```

Compose stores Redis data in the `redis_data` named volume. `docker compose down -v` also deletes that volume and its data.

## Performance testing

The following Version 2 figures are the supplied results for a specific test environment and workload. They are empirical measurements, not guaranteed real-world simultaneous-user capacity.

| Virtual Users | p95 Latency | Failure Rate |
| ------------: | ----------: | -----------: |
|            10 |       40 ms |           0% |
|            50 |       42 ms |           0% |
|           150 |      903 ms |           0% |
|           250 |      1.01 s |           0% |
|           300 |      1.10 s |           0% |
|           500 |      1.05 s |           0% |
|         1,000 |      1.03 s |           0% |
|         5,000 |      5.31 s |         3.2% |
|         7,000 |     12.82 s |       16.82% |
|        10,000 |     15.62 s |          32% |
|        20,000 |     32.16 s |       68.92% |

The supplied figures report 0% failures through 1,000 VUs and 3.2% at 5,000 VUs. Latency and failures increase at higher concurrency, showing remaining capacity limits. The task data also contains a conflicting alternate 20,000-VU result of 22 seconds and 84% failures; the table preserves the explicitly requested Version 2 table values above. The matching raw results are not present in this checkout. See [k6 benchmark notes](k6/BENCHMARK_COMPARISON.md) before using these numbers as a reproducible benchmark or capacity commitment.

The repository includes separate k6 smoke and load scripts. See [CONTRIBUTING.md](CONTRIBUTING.md#performance-testing) for safe local test setup. Do not run message load against a production database.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) for setup, testing, and pull-request guidance.
