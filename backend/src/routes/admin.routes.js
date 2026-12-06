const router = require("express").Router();
const protect = require("../middlewares/auth.middleware");
const { admin } = require("../middlewares/admin.middleware");
const {
  getOverview,
  getUsersPaginated,
  updateUserStatus,
  getReports,
  updateReportStatus,
} = require("../controllers/admin.controller");

router.use(protect, admin);

router.get("/overview", getOverview);
router.get("/users", getUsersPaginated);
router.put("/users/:id/status", updateUserStatus);
router.get("/reports", getReports);
router.put("/reports/:id/status", updateReportStatus);

module.exports = router;
