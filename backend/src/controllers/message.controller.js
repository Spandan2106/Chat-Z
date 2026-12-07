const Message = require("../models/Message.model");
const User = require("../models/User.model");
const Chat = require("../models/Chat.model");
const { getUserRole, isCleanString, isValidObjectId } = require("../utils/authHelpers");
const { isBlockedBetween } = require("../utils/blocking");

function isChatMember(chat, userId) {
  const target = String(userId);
  return (chat.users || []).some((u) => String(u._id || u) === target);
}

function isGroupAdmin(chat, userId) {
  return Boolean(chat.groupAdmin && String(chat.groupAdmin._id || chat.groupAdmin) === String(userId));
}

function isGroupManager(chat, userId) {
  if (isGroupAdmin(chat, userId)) return true;
  return (chat.moderators || []).some((m) => String(m._id || m) === String(userId));
}

async function populateChat(chatId) {
  return Chat.findById(chatId)
    .populate("users", "username email avatar about country role isAdmin lastSeen")
    .populate("groupAdmin", "username email avatar")
    .populate("moderators", "username email avatar")
    .populate({
      path: "latestMessage",
      populate: { path: "sender", select: "username avatar email role isAdmin" },
    });
}

async function populateMessage(messageDoc) {
  let msg = await messageDoc.populate("sender", "username avatar email role isAdmin");
  msg = await msg.populate("chatId");
  if (msg.replyTo) {
    msg = await msg.populate({
      path: "replyTo",
      populate: { path: "sender", select: "username avatar" },
    });
  }
  msg = await User.populate(msg, {
    path: "chatId.users",
    select: "username avatar email role isAdmin lastSeen",
  });
  return msg;
}

function emitMessageToChat(io, chat, message) {
  if (!io || !chat) return;
  const chatIdStr = String(chat._id);
  const emittedRooms = new Set([chatIdStr]);
  io.to(chatIdStr).emit("message received", message);

  const isSupport =
    Boolean(chat.isSupportChat) ||
    (chat.users || []).some(
      (u) =>
        (u.email && u.email.toLowerCase() === "customercare@gmail.com") ||
        u.role === "support"
    );

  (chat.users || []).forEach((u) => {
    const uid = String(u._id || u);
    if (!emittedRooms.has(uid)) {
      emittedRooms.add(uid);
      io.to(uid).emit("message received", message);
    }
    io.to(uid).emit("chat-updated", {
      chatId: chatIdStr,
      latestMessage: message,
      updatedAt: new Date(),
    });
  });

  if (isSupport) {
    io.to("support-agents").emit("message received", message);
    io.to("support-agents").emit("support:conversation-updated", {
      chatId: chatIdStr,
      latestMessage: message,
      updatedAt: new Date(),
    });
  }
}

async function checkDirectChatAccess(chat, senderId, callerRole) {
  if (!chat) return { ok: false, status: 404, message: "Conversation not found" };
  const isStaffSupport = chat.isSupportChat && (callerRole === "support" || callerRole === "admin");
  if (!isChatMember(chat, senderId) && !isStaffSupport) {
    return { ok: false, status: 403, message: "You are not a member of this conversation" };
  }

  if (!chat.isGroupChat && !chat.isSupportChat) {
    const otherUser = (chat.users || []).find((u) => String(u._id || u) !== String(senderId));
    if (otherUser) {
      const blockState = await isBlockedBetween(senderId, otherUser._id || otherUser);
      if (blockState.blockedByA) {
        return {
          ok: false,
          status: 403,
          message: "You have blocked this user. Unblock them to send messages.",
        };
      }
      if (blockState.blockedByB) {
        return {
          ok: false,
          status: 403,
          message: "You cannot message this user because they have blocked you.",
        };
      }
    }
  }
  return { ok: true };
}

