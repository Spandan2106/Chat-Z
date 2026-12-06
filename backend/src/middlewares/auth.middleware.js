const jwt = require("jsonwebtoken");
const User = require("../models/User.model");
const getJwtSecret = require("../utils/jwtSecret");
const { COOKIE_NAME, parseCookies, getUserRole } = require("../utils/authHelpers");

const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

function extractToken(req) {
  if (req.headers.authorization && req.headers.authorization.startsWith("Bearer ")) {
    return { token: req.headers.authorization.split(" ")[1], source: "header" };
  }
  const cookies = parseCookies(req.headers.cookie);
  if (cookies[COOKIE_NAME]) {
    return { token: cookies[COOKIE_NAME], source: "cookie" };
  }
  return { token: null, source: null };
}

const protect = async (req, res, next) => {
  const { token, source } = extractToken(req);

  if (!token) {
    return res.status(401).json({ message: "Not authorized, no token" });
  }

  // CSRF check for cookie-authenticated mutating requests
  if (source === "cookie" && MUTATING_METHODS.has(req.method)) {
    const requestedWith = req.headers["x-requested-with"];
    const origin = req.headers.origin;
    const host = req.headers["x-forwarded-host"] || req.headers.host;
    let originMatches = false;
    if (origin && host) {
      try {
        originMatches = new URL(origin).host === host;
      } catch {
        originMatches = false;
      }
    }
    if (requestedWith !== "XMLHttpRequest" && !originMatches) {
      return res.status(403).json({ message: "Cross-site request blocked" });
    }
  }

  try {
    const decoded = jwt.verify(token, getJwtSecret());
    if (require("mongoose").connection.readyState !== 1) {
      return res.status(503).json({ message: "Service temporarily unavailable (database offline)" });
    }
    const user = await User.findById(decoded.id).select(
      "-password -resetPasswordTokenHash -emailVerificationTokenHash"
    );

    if (!user) {
      return res.status(401).json({ message: "Not authorized, user not found" });
    }

    if (user.isSuspended) {
      return res.status(403).json({ message: "Your account has been suspended. Contact support." });
    }

    if (typeof decoded.tv === "number" && typeof user.tokenVersion === "number" && decoded.tv !== user.tokenVersion) {
      return res.status(401).json({ message: "Session expired. Please sign in again." });
    }

    req.user = user;
    req.userRole = getUserRole(user);
    next();
  } catch (error) {
    return res.status(401).json({ message: "Not authorized, token failed" });
  }
};

module.exports = protect;
module.exports.extractToken = extractToken;