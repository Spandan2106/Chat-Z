const Settings = require("../models/Settings.model");
const Chat = require("../models/Chat.model");
const Message = require("../models/Message.model");
const User = require("../models/User.model");

async function ensureSettings(userId) {
  let settings = await Settings.findOne({ userId });
  if (!settings) {
    settings = await Settings.create({ userId });
  }
  return settings;
}

const getSettings = async (req, res) => {
  try {
    const settings = await ensureSettings(req.user._id);
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to load settings" });
  }
};

const updateAppearance = async (req, res) => {
  try {
    const { theme, compactMode } = req.body?.appearance || req.body || {};
    const updates = {};
    if (["light", "dark", "system"].includes(theme)) {
      updates["appearance.theme"] = theme;
    }
    if (typeof compactMode === "boolean") {
      updates["appearance.compactMode"] = compactMode;
    }
    const settings = await Settings.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to update appearance settings" });
  }
};

const updateNotifications = async (req, res) => {
  try {
    const payload = req.body?.notifications || req.body || {};
    const allowedBooleans = [
      "emailNotifications",
      "pushNotifications",
      "messageNotifications",
      "friendRequestNotifications",
      "soundEnabled",
      "desktopEnabled",
      "muteGroupNotifications",
      "muteCallNotifications",
    ];
    const allowedTones = ["default", "silent", "bell", "chime"];
    const updates = {};
    allowedBooleans.forEach((k) => {
      if (typeof payload[k] === "boolean") updates[`notifications.${k}`] = payload[k];
    });
    ["messageTone", "groupTone", "callTone"].forEach((k) => {
      if (allowedTones.includes(payload[k])) updates[`notifications.${k}`] = payload[k];
    });

    const settings = await Settings.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to update notification settings" });
  }
};

const updatePrivacy = async (req, res) => {
  try {
    const payload = req.body?.privacy || req.body || {};
    const updates = {};
    if (["public", "friends", "private"].includes(payload.profileVisibility)) {
      updates["privacy.profileVisibility"] = payload.profileVisibility;
    }
    ["lastSeen", "profilePhoto", "onlineStatus"].forEach((k) => {
      if (["everyone", "contacts", "nobody"].includes(payload[k])) {
        updates[`privacy.${k}`] = payload[k];
      }
    });
    ["showOnlineStatus", "allowFriendRequests", "readReceipts", "disappearingMessages"].forEach((k) => {
      if (typeof payload[k] === "boolean") updates[`privacy.${k}`] = payload[k];
    });
    if ([1, 7, 30, 90].includes(Number(payload.disappearingTime))) {
      updates["privacy.disappearingTime"] = Number(payload.disappearingTime);
    }

    const settings = await Settings.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to update privacy settings" });
  }
};

const updateSecurity = async (req, res) => {
  try {
    const payload = req.body?.security || req.body || {};
    const updates = {};
    ["twoFactorAuth", "loginAlerts", "securityNotifications"].forEach((k) => {
      if (typeof payload[k] === "boolean") updates[`security.${k}`] = payload[k];
    });
    if (typeof payload.sessionTimeout === "number" && payload.sessionTimeout >= 5 && payload.sessionTimeout <= 1440) {
      updates["security.sessionTimeout"] = payload.sessionTimeout;
    }

    const settings = await Settings.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to update security settings" });
  }
};

const updateChatHistory = async (req, res) => {
  try {
    const payload = req.body?.chatHistory || req.body || {};
    const updates = {};
    if (typeof payload.saveHistory === "boolean") {
      updates["chatHistory.saveHistory"] = payload.saveHistory;
    }
    if (typeof payload.autoDeleteAfter === "number" && payload.autoDeleteAfter >= 1 && payload.autoDeleteAfter <= 3650) {
      updates["chatHistory.autoDeleteAfter"] = payload.autoDeleteAfter;
    }

    const settings = await Settings.findOneAndUpdate(
      { userId: req.user._id },
      { $set: updates },
      { new: true, upsert: true }
    );
    res.json(settings);
  } catch (error) {
    res.status(500).json({ message: "Failed to update chat history settings" });
  }
};

const getStorageStats = async (req, res) => {
  try {
    const userChats = await Chat.find({ users: req.user._id }).select("_id").lean();
    const chatIds = userChats.map((c) => c._id);
    const [totalMessages, mediaMessages] = await Promise.all([
      chatIds.length > 0
        ? Message.countDocuments({ chatId: { $in: chatIds }, deletedFor: { $ne: req.user._id } })
        : 0,
      chatIds.length > 0
        ? Message.countDocuments({
            chatId: { $in: chatIds },
            type: { $in: ["image", "video", "audio", "file"] },
            deletedFor: { $ne: req.user._id },
          })
        : 0,
    ]);
    res.json({
      totalChats: chatIds.length,
      totalMessages,
      mediaMessages,
    });
  } catch (error) {
    res.status(500).json({ message: "Failed to load storage statistics" });
  }
};

const revokeAllSessions = async (req, res) => {
  try {
    await User.findByIdAndUpdate(req.user._id, { $inc: { tokenVersion: 1 } });
    res.json({ message: "All other sessions have been signed out" });
  } catch (error) {
    res.status(500).json({ message: "Failed to revoke sessions" });
  }
};

module.exports = {
  getSettings,
  updateAppearance,
  updateNotifications,
  updatePrivacy,
  updateSecurity,
  updateChatHistory,
  getStorageStats,
  revokeAllSessions,
};
