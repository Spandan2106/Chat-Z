# Chat_Z — Changelog

This changelog summarizes Chat_Z's evolution from its initial real-time chat implementation to a Redis-backed, Dockerized backend with API-based email delivery. The version headings describe architectural milestones; they do not assign release dates or claim that every deployment runs the same infrastructure.

## VERSION 1 — Initial Application, MongoDB Optimization and Frontend Modernization

Version 1 established the core chat product and improved message-history access and the user interface before Redis-backed cross-instance communication and the Docker Compose environment were added.

### Core application

- React and Vite frontend backed by a Node.js and Express API.
- MongoDB persistence through Mongoose.
- Socket.IO messaging, typing indicators, and online/offline presence.
- JWT-based authentication, account registration and login, password reset, and email verification.
- Direct and group chats, read receipts, message replies and forwarding, editing, reactions, and deletion controls.
- Image, file, audio, and video message attachments.
- User profiles, blocking, settings, support tickets, and administrative tools.

The server includes call-signaling events, but a complete video-call client flow is not present in this checkout, so video calling is not listed as a delivered feature.

### MongoDB and message-history improvements

- Added the message-history compound index `{ chatId: 1, createdAt: -1, _id: -1 }`, aligned with per-chat descending history and cursor ordering. Additional indexes cover chat/time, sender/read status, and creation time.
- Added cursor-based message pagination using `createdAt` and `_id`, avoiding an ever-growing offset for older history. Requests default to 50 messages and are capped at 100.
- Selected only required fields in history and related queries, populated limited sender fields, and used Mongoose `.lean()` in read-only paths to avoid full document hydration.
- Configured a shared Mongoose connection with a pool (`maxPoolSize: 20`, `minPoolSize: 2`) and bounded server-selection time.

Together these changes align the index and query with the actual history access pattern, reduce fields transferred and objects hydrated, and allow concurrent operations to reuse pooled connections. They do not guarantee a specific response time or capacity independent of dataset and deployment.

### Frontend modernization

- Reorganized the chat experience around a searchable conversation sidebar and direct/group navigation.
- Added recent-message previews, unread counts, avatars, presence indicators, and responsive chat layouts.
- Added message search, grouping/presentation with timestamps, attachment previews, loading skeletons, and empty states.
- Added light, dark, and system theme choices, toast feedback, and configurable notification settings.

### Version 1 performance baseline

The following historical baseline figures were supplied for the Version 1 summary:

| Virtual Users | p95 Latency | Failure Rate |
| ------------: | ----------: | -----------: |
|            10 |       38 ms |           0% |
|            50 |       86 ms |           0% |
|           150 |      748 ms |           0% |
|           250 |      1.89 s |           0% |
|           300 |      2.24 s |           3% |
|           500 |      2.27 s |        43.4% |
|         1,000 |      5.33 s |        55.3% |
|         5,000 |     13.81 s |       86.94% |

The supplied results show increasing latency and substantial failures at higher concurrency, particularly from 500 VUs onward. They are measurements for a particular environment and workload, not a guarantee of simultaneous-user capacity.

## VERSION 2 — Distributed Backend, Redis, Dockerization and Email API Integration

Version 2 adds Redis-backed Socket.IO event sharing, a Docker Compose environment, and Resend as an HTTPS email provider while retaining the MongoDB and frontend improvements.

### Redis and cross-instance Socket.IO

The backend creates Redis publisher and subscriber clients and attaches the Socket.IO Redis adapter. The adapter forwards Socket.IO broadcasts between backend instances connected to the same Redis service. That allows sockets connected to different instances to receive shared room and broadcast events. Redis also stores the application's online-presence sets through the presence service; this documentation does not describe it as a general-purpose cache.

Without the adapter, Socket.IO room broadcasts are local to one process. With the adapter, they can be shared across processes through Redis. The repository supports this communication pattern, but the main Compose file starts a single backend instance. No load balancer or production multi-instance routing is configured here. Running several instances requires hosting and connection-routing support in addition to a shared Redis endpoint.

### Docker and Docker Compose

