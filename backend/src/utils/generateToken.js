const jwt = require("jsonwebtoken");
const getJwtSecret = require("./jwtSecret");

module.exports = (id, tokenVersion = 0) =>
  jwt.sign({ id, tv: tokenVersion }, getJwtSecret(), { expiresIn: "7d" });