exports.sendMediaMessage = async (req, res) => {
  try {
    const { chatId } = req.body || {};
    if (!isValidObjectId(chatId)) {
      return res.status(400).json({ message: "Valid chatId is required" });
    }
    if (!req.file) {
      return res.status(400).json({ message: "No file uploaded" });
    }

    const chat = await Chat.findById(chatId).populate("users", "username email avatar role isAdmin");
    const access = await checkDirectChatAccess(chat, req.user._id, getUserRole(req.user));
    if (!access.ok) {
      return res.status(access.status).json({ message: access.message });
    }

    // If a support agent replies to an open support chat they weren't yet listed in, add them
    if (chat.isSupportChat && !isChatMember(chat, req.user._id)) {
      chat.users.push(req.user._id);
      await chat.save();
    }

    const contentPath = `/uploads/${req.file.filename}`;
    let type = "file";
    if (req.file.mimetype.startsWith("image/")) type = "image";
    else if (req.file.mimetype.startsWith("audio/")) type = "audio";
    else if (req.file.mimetype.startsWith("video/")) type = "video";

    let message = await Message.create({
      sender: req.user._id,
      content: contentPath,
      fileName: req.file.originalname || req.file.filename,
      chatId,
      type,
      status: "delivered",
      readBy: [req.user._id],
    });
    message = await populateMessage(message);

    await Chat.findByIdAndUpdate(chatId, {
      latestMessage: message._id,
      ...(chat.isSupportChat && getUserRole(req.user) === "user" ? { supportStatus: "open" } : {}),
    });

    emitMessageToChat(req.app.get("io"), chat, message);
    res.status(201).json(message);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to send media message" });
  }
};

exports.sendMessage = async (req, res) => {
  const { content, chatId, replyTo, isForwarded, type } = req.body || {};

  if (!isValidObjectId(chatId) || !isCleanString(content, 5000) || !content.trim()) {
    return res.status(400).json({ message: "Valid chatId and non-empty content are required" });
  }

  try {
    const chat = await Chat.findById(chatId).populate("users", "username email avatar role isAdmin");
    const callerRole = getUserRole(req.user);
    const access = await checkDirectChatAccess(chat, req.user._id, callerRole);
    if (!access.ok) {
      return res.status(access.status).json({ message: access.message });
    }

    if (chat.isSupportChat && !isChatMember(chat, req.user._id)) {
      chat.users.push(req.user._id);
      await chat.save();
    }

    const validReplyTo = isValidObjectId(replyTo) ? replyTo : undefined;
    const safeType = ["text", "image", "file", "audio", "video"].includes(type) ? type : "text";

    let message = await Message.create({
      sender: req.user._id,
      content: content.trim(),
      chatId,
      type: safeType,
      status: "delivered",
      isForwarded: Boolean(isForwarded),
      replyTo: validReplyTo,
      readBy: [req.user._id],
    });

    message = await populateMessage(message);

    await Chat.findByIdAndUpdate(chatId, {
      latestMessage: message._id,
      ...(chat.isSupportChat && callerRole === "user" ? { supportStatus: "open" } : {}),
    });

    emitMessageToChat(req.app.get("io"), chat, message);
    res.status(201).json(message);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to send message" });
  }
};

exports.editMessage = async (req, res) => {
  const { messageId } = req.params;
  const { content } = req.body || {};
  if (!isValidObjectId(messageId) || !isCleanString(content, 5000) || !content.trim()) {
    return res.status(400).json({ message: "Valid message ID and content are required" });
  }

  try {
    const message = await Message.findById(messageId);
    if (!message || message.isDeleted) {
      return res.status(404).json({ message: "Message not found" });
    }
    if (String(message.sender) !== String(req.user._id)) {
      return res.status(403).json({ message: "You can only edit your own messages" });
    }
    if (message.type !== "text") {
      return res.status(400).json({ message: "Only text messages can be edited" });
    }

    message.content = content.trim();
    message.isEdited = true;
    message.editedAt = new Date();
    await message.save();

    const populated = await populateMessage(message);
    const chat = await Chat.findById(message.chatId).select("isSupportChat").lean();
    const io = req.app.get("io");
    if (io) {
      io.to(String(message.chatId)).emit("message-updated", populated);
      if (chat?.isSupportChat) {
        io.to("support-agents").emit("message-updated", populated);
      }
    }

    res.json(populated);
  } catch (error) {
    res.status(400).json({ message: "Failed to edit message" });
  }
};

