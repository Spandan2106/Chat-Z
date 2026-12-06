const router = require("express").Router();
const {
  getUsers,
  updateProfile,
  deleteUser,
  addContact,
  getContacts,
  removeContact,
  blockUser,
  unblockUser,
  getBlockedUsers,
  toggleMute,
  reportUser,
  toggleStarMessage,
  uploadPicture,
  deleteAccount,
  changePassword,
  authAdmin,
  authSupport,
  createTicket,
  getTickets,
  replyTicket,
  updateTicketStatus,
  markTicketRead,
} = require("../controllers/user.controller");
const protect = require("../middlewares/auth.middleware");
const { admin, supportOrAdmin } = require("../middlewares/admin.middleware");
const { authRateLimiter } = require("../middlewares/rateLimit.middleware");
const { createUploader } = require("../utils/upload");

const avatarUpload = createUploader({ imagesOnly: true, maxBytes: 5 * 1024 * 1024 });

router.get("/", protect, getUsers);
router.get("/contacts", protect, getContacts);
router.get("/blocked", protect, getBlockedUsers);
router.put("/addcontact", protect, addContact);
router.put("/removecontact", protect, removeContact);
router.put("/block", protect, blockUser);
router.put("/unblock", protect, unblockUser);
router.put("/mute", protect, toggleMute);
router.put("/star", protect, toggleStarMessage);
router.post("/report", protect, reportUser);
router.put("/profile", protect, updateProfile);
router.put("/profile-pic", protect, avatarUpload.single("avatar"), uploadPicture);
router.put("/change-password", protect, changePassword);
router.delete("/account", protect, deleteAccount);

router.post("/admin-login", authRateLimiter, authAdmin);
router.post("/support-login", authRateLimiter, authSupport);

router.post("/tickets", protect, createTicket);
router.get("/tickets", protect, getTickets);
router.put("/tickets/reply", protect, replyTicket);
router.put("/tickets/:id/status", protect, supportOrAdmin, updateTicketStatus);
router.put("/tickets/:id/read", protect, markTicketRead);

router.delete("/:id", protect, admin, deleteUser);

module.exports = router;