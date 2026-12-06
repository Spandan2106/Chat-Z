const express = require("express");
const router = express.Router();
const auth = require("../middlewares/auth.middleware");
const {
  getSettings,
  updateAppearance,
  updateNotifications,
  updatePrivacy,
  updateSecurity,
  updateChatHistory,
  getStorageStats,
  revokeAllSessions,
} = require("../controllers/settings.controller");

router.get("/", auth, getSettings);
router.get("/storage", auth, getStorageStats);
router.put("/appearance", auth, updateAppearance);
router.put("/notifications", auth, updateNotifications);
router.put("/privacy", auth, updatePrivacy);
router.put("/security", auth, updateSecurity);
router.put("/chat-history", auth, updateChatHistory);
router.post("/revoke-sessions", auth, revokeAllSessions);

module.exports = router;
