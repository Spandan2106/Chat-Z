const jwt = require("jsonwebtoken");
const getJwtSecret = require("./jwtSecret");

module.exports = (id) =>
  jwt.sign({ id }, getJwtSecret(), { expiresIn: "7d" });
