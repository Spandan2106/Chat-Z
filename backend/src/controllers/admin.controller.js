const mongoose = require("mongoose");
const User = require("../models/User.model");
const Chat = require("../models/Chat.model");
const Message = require("../models/Message.model");
const Ticket = require("../models/Ticket.model");
const Report = require("../models/Report.model");
const { getUserRole, isValidObjectId, serializeUser } = require("../utils/authHelpers");

exports.getOverview = async (req, res) => {
  try {
    const now = new Date();
    const oneDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
    const sevenDaysAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

    const [
      totalUsers,
      suspendedUsers,
      recentlyActiveUsers,
      newRegistrations7d,
      totalConversations,
      totalGroupChats,
      totalSupportChats,
      totalMessages,
      openTickets,
      resolvedTickets,
      openReports,
      dailyMessagesAgg,
      dailyUsersAgg,
    ] = await Promise.all([
      User.countDocuments(),
      User.countDocuments({ isSuspended: true }),
      User.countDocuments({ lastSeen: { $gte: oneDayAgo } }),
      User.countDocuments({ createdAt: { $gte: sevenDaysAgo } }),
      Chat.countDocuments(),
      Chat.countDocuments({ isGroupChat: true }),
      Chat.countDocuments({ isSupportChat: true }),
      Message.countDocuments({ isDeleted: { $ne: true } }),
      Ticket.countDocuments({ status: "Open" }),
      Ticket.countDocuments({ status: "Resolved" }),
      Report.countDocuments({ status: "Open" }),
      Message.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
      User.aggregate([
        { $match: { createdAt: { $gte: sevenDaysAgo } } },
        {
          $group: {
            _id: { $dateToString: { format: "%Y-%m-%d", date: "$createdAt" } },
            count: { $sum: 1 },
          },
        },
        { $sort: { _id: 1 } },
      ]),
    ]);

    const onlineUsersMap = req.app.get("onlineUsers");
    const onlineNow = onlineUsersMap ? onlineUsersMap.size : 0;

    // Normalize 7-day time series so zero-activity days still appear cleanly
    const days = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date(now.getTime() - i * 24 * 60 * 60 * 1000);
      days.push(d.toISOString().slice(0, 10));
    }
    const msgMap = new Map(dailyMessagesAgg.map((r) => [r._id, r.count]));
    const usrMap = new Map(dailyUsersAgg.map((r) => [r._id, r.count]));

    const dailyActivity = days.map((date) => ({
      date,
      messages: msgMap.get(date) || 0,
      registrations: usrMap.get(date) || 0,
    }));

    res.json({
      stats: {
        totalUsers,
        activeUsers: Math.max(recentlyActiveUsers, onlineNow),
        onlineNow,
        suspendedUsers,
        newRegistrations7d,
        totalConversations,
        totalGroupChats,
        totalDirectChats: Math.max(0, totalConversations - totalGroupChats),
        totalSupportChats,
        totalMessages,
        openTickets,
        resolvedTickets,
        openReports,
      },
      dailyActivity,
      systemHealth: {
        databaseConnected: mongoose.connection.readyState === 1,
        uptimeSeconds: Math.floor(process.uptime()),
        memoryMb: Math.round(process.memoryUsage().rss / (1024 * 1024)),
        activeSockets: req.app.get("io")?.engine?.clientsCount || 0,
        timestamp: new Date().toISOString(),
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load admin overview" });
  }
};

exports.getUsersPaginated = async (req, res) => {
  try {
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 15));
    const skip = (page - 1) * limit;
    const escapeRegex = (text) => text.replace(/[-[\]{}()*+?.,\\^$|#\s]/g, "\\$&");

    const filter = {};
    if (typeof req.query.search === "string" && req.query.search.trim()) {
      const safe = escapeRegex(req.query.search.trim().slice(0, 80));
      filter.$or = [
        { username: { $regex: safe, $options: "i" } },
        { email: { $regex: safe, $options: "i" } },
      ];
    }

    if (req.query.status === "suspended") {
      filter.isSuspended = true;
    } else if (req.query.status === "active") {
      filter.isSuspended = { $ne: true };
    }

    if (req.query.role === "admin") {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ role: "admin" }, { isAdmin: true }] },
        { email: { $ne: "customercare@gmail.com" } },
      ];
    } else if (req.query.role === "support") {
      filter.$and = [
        ...(filter.$and || []),
        { $or: [{ role: "support" }, { email: "customercare@gmail.com" }] },
      ];
    } else if (req.query.role === "user") {
      filter.$and = [
        ...(filter.$and || []),
        { isAdmin: { $ne: true }, role: { $nin: ["admin", "support"] }, email: { $ne: "customercare@gmail.com" } },
      ];
    }

    const [users, total] = await Promise.all([
      User.find(filter)
        .select("-password -resetPasswordTokenHash -emailVerificationTokenHash")
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit),
      User.countDocuments(filter),
    ]);

    const onlineUsersMap = req.app.get("onlineUsers");

    res.json({
      users: users.map((u) => ({
        ...serializeUser(u),
        isOnline: Boolean(onlineUsersMap && onlineUsersMap.has(String(u._id))),
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load users" });
  }
};

exports.updateUserStatus = async (req, res) => {
  const { id } = req.params;
  const { isSuspended } = req.body || {};
  if (!isValidObjectId(id) || typeof isSuspended !== "boolean") {
    return res.status(400).json({ message: "Valid user ID and boolean isSuspended are required" });
  }
  try {
    const user = await User.findById(id);
    if (!user) return res.status(404).json({ message: "User not found" });
    if (user.email === "admin@gmail.com" || String(user._id) === String(req.user._id)) {
      return res.status(400).json({ message: "Cannot suspend the primary administrator account" });
    }

    user.isSuspended = isSuspended;
    if (isSuspended) {
      user.tokenVersion = (user.tokenVersion || 0) + 1;
    }
    await user.save();

    res.json({
      message: isSuspended ? "User account suspended" : "User account restored",
      user: serializeUser(user),
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to update user status" });
  }
};

exports.getReports = async (req, res) => {
  try {
    const filter = {};
    if (typeof req.query.status === "string" && ["Open", "Reviewed", "Dismissed"].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const reports = await Report.find(filter)
      .populate("reporter", "username email avatar")
      .populate("targetUser", "username email avatar isSuspended")
      .populate("reviewedBy", "username email")
      .sort({ createdAt: -1 })
      .limit(100);
    res.json(reports);
  } catch (error) {
    res.status(500).json({ message: "Failed to load reports" });
  }
};

exports.updateReportStatus = async (req, res) => {
  const { id } = req.params;
  const { status } = req.body || {};
  if (!isValidObjectId(id) || !["Open", "Reviewed", "Dismissed"].includes(status)) {
    return res.status(400).json({ message: "Valid report ID and status are required" });
  }
  try {
    const report = await Report.findByIdAndUpdate(
      id,
      { status, reviewedBy: req.user._id },
      { new: true }
    )
      .populate("reporter", "username email avatar")
      .populate("targetUser", "username email avatar isSuspended")
      .populate("reviewedBy", "username email");
    if (!report) return res.status(404).json({ message: "Report not found" });
    res.json(report);
  } catch (error) {
    res.status(500).json({ message: "Failed to update report" });
  }
};