- The root `Dockerfile` uses a Node.js 22 multi-stage build, builds the Vite frontend, and packages its static output with the backend runtime.
- `compose.yaml` defines one backend service and one Redis service. Compose networking lets the backend reach Redis at `redis:6379`; the host ports are `5001` for the backend and `6379` for Redis.
- Redis uses a named `redis_data` volume. MongoDB is not included in the main Compose stack and must be supplied through `MONGO_URI` as a database reachable from the backend container.
- `compose.k6.yaml` separately defines a test stack with backend, Redis, and an isolated MongoDB service.

Compose provides consistent local container networking and service startup. It does not by itself configure multiple backend instances or a load balancer.

### Email service modernization

The existing email service supports SMTP and an optional HTTP webhook. Resend was added as a preferred provider for password-reset and email-verification messages. When `RESEND_API_KEY` is present, the service sends the existing recipient, subject, text, and HTML to `https://api.resend.com/emails` over HTTPS and authenticates with a Bearer token. `EMAIL_FROM` supplies the sender. Resend is selected before SMTP; SMTP remains available when Resend is not configured, and the webhook remains available after SMTP when neither higher-priority provider is configured.

The Resend path was introduced because Render Free web services cannot send outbound SMTP traffic on ports 25, 465, or 587; HTTPS API traffic uses port 443. See [Render's Free plan documentation](https://render.com/docs/free). The API key belongs in the deployment's protected environment settings, never in source control. Resend's default testing sender, `onboarding@resend.dev`, is restricted to allowed test recipients; a verified sender domain is needed for regular production recipients.

Provider failures are surfaced to the existing forgot-password handler. It returns a generic failure response and clears the newly created reset token if delivery fails. Reset-token generation, single-use validation, the 15-minute expiry, and the frontend reset URL construction remain part of the existing workflow.

### Version 2 performance results

The following Version 2 figures were supplied for the project summary:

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

These supplied measurements report 0% failures through 1,000 VUs and 3.2% at 5,000 VUs. At higher concurrency, latency and failures increase, showing that Version 2 still has capacity limits. Results are empirical for a specific environment and workload and are not guaranteed real-world simultaneous-user capacity.

The task data also gives an alternate 20,000-VU result of 22 seconds p95 and 84% failures, which conflicts with the table row; this changelog retains the explicitly requested table value. In addition, the checked-in [k6 benchmark notes](k6/BENCHMARK_COMPARISON.md) state that matching raw result files are absent and that the current stored summaries do not validate the earlier reported results. Treat these values as supplied historical figures until the corresponding run artifacts and methodology are confirmed.

### Version 1 versus Version 2

| Area | Version 1 | Version 2 |
| --- | --- | --- |
| Real-time communication | Socket.IO events local to the backend process | Redis adapter can share Socket.IO broadcasts across connected backend instances |
| Database | MongoDB | MongoDB with message index, cursor pagination, projection, and lean reads retained |
| Backend deployment | Node.js backend process | Root Dockerfile and Compose backend/Redis services; Compose currently starts one backend |
| Email delivery | SMTP and optional webhook | Resend HTTPS API added alongside SMTP and webhook |
| Performance testing | Original supplied baseline | Expanded supplied concurrency table; source artifacts require verification |

Measured comparisons from the supplied figures:

| Virtual Users | Version 1 | Version 2 |
| ------------: | --- | --- |
| 300 | 2.24 s p95, 3% failures | 1.10 s p95, 0% failures |
| 500 | 2.27 s p95, 43.4% failures | 1.05 s p95, 0% failures |
| 1,000 | 5.33 s p95, 55.3% failures | 1.03 s p95, 0% failures |

At 150 VUs, the supplied p95 rose from 748 ms in Version 1 to 903 ms in Version 2, so that result is not an improvement. All comparisons are empirical and need matching workload, environment, and verified run artifacts to support a controlled conclusion.

## Conclusion

Chat_Z grew from a real-time chat application into a more scalable architecture with improved MongoDB message-history access, a modernized frontend, Redis-backed cross-instance Socket.IO communication, and Docker-based local orchestration. Resend adds HTTPS email delivery for restricted SMTP environments while existing providers remain supported. Grafana k6 provides a way to evaluate the system and identify bottlenecks. Version 2 is a substantial architectural improvement, while the supplied 5,000–20,000-VU results and their outstanding verification needs show that high-concurrency limits remain.
