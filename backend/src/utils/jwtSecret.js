const crypto = require("crypto");

let ephemeralSecret;

function getJwtSecret() {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (!ephemeralSecret) {
    ephemeralSecret = crypto.randomBytes(32).toString("hex");
    console.warn("[AI Studio] JWT_SECRET not set — using ephemeral runtime secret");
  }
  return ephemeralSecret;
}

module.exports = getJwtSecret;