exports.reactMessage = async (req, res) => {
  const { messageId } = req.params;
  const { emoji } = req.body || {};
  if (!isValidObjectId(messageId) || !isCleanString(emoji, 16) || !emoji.trim()) {
    return res.status(400).json({ message: "Valid message ID and emoji are required" });
  }

  try {
    const message = await Message.findById(messageId);
    if (!message || message.isDeleted) {
      return res.status(404).json({ message: "Message not found" });
    }

    const chat = await Chat.findById(message.chatId);
    const role = getUserRole(req.user);
    const isStaffSupport = chat?.isSupportChat && (role === "support" || role === "admin");
    if (!chat || (!isChatMember(chat, req.user._id) && !isStaffSupport)) {
      return res.status(403).json({ message: "Not authorized to react in this conversation" });
    }

    const cleanEmoji = emoji.trim();
    const existingIdx = (message.reactions || []).findIndex(
      (r) => String(r.userId) === String(req.user._id) && r.emoji === cleanEmoji
    );
    if (existingIdx >= 0) {
      message.reactions.splice(existingIdx, 1);
    } else {
      message.reactions.push({ emoji: cleanEmoji, userId: req.user._id });
    }
    await message.save();

    const populated = await populateMessage(message);
    const io = req.app.get("io");
    if (io) {
      io.to(String(message.chatId)).emit("message-updated", populated);
      if (chat.isSupportChat) {
        io.to("support-agents").emit("message-updated", populated);
      }
    }
    res.json(populated);
  } catch (error) {
    res.status(400).json({ message: "Failed to update reaction" });
  }
};

exports.allMessages = async (req, res) => {
  const { chatId } = req.params;
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Invalid chat ID" });
  }

  try {
    const chat = await Chat.findById(chatId).select("users isSupportChat").lean();
    if (!chat) return res.status(404).json({ message: "Conversation not found" });

    const role = getUserRole(req.user);
    const isStaffSupport = chat.isSupportChat && (role === "support" || role === "admin");
    if (!isChatMember(chat, req.user._id) && !isStaffSupport) {
      return res.status(403).json({ message: "Not authorized to view this conversation" });
    }

    const requestedLimit = Number(req.query.limit);
    const limit = Number.isFinite(requestedLimit) && requestedLimit > 0
      ? Math.min(Math.floor(requestedLimit), 100)
      : 50;
    const { beforeCreatedAt, beforeId } = req.query;
    const hasCursor = beforeCreatedAt !== undefined || beforeId !== undefined;
    if (
      hasCursor &&
      (
        typeof beforeCreatedAt !== "string" ||
        typeof beforeId !== "string" ||
        !isValidObjectId(beforeId) ||
        Number.isNaN(Date.parse(beforeCreatedAt))
      )
    ) {
      return res.status(400).json({ message: "Invalid pagination cursor" });
    }

    const filter = {
      chatId,
      deletedFor: { $ne: req.user._id },
    };
    if (hasCursor) {
      const cursorDate = new Date(beforeCreatedAt);
      filter.$or = [
        { createdAt: { $lt: cursorDate } },
        { createdAt: cursorDate, _id: { $lt: beforeId } },
      ];
    }

    const results = await Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(limit + 1)
      .select("chatId sender content fileName type status replyTo reactions isEdited editedAt isDeleted isForwarded createdAt updatedAt")
      .populate("sender", "username avatar email role isAdmin")
      .populate({
        path: "replyTo",
        select: "content isDeleted sender",
        populate: { path: "sender", select: "username avatar" },
      })
      .lean();

    const hasMore = results.length > limit;
    const page = results.slice(0, limit);
    const oldestMessage = page[page.length - 1];
    const nextCursor = hasMore && oldestMessage
      ? {
          beforeCreatedAt: oldestMessage.createdAt,
          beforeId: oldestMessage._id,
        }
      : null;

    res.json({
      messages: page.reverse(),
      hasMore,
      nextCursor,
    });
  } catch (error) {
    console.error("Get messages error:", error);
    res.status(500).json({ message: "Failed to fetch messages" });
  }
};

