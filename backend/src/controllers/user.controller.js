const bcrypt = require("bcryptjs");
const User = require("../models/User.model");
const Message = require("../models/Message.model");
const Chat = require("../models/Chat.model");
const Ticket = require("../models/Ticket.model");
const Report = require("../models/Report.model");
const generateToken = require("../utils/generateToken");
const {
  getUserRole,
  serializeUser,
  isCleanString,
  isValidEmail,
  isValidObjectId,
  verifyPassword,
  setAuthCookie,
} = require("../utils/authHelpers");
const {
  blockUserPair,
  unblockUserPair,
  getBlockedListForUser,
} = require("../utils/blocking");

exports.getUsers = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(0, parseInt(req.query.limit, 10) || 0));
    const skip = (page - 1) * limit;
    const escapeRegex = (text) => text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");

    let query = { isSuspended: { $ne: true } };

    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const safeSearch = escapeRegex(req.query.search.trim().slice(0, 100));
      query.$or = [
        { username: { $regex: safeSearch, $options: "i" } },
        { email: { $regex: safeSearch, $options: "i" } },
      ];
    }

    if (typeof req.query.country === "string" && req.query.country.trim()) {
      query.country = req.query.country.trim().slice(0, 80);
    }

    const callerRole = getUserRole(req.user);
    if (callerRole !== "admin") {
      query = {
        $and: [
          query,
          { _id: { $ne: req.user._id } },
          {
            $or: [
              { isAdmin: { $ne: true }, role: { $ne: "admin" } },
              { email: "customercare@gmail.com" },
              { role: "support" },
            ],
          },
        ],
      };
    }

    let usersQuery = User.find(query).select("username email avatar country about isAdmin role lastSeen");
    if (limit > 0) {
      usersQuery = usersQuery.skip(skip).limit(limit);
    }

    const users = await usersQuery.lean();
    res.json(users);
  } catch (err) {
    console.error("Error in getUsers:", err);
    res.status(500).json({ message: "Failed to fetch users" });
  }
};

exports.addContact = async (req, res) => {
  const userId = req.body?.userId || req.body?.contactId;
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  if (String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot add yourself as a contact" });
  }
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $addToSet: { contacts: userId } },
      { new: true }
    ).populate("contacts", "username email avatar about country lastSeen");
    res.json(user?.contacts || []);
  } catch (error) {
    res.status(400).json({ message: "Failed to add contact" });
  }
};

exports.getContacts = async (req, res) => {
  try {
    const user = await User.findById(req.user._id).populate(
      "contacts",
      "username email avatar about country lastSeen"
    );
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user.contacts || []);
  } catch (error) {
    res.status(400).json({ message: "Failed to load contacts" });
  }
};

exports.removeContact = async (req, res) => {
  const userId = req.body?.userId || req.body?.contactId;
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  try {
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { $pull: { contacts: userId } },
      { new: true }
    ).populate("contacts", "username email avatar about country lastSeen");
    if (!user) return res.status(404).json({ message: "User not found" });
    res.json(user.contacts || []);
  } catch (error) {
    res.status(400).json({ message: "Failed to remove contact" });
  }
};

exports.updateProfile = async (req, res) => {
  try {
    const updates = {};
    if (isCleanString(req.body?.username, 50) && req.body.username.trim()) {
      updates.username = req.body.username.trim();
    }
    if (isCleanString(req.body?.about, 250)) {
      updates.about = req.body.about.trim();
    }
    if (isCleanString(req.body?.country, 80)) {
      updates.country = req.body.country.trim();
    }

    if (Object.keys(updates).length === 0) {
      return res.status(400).json({ message: "No valid profile fields provided" });
    }

    const user = await User.findByIdAndUpdate(req.user._id, { $set: updates }, { new: true }).select(
      "-password -resetPasswordTokenHash -emailVerificationTokenHash"
    );
    res.json(serializeUser(user));
  } catch (err) {
    if (err.code === 11000) {
      return res.status(400).json({ message: "That username is already taken" });
    }
    res.status(500).json({ message: "Failed to update profile" });
  }
};

exports.deleteUser = async (req, res) => {
  if (!isValidObjectId(req.params.id)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  try {
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.email === "admin@gmail.com" || String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: "Cannot delete the main administrator account" });
    }
    await User.findByIdAndDelete(req.params.id);
    res.json({ message: "User deleted successfully" });
  } catch (err) {
    res.status(500).json({ message: "Failed to delete user" });
  }
};

