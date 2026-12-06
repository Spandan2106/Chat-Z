const crypto = require("crypto");
const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const COOKIE_NAME = "chatz_token";

function getUserRole(user) {
  if (!user) return "user";
  if (user.role === "support" || (user.email && user.email.toLowerCase() === "customercare@gmail.com")) {
    return "support";
  }
  if (user.role === "admin" || user.isAdmin) {
    return "admin";
  }
  return "user";
}

function serializeUser(user) {
  if (!user) return null;
  const obj = typeof user.toObject === "function" ? user.toObject() : { ...user };
  const role = getUserRole(obj);
  return {
    _id: obj._id,
    username: obj.username,
    email: obj.email,
    avatar: obj.avatar || "",
    about: obj.about || "",
    country: obj.country || "",
    isAdmin: role === "admin" || Boolean(obj.isAdmin),
    role,
    isSuspended: Boolean(obj.isSuspended),
    isEmailVerified: Boolean(obj.isEmailVerified),
    lastSeen: obj.lastSeen,
    createdAt: obj.createdAt,
  };
}

function isCleanString(value, maxLen = 500) {
  return typeof value === "string" && value.length <= maxLen;
}

function isValidEmail(email) {
  if (!isCleanString(email, 254)) return false;
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

function isValidObjectId(id) {
  return typeof id === "string" && mongoose.Types.ObjectId.isValid(id);
}

function hashToken(rawToken) {
  return crypto.createHash("sha256").update(String(rawToken)).digest("hex");
}

function generateSecureToken() {
  return crypto.randomBytes(32).toString("hex");
}

async function verifyPassword(plain, stored) {
  if (typeof plain !== "string" || typeof stored !== "string" || !stored) {
    return false;
  }
  // Support existing bcrypt hashes and preserve legacy records safely
  if (stored.startsWith("$2a$") || stored.startsWith("$2b$") || stored.startsWith("$2y$")) {
    return bcrypt.compare(plain, stored);
  }
  const a = Buffer.from(plain);
  const b = Buffer.from(stored);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

function parseCookies(cookieHeader) {
  const cookies = {};
  if (!cookieHeader || typeof cookieHeader !== "string") return cookies;
  cookieHeader.split(";").forEach((part) => {
    const idx = part.indexOf("=");
    if (idx > 0) {
      const key = part.slice(0, idx).trim();
      const val = part.slice(idx + 1).trim();
      cookies[key] = decodeURIComponent(val);
    }
  });
  return cookies;
}

function isSecureRequest(req) {
  return Boolean(
    req.secure ||
      req.headers["x-forwarded-proto"] === "https" ||
      process.env.NODE_ENV === "production"
  );
}

function setAuthCookie(req, res, token) {
  const maxAge = 7 * 24 * 60 * 60;
  const secure = isSecureRequest(req);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(token)}`,
    "Path=/",
    "HttpOnly",
    `Max-Age=${maxAge}`,
  ];
  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

function clearAuthCookie(req, res) {
  const secure = isSecureRequest(req);
  const parts = [`${COOKIE_NAME}=`, "Path=/", "HttpOnly", "Max-Age=0"];
  if (secure) {
    parts.push("Secure", "SameSite=None", "Partitioned");
  } else {
    parts.push("SameSite=Lax");
  }
  res.setHeader("Set-Cookie", parts.join("; "));
}

module.exports = {
  COOKIE_NAME,
  getUserRole,
  serializeUser,
  isCleanString,
  isValidEmail,
  isValidObjectId,
  hashToken,
  generateSecureToken,
  verifyPassword,
  parseCookies,
  setAuthCookie,
  clearAuthCookie,
};