exports.accessChat = async (req, res) => {
  const { userId } = req.body || {};
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "Valid userId is required" });
  }
  if (String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: "Cannot start a direct chat with yourself" });
  }

  try {
    const targetUser = await User.findById(userId).select("username email role isAdmin");
    if (!targetUser) {
      return res.status(404).json({ message: "User not found" });
    }

    const isSupportTarget =
      targetUser.role === "support" || targetUser.email.toLowerCase() === "customercare@gmail.com";

    const existing = await Chat.findOne({
      isGroupChat: false,
      $and: [
        { users: { $elemMatch: { $eq: req.user._id } } },
        { users: { $elemMatch: { $eq: userId } } },
      ],
    })
      .populate("users", "username email avatar about country role isAdmin lastSeen")
      .populate({
        path: "latestMessage",
        populate: { path: "sender", select: "username avatar email role isAdmin" },
      });

    if (existing) {
      if (isSupportTarget && !existing.isSupportChat) {
        existing.isSupportChat = true;
        await existing.save();
      }
      return res.json(existing);
    }

    // Enforce blocking before initiating a new direct conversation
    if (!isSupportTarget) {
      const blockState = await isBlockedBetween(req.user._id, userId);
      if (blockState.blockedByA) {
        return res.status(403).json({
          message: "You have blocked this user. Unblock them to start a conversation.",
        });
      }
      if (blockState.blockedByB) {
        return res.status(403).json({
          message: "Cannot start a conversation with this user.",
        });
      }
    }

    const createdChat = await Chat.create({
      chatName: isSupportTarget ? "Customer Support" : "sender",
      isGroupChat: false,
      isSupportChat: isSupportTarget,
      supportStatus: "open",
      users: [req.user._id, userId],
    });

    const fullChat = await populateChat(createdChat._id);
    const io = req.app.get("io");
    if (io) {
      io.in(String(req.user._id)).socketsJoin(String(createdChat._id));
      io.in(String(userId)).socketsJoin(String(createdChat._id));
      if (isSupportTarget) {
        io.to("support-agents").emit("support:conversation-updated", { chat: fullChat });
      }
    }

    res.status(200).json(fullChat);
  } catch (error) {
    res.status(500).json({ message: "Server error accessing chat" });
  }
};

exports.accessSupportChat = async (req, res) => {
  try {
    const supportAgent = await User.findOne({
      $or: [{ role: "support" }, { email: "customercare@gmail.com" }],
    }).select("_id username email avatar role");

    let chat = await Chat.findOne({
      isSupportChat: true,
      users: req.user._id,
    });

    if (!chat) {
      const users = [req.user._id];
      if (supportAgent && String(supportAgent._id) !== String(req.user._id)) {
        users.push(supportAgent._id);
      }
      chat = await Chat.create({
        chatName: `Support — ${req.user.username}`,
        isGroupChat: false,
        isSupportChat: true,
        supportStatus: "open",
        users,
      });
    } else if (supportAgent && !isChatMember(chat, supportAgent._id)) {
      chat.users.push(supportAgent._id);
      await chat.save();
    }

    const fullChat = await populateChat(chat._id);
    const io = req.app.get("io");
    if (io) {
      io.in(String(req.user._id)).socketsJoin(String(chat._id));
      io.to("support-agents").emit("support:conversation-updated", { chat: fullChat });
    }
    res.json(fullChat);
  } catch (error) {
    res.status(500).json({ message: "Failed to access support conversation" });
  }
};

exports.getSupportConversations = async (req, res) => {
  try {
    const supportUsers = await User.find({
      $or: [{ role: "support" }, { email: "customercare@gmail.com" }],
    })
      .select("_id")
      .lean();
    const supportIds = supportUsers.map((u) => u._id);

    const filter = {
      isGroupChat: false,
      $or: [
        { isSupportChat: true },
        ...(supportIds.length > 0 ? [{ users: { $in: supportIds } }] : []),
      ],
    };

    if (typeof req.query.status === "string" && ["open", "resolved"].includes(req.query.status)) {
      filter.supportStatus = req.query.status;
    }

    const chats = await Chat.find(filter)
      .select("chatName description avatar isGroupChat isSupportChat supportStatus users latestMessage groupAdmin moderators createdAt updatedAt")
      .populate("users", "username email avatar country role isAdmin lastSeen")
      .populate({
        path: "latestMessage",
        select: "sender content fileName type createdAt isDeleted status",
        populate: { path: "sender", select: "username avatar email role isAdmin" },
      })
      .sort({ updatedAt: -1 })
      .lean();

    const withUnread = await Promise.all(
      chats.map(async (chat) => {
        const unreadCount = await Message.countDocuments({
          chatId: chat._id,
          sender: { $ne: req.user._id },
          readBy: { $nin: [req.user._id] },
        });
        return { ...chat, isSupportChat: true, unreadCount };
      })
    );

    res.json(withUnread);
  } catch (error) {
    res.status(500).json({ message: "Failed to load support conversations" });
  }
};