exports.blockUser = async (req, res) => {
  const { userId } = req.body || {};
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  if (String(userId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot block yourself" });
  }
  try {
    const targetExists = await User.exists({ _id: userId });
    if (!targetExists) {
      return res.status(404).json({ message: "User not found" });
    }
    await blockUserPair(req.user._id, userId);
    const blockedList = await getBlockedListForUser(req.user._id);

    const io = req.app.get("io");
    if (io) {
      io.to(String(req.user._id)).emit("block-status-updated", {
        targetUserId: String(userId),
        blocked: true,
        direction: "outgoing",
      });
      io.to(String(userId)).emit("block-status-updated", {
        targetUserId: String(req.user._id),
        blocked: true,
        direction: "incoming",
      });
    }

    res.json({
      message: "User blocked successfully",
      blockedUsers: blockedList,
    });
  } catch (error) {
    res.status(400).json({ message: "Failed to block user" });
  }
};

exports.unblockUser = async (req, res) => {
  const { userId } = req.body || {};
  if (!isValidObjectId(userId)) {
    return res.status(400).json({ message: "Invalid user ID" });
  }
  try {
    await unblockUserPair(req.user._id, userId);
    const blockedList = await getBlockedListForUser(req.user._id);

    const io = req.app.get("io");
    if (io) {
      io.to(String(req.user._id)).emit("block-status-updated", {
        targetUserId: String(userId),
        blocked: false,
        direction: "outgoing",
      });
      io.to(String(userId)).emit("block-status-updated", {
        targetUserId: String(req.user._id),
        blocked: false,
        direction: "incoming",
      });
    }

    res.json({
      message: "User unblocked successfully",
      blockedUsers: blockedList,
    });
  } catch (error) {
    res.status(400).json({ message: "Failed to unblock user" });
  }
};

exports.getBlockedUsers = async (req, res) => {
  try {
    const blockedList = await getBlockedListForUser(req.user._id);
    res.json(blockedList);
  } catch (error) {
    res.status(400).json({ message: "Failed to load blocked users" });
  }
};

exports.toggleMute = async (req, res) => {
  const { chatId } = req.body || {};
  if (!isValidObjectId(chatId)) {
    return res.status(400).json({ message: "Invalid chat ID" });
  }
  try {
    const user = await User.findById(req.user._id);
    const exists = user.mutedChats.some((id) => String(id) === String(chatId));
    if (exists) {
      user.mutedChats = user.mutedChats.filter((id) => String(id) !== String(chatId));
    } else {
      user.mutedChats.push(chatId);
    }
    await user.save();
    res.json(user.mutedChats);
  } catch (error) {
    res.status(400).json({ message: "Failed to update mute preference" });
  }
};

exports.reportUser = async (req, res) => {
  const { targetId, reason } = req.body || {};
  if (!isValidObjectId(targetId)) {
    return res.status(400).json({ message: "Invalid target user ID" });
  }
  if (String(targetId) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot report yourself" });
  }
  try {
    const cleanReason = isCleanString(reason, 500) && reason.trim() ? reason.trim() : "Inappropriate behavior";
    const report = await Report.create({
      reporter: req.user._id,
      targetUser: targetId,
      reason: cleanReason,
    });
    res.status(201).json({ message: "Report submitted successfully", report });
  } catch (error) {
    res.status(400).json({ message: "Failed to submit report" });
  }
};

exports.toggleStarMessage = async (req, res) => {
  const { messageId } = req.body || {};
  if (!isValidObjectId(messageId)) {
    return res.status(400).json({ message: "Invalid message ID" });
  }
  try {
    const user = await User.findById(req.user._id);
    const exists = user.starredMessages.some((id) => String(id) === String(messageId));
    if (exists) {
      user.starredMessages = user.starredMessages.filter((id) => String(id) !== String(messageId));
    } else {
      user.starredMessages.push(messageId);
    }
    await user.save();
    res.json(user.starredMessages);
  } catch (error) {
    res.status(400).json({ message: "Failed to star message" });
  }
};

exports.uploadPicture = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: "No image uploaded" });
    }

    const avatarUrl = `/uploads/${req.file.filename}`;
    const user = await User.findByIdAndUpdate(
      req.user._id,
      { avatar: avatarUrl },
      { new: true }
    ).select("-password -resetPasswordTokenHash -emailVerificationTokenHash");
    res.json(serializeUser(user));
  } catch (error) {
    res.status(500).json({ message: "Failed to upload profile picture" });
  }
};

