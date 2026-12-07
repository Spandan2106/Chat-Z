const test = require("node:test");
const assert = require("node:assert/strict");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const {
  getUserRole,
  hashToken,
  verifyPassword,
  isCleanString,
  isValidEmail,
  isValidObjectId,
  parseCookies,
} = require("../src/utils/authHelpers");
const getJwtSecret = require("../src/utils/jwtSecret");
const { createRateLimiter } = require("../src/middlewares/rateLimit.middleware");
const { createUploader } = require("../src/utils/upload");
const { isEmailDeliveryConfigured, sendPasswordResetEmail } = require("../src/utils/emailService");
const { server, io } = require("../src/server");

let baseUrl = "";

test.before(async () => {
  await new Promise((resolve) => {
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      baseUrl = `http://127.0.0.1:${addr.port}`;
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise((resolve) => server.close(() => resolve()));
});

test("authHelpers: password verification, token hashing, role derivation, and NoSQL input guards", async () => {
  const hash = await bcrypt.hash("Str0ngPass!", 10);
  assert.equal(await verifyPassword("Str0ngPass!", hash), true);
  assert.equal(await verifyPassword("WrongPass!", hash), false);
  assert.equal(await verifyPassword({ $ne: "" }, hash), false);

  const rawToken = "sample-reset-token-123";
  const digest = hashToken(rawToken);
  assert.equal(digest.length, 64);
  assert.notEqual(digest, rawToken);
  assert.equal(hashToken(rawToken), digest);

  assert.equal(getUserRole({ email: "customercare@gmail.com", isAdmin: false }), "support");
  assert.equal(getUserRole({ email: "admin@gmail.com", isAdmin: true }), "admin");
  assert.equal(getUserRole({ email: "member@example.com", isAdmin: false }), "user");

  assert.equal(isValidEmail("alice@example.com"), true);
  assert.equal(isValidEmail("not-an-email"), false);
  assert.equal(isValidEmail({ $gt: "" }), false);

  assert.equal(isCleanString("Hello world", 100), true);
  assert.equal(isCleanString({ $ne: null }, 100), false);
  assert.equal(isCleanString("x".repeat(101), 100), false);

  assert.equal(isValidObjectId("507f1f77bcf86cd799439011"), true);
  assert.equal(isValidObjectId("invalid-id"), false);

  assert.deepEqual(parseCookies("a=1; chatz_token=abc%20123"), { a: "1", chatz_token: "abc 123" });
});

test("rateLimit middleware enforces threshold and emits Retry-After header", () => {
  const limiter = createRateLimiter({ windowMs: 60_000, max: 2, message: "Slow down" });
  const req = { ip: "198.51.100.10", headers: {} };
  let nextCount = 0;
  const makeRes = () => ({
    statusCode: 200,
    headers: {},
    body: null,
    setHeader(k, v) {
      this.headers[k] = v;
    },
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  });

  limiter(req, makeRes(), () => { nextCount += 1; });
  limiter(req, makeRes(), () => { nextCount += 1; });
  assert.equal(nextCount, 2);

  const blockedRes = makeRes();
  limiter(req, blockedRes, () => { nextCount += 1; });
  assert.equal(nextCount, 2);
  assert.equal(blockedRes.statusCode, 429);
  assert.ok(Number(blockedRes.headers["Retry-After"]) >= 1);
});

test("email delivery reports webhook failures instead of treating them as sent", async () => {
  const keys = ["SMTP_HOST", "SMTP_PORT", "SMTP_SECURE", "SMTP_USER", "SMTP_PASSWORD", "SMTP_PASS", "EMAIL_FROM", "EMAIL_WEBHOOK_URL"];
  const previousValues = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  const previousFetch = global.fetch;
  let requestBody;

  try {
    keys.forEach((key) => delete process.env[key]);
    process.env.EMAIL_WEBHOOK_URL = "https://mail.example.test/send";
    global.fetch = async (_url, options) => {
      requestBody = JSON.parse(options.body);
      return { ok: false, status: 503 };
    };

    assert.equal(isEmailDeliveryConfigured(), true);
    await assert.rejects(
      sendPasswordResetEmail("alice@example.com", "https://chat.example/reset?token=sample"),
      /HTTP 503/
    );
    assert.match(requestBody.html, /Reset password/);
    assert.match(requestBody.text, /sample/);
  } finally {
    keys.forEach((key) => {
      if (previousValues[key] === undefined) delete process.env[key];
      else process.env[key] = previousValues[key];
    });
    global.fetch = previousFetch;
  }
});

test("upload filter blocks unsafe SVG/HTML/JS uploads and permits safe images", () => {
  const imgUploader = createUploader({ imagesOnly: true, maxBytes: 1024 * 1024 });
  const check = (originalname, mimetype) =>
    new Promise((resolve) => {
      imgUploader.fileFilter({}, { originalname, mimetype }, (err, ok) => {
        resolve({ err, ok });
      });
    });

  return Promise.all([
    check("avatar.png", "image/png").then((r) => {
      assert.equal(r.err, null);
      assert.equal(r.ok, true);
    }),
    check("xss.svg", "image/svg+xml").then((r) => {
      assert.ok(r.err instanceof Error);
    }),
    check("payload.html", "text/html").then((r) => {
      assert.ok(r.err instanceof Error);
    }),
    check("script.js", "application/javascript").then((r) => {
      assert.ok(r.err instanceof Error);
    }),
  ]);
});

test("HTTP API: health and providers respond 200; protected routes fail closed with 401", async () => {
  const healthRes = await fetch(`${baseUrl}/api/health`);
  assert.equal(healthRes.status, 200);
  const healthBody = await healthRes.json();
  assert.equal(healthBody.status, "ok");

  const providersRes = await fetch(`${baseUrl}/api/auth/providers`);
  assert.equal(providersRes.status, 200);
  const providersBody = await providersRes.json();
  assert.equal(typeof providersBody.googleEnabled, "boolean");

  const protectedPaths = [
    "/api/admin/overview",
    "/api/admin/users",
    "/api/users",
    "/api/messages/chat",
    "/api/settings",
    "/api/auth/me",
  ];

  for (const p of protectedPaths) {
    const res = await fetch(`${baseUrl}${p}`);
    assert.equal(res.status, 401, `Expected 401 for unauthenticated GET ${p}, got ${res.status}`);
  }
});

test("HTTP API: cookie-authenticated mutating request without CSRF header/origin is rejected with 403", async () => {
  const signedToken = jwt.sign({ id: "507f1f77bcf86cd799439011", tv: 0 }, getJwtSecret(), { expiresIn: "5m" });
  const res = await fetch(`${baseUrl}/api/settings/privacy`, {
    method: "PUT",
    headers: {
      "Content-Type": "application/json",
      Cookie: `chatz_token=${signedToken}`,
      Origin: "https://evil.example",
    },
    body: JSON.stringify({ readReceipts: false }),
  });
  assert.equal(res.status, 403);
});

test("Socket.IO auth middleware rejects unauthenticated and forged-token handshakes", async () => {
  const middlewares = io._nsps.get("/")._fns;
  assert.ok(Array.isArray(middlewares) && middlewares.length > 0, "Expected Socket.IO auth middleware");

  const runMiddleware = (handshake) =>
    new Promise((resolve) => {
      middlewares[0]({ handshake }, (err) => resolve(err || null));
    });

  const missingTokenErr = await runMiddleware({ auth: {}, headers: {} });
  assert.ok(missingTokenErr instanceof Error);
  assert.equal(missingTokenErr.message, "Authentication required");

  const badTokenErr = await runMiddleware({ auth: { token: "invalid.jwt.token" }, headers: {} });
  assert.ok(badTokenErr instanceof Error);
  assert.equal(badTokenErr.message, "Invalid authentication token");
});

test("HTTP API: auth validation rejects invalid registration, login, forgot-password, reset-password, and unconfigured Google OAuth", async () => {
  const postJson = (path, body) =>
    fetch(`${baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const regBadEmail = await postJson("/api/auth/register", {
    username: "alice",
    email: "not-an-email",
    password: "password123",
  });
  assert.equal(regBadEmail.status, 400);

  const regMismatch = await postJson("/api/auth/register", {
    username: "alice",
    email: "alice@example.com",
    password: "password123",
    confirmPassword: "different123",
  });
  assert.equal(regMismatch.status, 400);

  const loginNoSql = await postJson("/api/auth/login", {
    email: { $ne: "" },
    password: { $ne: "" },
  });
  assert.equal(loginNoSql.status, 400);

  const forgotBadEmail = await postJson("/api/auth/forgot-password", { email: "bad" });
  assert.equal(forgotBadEmail.status, 400);

  const mailEnvKeys = [
    "SMTP_HOST",
    "SMTP_PORT",
    "SMTP_SECURE",
    "SMTP_USER",
    "SMTP_PASSWORD",
    "SMTP_PASS",
    "EMAIL_FROM",
    "EMAIL_WEBHOOK_URL",
  ];
  const previousMailEnv = Object.fromEntries(mailEnvKeys.map((key) => [key, process.env[key]]));
  try {
    mailEnvKeys.forEach((key) => delete process.env[key]);
    const forgotWithoutMail = await postJson("/api/auth/forgot-password", { email: "alice@example.com" });
    assert.equal(forgotWithoutMail.status, 503);
    assert.match((await forgotWithoutMail.json()).message, /not configured/);
  } finally {
    mailEnvKeys.forEach((key) => {
      if (previousMailEnv[key] === undefined) delete process.env[key];
      else process.env[key] = previousMailEnv[key];
    });
  }

  const resetShortPass = await postJson("/api/auth/reset-password", {
    token: "abc",
    password: "123",
    confirmPassword: "123",
  });
  assert.equal(resetShortPass.status, 400);

  const googleRes = await postJson("/api/auth/google", { credential: "dummy-id-token" });
  assert.equal(googleRes.status, process.env.GOOGLE_CLIENT_ID ? 401 : 501);
});

test("HTTP API: blocking, group, support, contacts, and legacy /api/chats endpoints reject unauthenticated calls", async () => {
  const checks = [
    ["POST", "/api/chats", { userId: "507f1f77bcf86cd799439011" }],
    ["PUT", "/api/users/block", { userId: "507f1f77bcf86cd799439011" }],
    ["PUT", "/api/users/unblock", { userId: "507f1f77bcf86cd799439011" }],
    ["PUT", "/api/users/addcontact", { userId: "507f1f77bcf86cd799439011" }],
    ["POST", "/api/messages/group", { name: "Eng", users: ["507f1f77bcf86cd799439011"] }],
    ["POST", "/api/messages/support", {}],
    ["GET", "/api/messages/support/conversations", null],
    ["POST", "/api/auth/resend-verification", {}],
  ];

  for (const [method, path, body] of checks) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
    assert.equal(res.status, 401, `Expected 401 for unauthenticated ${method} ${path}, got ${res.status}`);
  }
});

test("blocking helper: self-block check always returns non-blocked cleanly", async () => {
  const { isBlockedBetween } = require("../src/utils/blocking");
  const result = await isBlockedBetween("507f1f77bcf86cd799439011", "507f1f77bcf86cd799439011");
  assert.deepEqual(result, { blockedByA: false, blockedByB: false, eitherBlocked: false });
});