exports.updateSupportChatStatus = async (req, res) => {
  const { chatId } = req.params;
  const { status } = req.body || {};
  if (!isValidObjectId(chatId) || !["open", "resolved"].includes(status)) {
    return res.status(400).json({ message: "Valid chatId and status ('open' or 'resolved') are required" });
  }
  try {
    const chat = await Chat.findByIdAndUpdate(
      chatId,
      { supportStatus: status, isSupportChat: true },
      { new: true }
    );
    if (!chat) return res.status(404).json({ message: "Support conversation not found" });

    const fullChat = await populateChat(chat._id);
    const io = req.app.get("io");
    if (io) {
      io.to(String(chat._id)).emit("support:chat-status", fullChat);
      io.to("support-agents").emit("support:chat-status", fullChat);
    }
    res.json(fullChat);
  } catch (error) {
    res.status(500).json({ message: "Failed to update support status" });
  }
};

exports.createGroupChat = async (req, res) => {
  if (!req.body?.users || !isCleanString(req.body?.name, 80) || !req.body.name.trim()) {
    return res.status(400).json({ message: "Group name and at least one member are required" });
  }

  try {
    let users;
    try {
      users = typeof req.body.users === "string" ? JSON.parse(req.body.users) : req.body.users;
    } catch {
      return res.status(400).json({ message: "Invalid users data format" });
    }

    if (!Array.isArray(users) || users.length < 1) {
      return res.status(400).json({ message: "At least 1 member is required to form a group" });
    }

    const validIds = users.map((u) => String(u)).filter((id) => isValidObjectId(id));
    validIds.push(String(req.user._id));
    const uniqueUsers = [...new Set(validIds)];

    if (uniqueUsers.length < 2) {
      return res.status(400).json({ message: "At least 1 other valid member is required" });
    }

    const description = isCleanString(req.body.description, 300) ? req.body.description.trim() : "";

    const groupChat = await Chat.create({
      chatName: req.body.name.trim(),
      description,
      users: uniqueUsers,
      isGroupChat: true,
      groupAdmin: req.user._id,
      moderators: [],
    });

    const fullGroupChat = await populateChat(groupChat._id);
    const io = req.app.get("io");
    if (io) {
      uniqueUsers.forEach((uid) => {
        io.in(uid).socketsJoin(String(groupChat._id));
        io.to(uid).emit("chat-group-update", fullGroupChat);
      });
    }

    res.status(201).json(fullGroupChat);
  } catch (error) {
    res.status(400).json({ message: error.message || "Failed to create group" });
  }
};