exports.createTicket = async (req, res) => {
  const { subject, description } = req.body || {};
  if (!isCleanString(subject, 160) || !subject.trim() || !isCleanString(description, 2000) || !description.trim()) {
    return res.status(400).json({ message: "Subject and description are required" });
  }
  try {
    const ticket = await Ticket.create({
      user: req.user._id,
      subject: subject.trim(),
      description: description.trim(),
      status: "Open",
      unreadBySupport: true,
      unreadByUser: false,
    });

    const populated = await Ticket.findById(ticket._id)
      .populate("user", "username email avatar")
      .populate("responses.sender", "username email avatar role isAdmin");

    const io = req.app.get("io");
    if (io) {
      io.to("support-agents").emit("support:ticket-created", populated);
      io.to(String(req.user._id)).emit("support:ticket-created", populated);
    }

    res.status(201).json(populated);
  } catch (error) {
    res.status(400).json({ message: "Failed to create support request" });
  }
};

exports.getTickets = async (req, res) => {
  try {
    const role = getUserRole(req.user);
    const filter = role === "admin" || role === "support" ? {} : { user: req.user._id };
    if (typeof req.query.status === "string" && ["Open", "Resolved"].includes(req.query.status)) {
      filter.status = req.query.status;
    }

    const tickets = await Ticket.find(filter)
      .populate("user", "username email avatar")
      .populate("responses.sender", "username email avatar role isAdmin")
      .sort({ updatedAt: -1 });
    res.json(tickets);
  } catch (error) {
    res.status(400).json({ message: "Failed to load support requests" });
  }
};

exports.replyTicket = async (req, res) => {
  const { ticketId, message } = req.body || {};
  if (!isValidObjectId(ticketId) || !isCleanString(message, 2000) || !message.trim()) {
    return res.status(400).json({ message: "Ticket ID and message are required" });
  }
  try {
    const ticket = await Ticket.findById(ticketId);
    if (!ticket) return res.status(404).json({ message: "Support request not found" });

    const role = getUserRole(req.user);
    const isStaff = role === "admin" || role === "support";
    if (!isStaff && String(ticket.user) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not authorized to reply to this support request" });
    }

    ticket.responses.push({
      sender: req.user._id,
      message: message.trim(),
      createdAt: new Date(),
    });

    if (isStaff) {
      ticket.unreadBySupport = false;
      ticket.unreadByUser = true;
    } else {
      ticket.status = "Open";
      ticket.unreadBySupport = true;
      ticket.unreadByUser = false;
    }

    await ticket.save();

    const updatedTicket = await Ticket.findById(ticketId)
      .populate("user", "username email avatar")
      .populate("responses.sender", "username email avatar role isAdmin");

    const io = req.app.get("io");
    if (io) {
      io.to("support-agents").emit("support:ticket-updated", updatedTicket);
      io.to(String(ticket.user)).emit("support:ticket-updated", updatedTicket);
    }

    res.json(updatedTicket);
  } catch (error) {
    res.status(400).json({ message: "Failed to send support reply" });
  }
};

exports.updateTicketStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!isValidObjectId(id) || !["Open", "Resolved"].includes(status)) {
    return res.status(400).json({ message: "Valid ticket ID and status (Open or Resolved) are required" });
  }
  try {
    const ticket = await Ticket.findById(id);
    if (!ticket) return res.status(404).json({ message: "Support request not found" });

    ticket.status = status;
    ticket.unreadBySupport = false;
    await ticket.save();

    const updatedTicket = await Ticket.findById(id)
      .populate("user", "username email avatar")
      .populate("responses.sender", "username email avatar role isAdmin");

    const io = req.app.get("io");
    if (io) {
      io.to("support-agents").emit("support:ticket-updated", updatedTicket);
      io.to(String(ticket.user)).emit("support:ticket-updated", updatedTicket);
    }

    res.json(updatedTicket);
  } catch (error) {
    res.status(400).json({ message: "Failed to update support ticket status" });
  }
};

exports.markTicketRead = async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    return res.status(400).json({ message: "Invalid ticket ID" });
  }
  try {
    const ticket = await Ticket.findById(id);
    if (!ticket) return res.status(404).json({ message: "Support request not found" });
    const role = getUserRole(req.user);
    const isStaff = role === "admin" || role === "support";
    if (!isStaff && String(ticket.user) !== String(req.user._id)) {
      return res.status(403).json({ message: "Not authorized" });
    }
    if (isStaff) ticket.unreadBySupport = false;
    else ticket.unreadByUser = false;
    await ticket.save();
    res.json({ _id: ticket._id, unreadBySupport: ticket.unreadBySupport, unreadByUser: ticket.unreadByUser });
  } catch (error) {
    res.status(400).json({ message: "Failed to mark ticket read" });
  }
};

