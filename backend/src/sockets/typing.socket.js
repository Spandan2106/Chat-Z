const Chat = require("../models/Chat.model");
const { isValidObjectId } = require("../utils/authHelpers");
const { isBlockedBetween } = require("../utils/blocking");

module.exports = (io, socket) => {
  const user = socket.user;
  if (!user || !user._id) return;

  async function canEmitTyping(chatId) {
    if (!isValidObjectId(String(chatId || ""))) return false;
    const chat = await Chat.findById(chatId).select("_id users isGroupChat isSupportChat").lean();
    if (!chat) return false;
    const isMember = (chat.users || []).some((u) => String(u) === user._id);
    const isStaffSupport = chat.isSupportChat && (user.role === "support" || user.role === "admin");
    if (!isMember && !isStaffSupport) return false;

    if (!chat.isGroupChat && !chat.isSupportChat) {
      const other = (chat.users || []).find((u) => String(u) !== user._id);
      if (other) {
        const blockState = await isBlockedBetween(user._id, other);
        if (blockState.eitherBlocked) return false;
      }
    }
    return true;
  }

  socket.on("typing", async (data) => {
    const chatId = data?.chatId;
    try {
      if (!(await canEmitTyping(chatId))) return;
      socket.to(String(chatId)).emit("user-typing", {
        username: user.username,
        userId: user._id,
        chatId: String(chatId),
      });
    } catch {
      // ignore
    }
  });

  socket.on("stop-typing", async (data) => {
    const chatId = data?.chatId;
    try {
      if (!(await canEmitTyping(chatId))) return;
      socket.to(String(chatId)).emit("stop-typing", {
        userId: user._id,
        chatId: String(chatId),
      });
    } catch {
      // ignore
    }
  });
};
