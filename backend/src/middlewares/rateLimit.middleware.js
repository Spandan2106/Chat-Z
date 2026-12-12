function createRateLimiter({ windowMs = 60 * 1000, max = 100, message = "Too many requests, please try again later." } = {}) {
  const buckets = new Map();

  // Periodic cleanup to avoid memory growth
  const cleanupTimer = setInterval(() => {
    const now = Date.now();
    for (const [key, timestamps] of buckets.entries()) {
      const fresh = timestamps.filter((t) => now - t < windowMs);
      if (fresh.length === 0) {
        buckets.delete(key);
      } else {
        buckets.set(key, fresh);
      }
    }
  }, Math.max(windowMs, 60 * 1000));
  if (cleanupTimer.unref) cleanupTimer.unref();

  return (req, res, next) => {
    // Express derives req.ip from the configured trust-proxy chain. Do not
    // trust the raw header here: clients can spoof its first entry.
    const ip = req.ip || req.socket?.remoteAddress || "unknown";
    const now = Date.now();
    const list = (buckets.get(ip) || []).filter((t) => now - t < windowMs);

    if (list.length >= max) {
      res.setHeader("Retry-After", String(Math.ceil(windowMs / 1000)));
      return res.status(429).json({ message, error: message });
    }

    list.push(now);
    buckets.set(ip, list);
    next();
  };
}

const apiRateLimiter = createRateLimiter({
  windowMs: 60 * 1000,
  max: 240,
  message: "Too many requests from this IP, please try again shortly.",
});

const authRateLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 30,
  message: "Too many authentication attempts. Please try again in 15 minutes.",
});

const passwordResetLimiter = createRateLimiter({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: "Too many password reset requests. Please try again later.",
});

module.exports = apiRateLimiter;
module.exports.createRateLimiter = createRateLimiter;
module.exports.apiRateLimiter = apiRateLimiter;
module.exports.authRateLimiter = authRateLimiter;
module.exports.passwordResetLimiter = passwordResetLimiter;
