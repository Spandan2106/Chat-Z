# Chat-Z implementation audit

Audit date: 2026-12-07

## Architecture

- Frontend: React 19 and Vite, with the main authenticated chat workspace at `/users`.
- Backend: Express 4 and Node.js in a single long-lived HTTP server with Socket.IO. The server connects to MongoDB through Mongoose.
- Messaging: authenticated REST endpoints persist messages; Socket.IO broadcasts new messages, edits, reactions, and read-state changes. History uses a bounded, cursor-based query.
- Deployment: Vercel serves the static Vite frontend. The persistent Socket.IO backend is configured separately (the README describes Render).

## Existing working implementations

- JWT authentication, HttpOnly cookies, CSRF checks for cookie-authenticated mutations, socket JWT authentication, and role checks.
- Message creation through REST before broadcast, history retrieval with cursor pagination, and a compound `{ chatId, createdAt, _id }` index.
- MongoDB-backed reactions with duplicate-per-user/per-emoji toggle behavior and `message-updated` broadcasts. The `/users` client consumes those updates.
- Settings and profile fields are persisted through authenticated MongoDB endpoints.
- Password reset uses a random token, stores its hash, expires it after 15 minutes, and invalidates sessions after reset. Email delivery is configurable through SMTP or a webhook.
- Attachments and avatars have server-side MIME and size filters, but their current storage is local disk.

## Findings and changes in this pass

| Area | Finding | Change or status |
| --- | --- | --- |
| Database failures | The Express fallback converted some failed database GET requests into successful empty objects or arrays. A failed history load could look like missing messages. | Removed the success-shaped fallback. Database failures now return HTTP 503. |
| Error handling | The final error middleware returned `err.message` to clients, which could reveal internal details. | Server errors now return a generic message; only client errors and safe upload validation errors receive specific text. |
| Virtual keyboard | A keyboard component existed but was not imported by the active `/users` chat composer. | Added a keyboard toggle to the active composer, with emoji keys, backspace, space, and cursor-aware insertion. |
| Local development API URL | Vite proxied to port 5000 while the backend defaults to 3000; README used port 5001 and omitted `/api` from the direct API base URL. | Aligned the proxy and README with backend port 3000 and an API base URL ending in `/api`. |
| Build | The Vite production build completes. | Verified after the keyboard and error-handling changes. A large-chunk advisory remains. |
| Automated tests | Existing tests cover input guards, email provider failure handling, upload filters, auth boundaries, socket auth, and message pagination. | All 12 existing backend tests pass when run outside the workspace network sandbox. |

## Remaining issues and constraints

- **Attachment and avatar durability:** `backend/src/utils/upload.js` writes files into the backend filesystem and `app.js` publicly serves `/uploads`. Files can disappear on ephemeral hosting, and anyone with a file URL can access them. A persistent object-storage provider, private retrieval design, and its credentials are still needed before claiming durable or private media.
- **Voice recording:** The active composer has generic attachment upload and the message renderer can play audio, but there is no microphone permission, recording, cancel, or send workflow.
- **Email configuration:** Reset and verification email require SMTP or webhook configuration. The repository does not contain production credentials; missing email configuration is reported by the API rather than simulated as success.
- **Deployment failure diagnosis:** The checked-in Vercel config contains the Vite SPA rewrite and the local production build passes. No Vercel deployment logs or project environment settings were available, so the reported production failure cannot be attributed to a specific remote build or environment error from this checkout alone.
- **Socket.IO hosting:** Socket.IO requires a persistent backend process. The Vercel setup here is for the static frontend; keep the socket server on a long-lived host such as the documented Render backend.
- **Production scenarios:** Tests ran without a configured MongoDB instance or deployed services. Cross-client persistence, mobile browser behavior, actual email delivery, and object storage were not end-to-end tested.
- **Frontend bundle:** The build warns that its main JavaScript chunk is above 500 kB. Route-level code splitting is a future optimization.

## Required production configuration

- Backend: `MONGO_URI`, a strong `JWT_SECRET`, `FRONTEND_URL`, and a long-lived Node host that supports Socket.IO.
- Frontend: `VITE_API_URL=https://<backend-host>/api` at Vercel build time.
- Password reset and verification: SMTP variables (`SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_USER`, `SMTP_PASSWORD`, `EMAIL_FROM`) or `EMAIL_WEBHOOK_URL` (and `EMAIL_API_KEY` where required).
- Persistent private attachments and avatars: choose and configure an object-storage provider before enabling this in production. No provider or credentials are currently configured in this repository.

## Feature status

- Implemented in the existing project: authenticated text messages, history pagination, reactions, profile/settings APIs, reset-token workflow, generic media upload, audio playback, and Socket.IO auth/presence primitives.
- Implemented in this pass: explicit database outage responses, safer server error responses, active-chat virtual keyboard, and local API/development port corrections.
- Requires external configuration: production MongoDB, email delivery, Vercel backend API URL, and durable object storage.
- Not implemented here: recorded voice message capture, private durable media delivery, deployment-log diagnosis, production Vercel deployment, and full browser/device integration scenarios.
