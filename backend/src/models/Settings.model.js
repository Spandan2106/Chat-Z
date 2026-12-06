const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    appearance: {
      theme: { type: String, enum: ["light", "dark", "system"], default: "light" },
      compactMode: { type: Boolean, default: false },
    },
    notifications: {
      emailNotifications: { type: Boolean, default: true },
      pushNotifications: { type: Boolean, default: true },
      messageNotifications: { type: Boolean, default: true },
      friendRequestNotifications: { type: Boolean, default: true },
      soundEnabled: { type: Boolean, default: true },
      desktopEnabled: { type: Boolean, default: true },
      muteGroupNotifications: { type: Boolean, default: false },
      muteCallNotifications: { type: Boolean, default: false },
      messageTone: { type: String, default: "default" },
      groupTone: { type: String, default: "default" },
      callTone: { type: String, default: "default" },
    },
    privacy: {
      profileVisibility: { type: String, enum: ["public", "friends", "private"], default: "friends" },
      lastSeen: { type: String, enum: ["everyone", "contacts", "nobody"], default: "everyone" },
      profilePhoto: { type: String, enum: ["everyone", "contacts", "nobody"], default: "everyone" },
      onlineStatus: { type: String, enum: ["everyone", "contacts", "nobody"], default: "everyone" },
      showOnlineStatus: { type: Boolean, default: true },
      allowFriendRequests: { type: Boolean, default: true },
      readReceipts: { type: Boolean, default: true },
      disappearingMessages: { type: Boolean, default: false },
      disappearingTime: { type: Number, default: 7 },
    },
    security: {
      twoFactorAuth: { type: Boolean, default: false },
      loginAlerts: { type: Boolean, default: true },
      securityNotifications: { type: Boolean, default: true },
      sessionTimeout: { type: Number, default: 30 },
    },
    chatHistory: {
      saveHistory: { type: Boolean, default: true },
      autoDeleteAfter: { type: Number, default: 365 },
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.models.Settings || mongoose.model("Settings", settingsSchema);
