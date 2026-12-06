const { getUserRole } = require("../utils/authHelpers");

const admin = (req, res, next) => {
  if (req.user && getUserRole(req.user) === "admin") {
    return next();
  }
  return res.status(403).json({ message: "Not authorized as administrator", error: "Not authorized as admin" });
};

const supportOrAdmin = (req, res, next) => {
  const role = req.user ? getUserRole(req.user) : "user";
  if (role === "support" || role === "admin") {
    return next();
  }
  return res.status(403).json({ message: "Not authorized for customer support access", error: "Not authorized" });
};

module.exports = admin;
module.exports.admin = admin;
module.exports.supportOrAdmin = supportOrAdmin;
