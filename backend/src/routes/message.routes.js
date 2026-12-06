const express = require("express");
const {
  allMessages,
  sendMessage,
  editMessage,
  reactMessage,
  fetchChats,
  accessChat,
  accessSupportChat,
  getSupportConversations,
  updateSupportChatStatus,
  createGroupChat,
  renameGroup,
  updateGroupAvatar,
  addToGroup,
  removeFromGroup,
  leaveGroup,
  toggleGroupModerator,
  deleteChatHistory,
  clearAllMessages,
  deleteAllChats,
  deleteForMe,
  deleteForEveryone,
  deleteGroup,
  transferGroupAdmin,
  markMessagesAsRead,
  sendMediaMessage,
  searchGroups,
} = require("../controllers/message.controller");
const protect = require("../middlewares/auth.middleware");
const { supportOrAdmin } = require("../middlewares/admin.middleware");
const { createUploader } = require("../utils/upload");

const mediaUpload = createUploader({ imagesOnly: false, maxBytes: 15 * 1024 * 1024 });
const groupAvatarUpload = createUploader({ imagesOnly: true, maxBytes: 5 * 1024 * 1024 });
const router = express.Router();

// Specific routes MUST come before parameterized routes (/:chatId)
router.route("/chat").post(protect, accessChat);
router.route("/chat").get(protect, fetchChats);
router.route("/chats/all").delete(protect, deleteAllChats);
router.route("/clear-all").delete(protect, clearAllMessages);

// Support routes
router.post("/support", protect, accessSupportChat);
router.get("/support/conversations", protect, supportOrAdmin, getSupportConversations);
router.put("/support/:chatId/status", protect, supportOrAdmin, updateSupportChatStatus);

// Group routes
router.route("/groups").get(protect, searchGroups);
router.route("/group").post(protect, createGroupChat);
router.route("/grouprename").put(protect, renameGroup);
router.route("/group/details").put(protect, renameGroup);
router.route("/group/avatar").put(protect, groupAvatarUpload.single("avatar"), updateGroupAvatar);
router.route("/groupadd").put(protect, addToGroup);
router.route("/groupremove").put(protect, removeFromGroup);
router.route("/group/leave").put(protect, leaveGroup);
router.route("/group/moderator").put(protect, toggleGroupModerator);
router.route("/group/admin").put(protect, transferGroupAdmin);
router.route("/group/:chatId").delete(protect, deleteGroup);

router.route("/read").put(protect, markMessagesAsRead);
router.route("/media").post(protect, mediaUpload.single("file"), sendMediaMessage);

// Message operations
router.route("/:messageId/react").put(protect, reactMessage);
router.route("/:messageId/delete-for-me").delete(protect, deleteForMe);
router.route("/:messageId/delete-for-everyone").delete(protect, deleteForEveryone);
router.route("/:messageId").put(protect, editMessage);

// Parameterized routes
router.route("/:chatId").get(protect, allMessages);
router.route("/:chatId").delete(protect, deleteChatHistory);

// Root route
router.route("/").post(protect, sendMessage);

module.exports = router;