exports.renameGroup = async (req, res) => {
  const { chatId, chatName, description } = req.body || {};
  if (!isValidObjectId(chatId) || !isCleanString(chatName, 80) || !chatName.trim()) {
    return res.status(400).json({ message: "Valid chatId and group name are required" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }
    if (!isGroupManager(chat, req.user._id)) {
      return res.status(403).json({ message: "Only group admins or moderators can update group details" });
    }

    const updates = { chatName: chatName.trim() };
    if (isCleanString(description, 300)) {
      updates.description = description.trim();
    }

    await Chat.findByIdAndUpdate(chatId, { $set: updates });
    const updatedChat = await populateChat(chatId);

    const io = req.app.get("io");
    if (io) {
      updatedChat.users.forEach((user) => {
        io.to(String(user._id)).emit("chat-group-update", updatedChat);
      });
    }

    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to update group details" });
  }
};

exports.updateGroupAvatar = async (req, res) => {
  const { chatId } = req.body || {};
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Valid chatId is required" });
  }
  if (!req.file) {
    return res.status(400).json({ message: "No image uploaded" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }
    if (!isGroupManager(chat, req.user._id)) {
      return res.status(403).json({ message: "Only group admins or moderators can change group avatar" });
    }

    chat.avatar = `/uploads/${req.file.filename}`;
    await chat.save();

    const updatedChat = await populateChat(chatId);
    const io = req.app.get("io");
    if (io) {
      updatedChat.users.forEach((user) => {
        io.to(String(user._id)).emit("chat-group-update", updatedChat);
      });
    }
    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to update group avatar" });
  }
};

exports.addToGroup = async (req, res) => {
  const { chatId, userId } = req.body || {};
  if (!isValidObjectId(chatId) || !isValidObjectId(userId)) {
    return res.status(400).json({ message: "Valid chatId and userId are required" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }
    if (!isGroupManager(chat, req.user._id)) {
      return res.status(403).json({ message: "Only group admins or moderators can add members" });
    }

    await Chat.findByIdAndUpdate(chatId, { $addToSet: { users: userId } });
    const updatedChat = await populateChat(chatId);

    const io = req.app.get("io");
    if (io) {
      io.in(String(userId)).socketsJoin(String(chatId));
      updatedChat.users.forEach((user) => {
        io.to(String(user._id)).emit("chat-group-update", updatedChat);
      });
    }

    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to add member to group" });
  }
};

exports.removeFromGroup = async (req, res) => {
  const { chatId, userId } = req.body || {};
  if (!isValidObjectId(chatId) || !isValidObjectId(userId)) {
    return res.status(400).json({ message: "Valid chatId and userId are required" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }

    const isSelf = String(userId) === String(req.user._id);
    if (!isSelf && !isGroupManager(chat, req.user._id)) {
      return res.status(403).json({ message: "Only group admins or moderators can remove members" });
    }
    if (!isSelf && isGroupAdmin(chat, userId)) {
      return res.status(403).json({ message: "Cannot remove the group owner" });
    }

    // If admin is leaving themselves, transfer admin to next moderator/member if any remain
    const remainingIds = chat.users
      .map((u) => String(u))
      .filter((id) => id !== String(userId));

    const updateOps = {
      $pull: { users: userId, moderators: userId },
    };
    if (isGroupAdmin(chat, userId) && remainingIds.length > 0) {
      const nextAdmin =
        (chat.moderators || []).map(String).find((id) => remainingIds.includes(id)) ||
        remainingIds[0];
      updateOps.$set = { groupAdmin: nextAdmin };
    }

    await Chat.findByIdAndUpdate(chatId, updateOps);
    const updatedChat = await populateChat(chatId);

    const io = req.app.get("io");
    if (io) {
      io.in(String(userId)).socketsLeave(String(chatId));
      updatedChat.users.forEach((user) => {
        io.to(String(user._id)).emit("chat-group-update", updatedChat);
      });
      io.to(String(userId)).emit("chat-group-update", updatedChat);
    }

    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to remove member from group" });
  }
};

exports.leaveGroup = async (req, res) => {
  req.body = { ...req.body, userId: String(req.user._id) };
  return exports.removeFromGroup(req, res);
};

exports.toggleGroupModerator = async (req, res) => {
  const { chatId, userId } = req.body || {};
  if (!isValidObjectId(chatId) || !isValidObjectId(userId)) {
    return res.status(400).json({ message: "Valid chatId and userId are required" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }
    if (!isGroupAdmin(chat, req.user._id)) {
      return res.status(403).json({ message: "Only the group admin can manage moderator roles" });
    }
    if (!isChatMember(chat, userId)) {
      return res.status(400).json({ message: "User must be a group member first" });
    }

    const alreadyMod = (chat.moderators || []).some((m) => String(m) === String(userId));
    await Chat.findByIdAndUpdate(
      chatId,
      alreadyMod ? { $pull: { moderators: userId } } : { $addToSet: { moderators: userId } }
    );

    const updatedChat = await populateChat(chatId);
    const io = req.app.get("io");
    if (io) {
      updatedChat.users.forEach((u) => {
        io.to(String(u._id)).emit("chat-group-update", updatedChat);
      });
    }
    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to update moderator role" });
  }
};

exports.transferGroupAdmin = async (req, res) => {
  const { chatId, userId } = req.body || {};
  if (!isValidObjectId(chatId) || !isValidObjectId(userId)) {
    return res.status(400).json({ message: "Valid chatId and userId are required" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) return res.status(404).json({ message: "Group not found" });

    if (!isGroupAdmin(chat, req.user._id)) {
      return res.status(403).json({ message: "Only the group admin can transfer ownership" });
    }
    if (!isChatMember(chat, userId)) {
      return res.status(400).json({ message: "New admin must be a member of the group" });
    }

    await Chat.findByIdAndUpdate(chatId, { groupAdmin: userId });
    const updatedChat = await populateChat(chatId);

    const io = req.app.get("io");
    if (io) {
      updatedChat.users.forEach((user) => {
        io.to(String(user._id)).emit("chat-group-update", updatedChat);
      });
    }
    res.json(updatedChat);
  } catch (error) {
    res.status(400).json({ message: "Failed to transfer admin rights" });
  }
};

exports.fetchChats = async (req, res) => {
  try {
    if (!req.user) return res.status(401).json({ message: "User not authenticated" });

    const results = await Chat.find({ users: { $elemMatch: { $eq: req.user._id } } })
      .select("chatName description avatar isGroupChat isSupportChat supportStatus users latestMessage groupAdmin moderators createdAt updatedAt")
      .populate("users", "username email avatar about country role isAdmin lastSeen")
      .populate("groupAdmin", "username email avatar")
      .populate("moderators", "username email avatar")
      .populate({
        path: "latestMessage",
        select: "sender content fileName type createdAt isDeleted status",
        populate: { path: "sender", select: "username avatar email role isAdmin" },
      })
      .sort({ updatedAt: -1 })
      .lean();

    const chatsWithCount = await Promise.all(
      results.map(async (chat) => {
        const unreadCount = await Message.countDocuments({
          chatId: chat._id,
          sender: { $ne: req.user._id },
          readBy: { $nin: [req.user._id] },
          deletedFor: { $ne: req.user._id },
        });
        let blockStatus = { blockedByMe: false, blockedByOther: false };
        if (!chat.isGroupChat && !chat.isSupportChat) {
          const other = (chat.users || []).find((u) => String(u._id || u) !== String(req.user._id));
          if (other) {
            const state = await isBlockedBetween(req.user._id, other._id || other);
            blockStatus = { blockedByMe: state.blockedByA, blockedByOther: state.blockedByB };
          }
        }
        return { ...chat, unreadCount, ...blockStatus };
      })
    );

    res.status(200).json(chatsWithCount);
  } catch (error) {
    res.status(400).json({ message: "Failed to load conversations" });
  }
};

exports.searchGroups = async (req, res) => {
  try {
    const escapeRegex = (text) => text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");
    const keyword =
      typeof req.query.search === "string" && req.query.search.trim()
        ? { chatName: { $regex: escapeRegex(req.query.search.trim().slice(0, 80)), $options: "i" } }
        : {};

    const groups = await Chat.find({
      isGroupChat: true,
      ...keyword,
      users: { $ne: req.user._id },
    })
      .limit(30)
      .populate("users", "username email avatar")
      .populate("groupAdmin", "username email avatar");

    res.json(groups);
  } catch (error) {
    res.status(400).json({ message: "Failed to search groups" });
  }
};

exports.clearAllMessages = async (req, res) => {
  try {
    const chats = await Chat.find({ users: req.user._id }).select("_id").lean();
    const chatIds = chats.map((c) => c._id);
    if (chatIds.length > 0) {
      await Message.updateMany(
        { chatId: { $in: chatIds } },
        { $addToSet: { deletedFor: req.user._id } }
      );
    }
    res.json({ message: "All messages cleared from your view" });
  } catch (error) {
    res.status(400).json({ message: "Failed to clear messages" });
  }
};

exports.deleteAllChats = async (req, res) => {
  try {
    await Chat.deleteMany({ users: { $elemMatch: { $eq: req.user._id } }, isGroupChat: false });
    res.status(200).json({ message: "All direct chats deleted successfully" });
  } catch (error) {
    res.status(400).json({ message: "Failed to delete chats" });
  }
};

exports.deleteChatHistory = async (req, res) => {
  const { chatId } = req.params;
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Invalid chat ID" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !isChatMember(chat, req.user._id)) {
      return res.status(403).json({ message: "Not authorized to clear this conversation" });
    }
    // Clear for the requesting user without destroying the other participant's history
    await Message.updateMany({ chatId }, { $addToSet: { deletedFor: req.user._id } });
    res.status(200).json({ message: "Chat history cleared for you" });
  } catch (error) {
    res.status(400).json({ message: "Failed to clear chat history" });
  }
};

exports.deleteForMe = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) {
    return res.status(400).json({ message: "Invalid message ID" });
  }
  try {
    const userId = req.user._id;
    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found" });

    const chat = await Chat.findById(message.chatId);
    const role = getUserRole(req.user);
    const isStaffSupport = chat?.isSupportChat && (role === "support" || role === "admin");
    if (!chat || (!isChatMember(chat, userId) && !isStaffSupport)) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await Message.findByIdAndUpdate(messageId, { $addToSet: { deletedFor: userId } });
    res.json({ message: "Message deleted for you" });
  } catch (error) {
    res.status(400).json({ message: "Failed to delete message" });
  }
};

exports.deleteForEveryone = async (req, res) => {
  const { messageId } = req.params;
  if (!isValidObjectId(messageId)) {
    return res.status(400).json({ message: "Invalid message ID" });
  }
  try {
    const message = await Message.findById(messageId);
    if (!message) return res.status(404).json({ message: "Message not found" });

    if (String(message.sender) !== String(req.user._id)) {
      return res.status(403).json({ message: "Only the sender can delete for everyone" });
    }

    message.content = "This message was deleted";
    message.type = "text";
    message.isDeleted = true;
    message.reactions = [];
    await message.save();

    const populated = await populateMessage(message);
    const chat = await Chat.findById(message.chatId).select("isSupportChat").lean();
    const io = req.app.get("io");
    if (io) {
      io.to(String(message.chatId)).emit("message-deleted", populated);
      if (chat?.isSupportChat) {
        io.to("support-agents").emit("message-deleted", populated);
      }
    }

    res.json(populated);
  } catch (error) {
    res.status(400).json({ message: "Failed to delete message" });
  }
};

exports.deleteGroup = async (req, res) => {
  const { chatId } = req.params;
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Invalid group ID" });
  }
  try {
    const chat = await Chat.findById(chatId);
    if (!chat || !chat.isGroupChat) {
      return res.status(404).json({ message: "Group not found" });
    }

    if (!isGroupAdmin(chat, req.user._id)) {
      return res.status(403).json({ message: "Only the group admin can delete the group" });
    }

    await Chat.findByIdAndDelete(chatId);
    await Message.deleteMany({ chatId });

    const io = req.app.get("io");
    if (io) {
      chat.users.forEach((uid) => {
        io.in(String(uid)).socketsLeave(String(chatId));
        io.to(String(uid)).emit("chat-group-deleted", { chatId: String(chatId) });
      });
    }

    res.status(200).json({ message: "Group deleted successfully", chatId });
  } catch (error) {
    res.status(400).json({ message: "Failed to delete group" });
  }
};

exports.markMessagesAsRead = async (req, res) => {
  const { chatId } = req.body || {};
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Invalid chat ID" });
  }
  try {
    const chat = await Chat.findById(chatId);
    const role = getUserRole(req.user);
    const isStaffSupport = chat?.isSupportChat && (role === "support" || role === "admin");
    if (!chat || (!isChatMember(chat, req.user._id) && !isStaffSupport)) {
      return res.status(403).json({ message: "Not authorized" });
    }

    await Message.updateMany(
      { chatId, sender: { $ne: req.user._id }, readBy: { $nin: [req.user._id] } },
      { $set: { status: "seen" }, $addToSet: { readBy: req.user._id } }
    );

    const io = req.app.get("io");
    if (io) {
      io.to(String(chatId)).emit("messages-read", {
        chatId: String(chatId),
        readerId: String(req.user._id),
      });
    }

    res.status(200).json({ message: "Messages marked as read" });
  } catch (error) {
    res.status(400).json({ message: "Failed to mark messages as read" });
  }
};
