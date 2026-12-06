const Message = require("../models/Message.model");
const Chat = require("../models/Chat.model");
const User = require("../models/User.model");
const { isValidObjectId, isCleanString } = require("../utils/authHelpers");
const { isBlockedBetween } = require("../utils/blocking");

async function canAccessChat(chat, socketUser) {
  if (!chat || !socketUser) return false;
  const uid = String(socketUser._id);
  const isMember = (chat.users || []).some((u) => String(u._id || u) === uid);
  if (isMember) return true;
  if (chat.isSupportChat && (socketUser.role === "support" || socketUser.role === "admin")) {
    return true;
  }
  return false;
}

module.exports = (io, socket) => {
  const userId = socket.user?._id;
  if (!userId) return;

  socket.on("setup", (_ignoredClientData, ack) => {
    socket.join(userId);
    socket.emit("connected");
    if (typeof ack === "function") ack({ ok: true, userId });
  });

  // Verify room membership before joining a chat room
  socket.on("join-chat", async (room, ack) => {
    const chatId = typeof room === "object" ? room?.chatId : room;
    if (!isValidObjectId(String(chatId || ""))) {
      if (typeof ack === "function") ack({ ok: false, error: "Invalid chat ID" });
      return;
    }
    try {
      const chat = await Chat.findById(chatId).select("_id users isSupportChat").lean();
      if (!(await canAccessChat(chat, socket.user))) {
        if (typeof ack === "function") ack({ ok: false, error: "Not authorized for this room" });
        return;
      }
      socket.join(String(chatId));
      if (typeof ack === "function") ack({ ok: true, chatId: String(chatId) });
    } catch {
      if (typeof ack === "function") ack({ ok: false, error: "Failed to join room" });
    }
  });

  socket.on("leave-chat", (room) => {
    if (typeof room === "string" && isValidObjectId(room)) {
      socket.leave(room);
    }
  });

  // Support both REST-originated notifications (ignored for duplicate broadcast since REST emits)
  // and direct socket-originated messages with full authorization & blocking enforcement
  socket.on("send-message", async (data, ack) => {
    try {
      if (!data) {
        if (typeof ack === "function") ack({ ok: false, error: "Empty payload" });
        return;
      }

      // If client passes an already-persisted message created by REST POST /api/messages,
      // do not double-broadcast because REST controller already broadcast it authoritatively.
      if (data._id) {
        if (typeof ack === "function") ack({ ok: true, deduplicated: true });
        return;
      }

      const { content, chatId, replyTo } = data;
      if (!isValidObjectId(String(chatId || "")) || !isCleanString(content, 5000) || !content.trim()) {
        if (typeof ack === "function") ack({ ok: false, error: "Invalid chatId or message content" });
        return;
      }

      const chat = await Chat.findById(chatId).populate("users", "_id username email role isAdmin");
      if (!(await canAccessChat(chat, socket.user))) {
        const err = "Not authorized to send messages in this conversation";
        socket.emit("error", { message: err });
        if (typeof ack === "function") ack({ ok: false, error: err });
        return;
      }

      // Enforce mutual blocking for direct chats
      if (!chat.isGroupChat && !chat.isSupportChat) {
        const recipient = (chat.users || []).find((u) => String(u._id) !== userId);
        if (recipient) {
          const blockState = await isBlockedBetween(userId, recipient._id);
          if (blockState.eitherBlocked) {
            const err = blockState.blockedByA
              ? "You have blocked this user."
              : "You cannot message this user.";
            socket.emit("error", { message: err });
            if (typeof ack === "function") ack({ ok: false, error: err });
            return;
          }
        }
      }

      // Create authoritative message with verified socket.user._id
      let message = await Message.create({
        sender: userId,
        content: content.trim(),
        chatId,
        replyTo: isValidObjectId(String(replyTo || "")) ? replyTo : undefined,
        status: "delivered",
        readBy: [userId],
      });

      message = await message.populate("sender", "username avatar email role isAdmin");
      message = await message.populate("chatId");
      if (message.replyTo) {
        message = await message.populate({
          path: "replyTo",
          populate: { path: "sender", select: "username avatar" },
        });
      }
      message = await User.populate(message, {
        path: "chatId.users",
        select: "username avatar email role isAdmin",
      });

      await Chat.findByIdAndUpdate(chatId, { latestMessage: message._id });

      const chatIdStr = String(chatId);
      io.to(chatIdStr).emit("message received", message);

      (chat.users || []).forEach((u) => {
        const uid = String(u._id);
        io.to(uid).emit("message received", message);
        io.to(uid).emit("chat-updated", {
          chatId: chatIdStr,
          latestMessage: message,
          updatedAt: new Date(),
        });
      });

      if (chat.isSupportChat) {
        io.to("support-agents").emit("message received", message);
        io.to("support-agents").emit("support:conversation-updated", {
          chatId: chatIdStr,
          latestMessage: message,
          updatedAt: new Date(),
        });
      }

      if (typeof ack === "function") ack({ ok: true, message });
    } catch (error) {
      socket.emit("error", { message: "Failed to send message" });
      if (typeof ack === "function") ack({ ok: false, error: "Failed to send message" });
    }
  });

  // Mark messages seen (authorized members only)
  socket.on("seen-message", async ({ messageId, chatId }) => {
    if (!isValidObjectId(String(chatId || ""))) return;
    try {
      const chat = await Chat.findById(chatId).select("_id users isSupportChat").lean();
      if (!(await canAccessChat(chat, socket.user))) return;

      if (isValidObjectId(String(messageId || ""))) {
        await Message.findByIdAndUpdate(messageId, {
          $set: { status: "seen" },
          $addToSet: { readBy: userId },
        });
        io.to(String(chatId)).emit("message-seen", { messageId, chatId: String(chatId), readerId: userId });
      }
    } catch {
      // non-fatal
    }
  });
};
