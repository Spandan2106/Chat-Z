# Authentication provider setup

## Google sign-in

1. Create a **Web application** OAuth client in Google Cloud Console.
2. Add each deployed frontend origin (scheme and hostname, no path) to **Authorized JavaScript origins**.
3. Set `GOOGLE_CLIENT_ID` in the backend environment to that client's ID. The same value is returned to the frontend by `/api/auth/providers`; it is not a client secret.
4. Restart/redeploy the backend and confirm `/api/auth/providers` reports `googleEnabled: true`.

The backend verifies the ID token with Google's token-info endpoint and checks its audience, issuer, subject, expiry, and verified email before creating a session. Never put a Google client secret in frontend code.

## Password-reset and verification email

Configure these backend environment variables with credentials from an SMTP or transactional-email provider:

- `SMTP_HOST`
- `SMTP_PORT` (usually `587` for STARTTLS or `465` for implicit TLS)
- `SMTP_SECURE` (`true` for implicit TLS; otherwise `false`)
- `SMTP_USER`
- `SMTP_PASSWORD`
- `EMAIL_FROM` (a sender address verified with your provider)
- `FRONTEND_URL` (the public frontend origin used in email links)

For Gmail, use an app password for an account with 2-Step Verification; do not use the account's normal password. A configured `EMAIL_WEBHOOK_URL` remains supported as an alternative delivery provider, and non-success responses are treated as delivery failures.

Copy `.env.example` to `.env` for local development and fill in real values. Keep `.env` private and configure the same values in the production hosting environment. `/api/auth/providers` reports whether an email delivery provider is configured; reset requests return an error rather than claiming delivery when mail is unavailable.