async function handlePrivilegedLogin(req, res, { expectedRole, envEmailKey, envPasswordKey, defaultEmail, defaultName }) {
  const { email, password } = req.body || {};
  if (!isValidEmail(email) || !isCleanString(password, 128) || !password) {
    return res.status(400).json({ message: "Valid email and password are required" });
  }

  const normalizedEmail = email.trim().toLowerCase();
  const configuredEmail = (process.env[envEmailKey] || defaultEmail).trim().toLowerCase();
  const configuredPassword = process.env[envPasswordKey];

  try {
    let user = await User.findOne({ email: normalizedEmail });

    // 1. Verify against existing database account first (preserves existing DB credentials)
    if (user) {
      const role = getUserRole(user);
      if (role !== expectedRole) {
        return res.status(403).json({ message: `This account does not have ${expectedRole} privileges` });
      }
      if (user.isSuspended) {
        return res.status(403).json({ message: "Account is suspended" });
      }
      const dbMatch = await verifyPassword(password, user.password);
      const envMatch = Boolean(configuredPassword && password === configuredPassword && normalizedEmail === configuredEmail);
      if (!dbMatch && !envMatch) {
        return res.status(401).json({ message: `Invalid ${expectedRole} credentials` });
      }
      user.lastSeen = new Date();
      await user.save();
    } else if (configuredPassword && normalizedEmail === configuredEmail && password === configuredPassword) {
      // 2. Provision account from configured server environment variables if not yet in DB
      const hashedPassword = await bcrypt.hash(password, 10);
      user = await User.create({
        username: defaultName,
        email: configuredEmail,
        password: hashedPassword,
        isAdmin: expectedRole === "admin",
        role: expectedRole,
        isEmailVerified: true,
      });
    } else {
      return res.status(401).json({ message: `Invalid ${expectedRole} credentials` });
    }

    const token = generateToken(user._id, user.tokenVersion || 0);
    setAuthCookie(req, res, token);

    const serialized = serializeUser(user);
    return res.json({
      ...serialized,
      token,
      user: serialized,
    });
  } catch (error) {
    return res.status(500).json({ message: "Authentication failed" });
  }
}

exports.authAdmin = (req, res) =>
  handlePrivilegedLogin(req, res, {
    expectedRole: "admin",
    envEmailKey: "ADMIN_EMAIL",
    envPasswordKey: "ADMIN_PASSWORD",
    defaultEmail: "admin@gmail.com",
    defaultName: "Admin",
  });

exports.authSupport = (req, res) =>
  handlePrivilegedLogin(req, res, {
    expectedRole: "support",
    envEmailKey: "SUPPORT_EMAIL",
    envPasswordKey: "SUPPORT_PASSWORD",
    defaultEmail: "customercare@gmail.com",
    defaultName: "Customer Care",
  });

exports.deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const user = await User.findById(userId);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.email === "admin@gmail.com" || getUserRole(user) === "admin") {
      return res.status(400).json({ message: "Administrator accounts cannot be self-deleted" });
    }
    await Message.deleteMany({ sender: userId });
    await Chat.updateMany({ users: userId }, { $pull: { users: userId } });
    await User.findByIdAndDelete(userId);
    res.json({ message: "Account deleted successfully" });
  } catch (error) {
    res.status(500).json({ message: "Failed to delete account" });
  }
};

exports.changePassword = async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!isCleanString(currentPassword, 128) || !currentPassword) {
    return res.status(400).json({ message: "Current password is required" });
  }
  if (!isCleanString(newPassword, 128) || newPassword.length < 6) {
    return res.status(400).json({ message: "New password must be at least 6 characters" });
  }
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: "User not found" });

    const isMatch = await verifyPassword(currentPassword, user.password);
    if (!isMatch) {
      return res.status(400).json({ message: "Current password is incorrect" });
    }

    user.password = await bcrypt.hash(newPassword, 10);
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    await user.save();

    const token = generateToken(user._id, user.tokenVersion);
    setAuthCookie(req, res, token);

    res.json({ message: "Password updated successfully", token });
  } catch (error) {
    res.status(500).json({ message: "Failed to update password" });
  }
};
