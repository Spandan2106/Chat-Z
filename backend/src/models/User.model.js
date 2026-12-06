const mongoose = require("mongoose");

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, trim: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    password: { type: String, required: true },
    avatar: { type: String, default: "" },
    isAdmin: { type: Boolean, default: false },
    role: { type: String, enum: ["user", "support", "admin"], default: "user" },
    isSuspended: { type: Boolean, default: false },
    isEmailVerified: { type: Boolean, default: false },
    emailVerificationTokenHash: { type: String, default: null },
    emailVerificationExpires: { type: Date, default: null },
    resetPasswordTokenHash: { type: String, default: null },
    resetPasswordExpires: { type: Date, default: null },
    tokenVersion: { type: Number, default: 0 },
    about: { type: String, default: "Hey there! I am using Chat_Z." },
    country: { type: String, default: "" },
    blockedUsers: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    archivedChats: [{ type: mongoose.Schema.Types.ObjectId, ref: "Chat" }],
    contacts: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    mutedChats: [{ type: mongoose.Schema.Types.ObjectId, ref: "Chat" }],
    starredMessages: [{ type: mongoose.Schema.Types.ObjectId, ref: "Message" }],
    lastSeen: { type: Date, default: Date.now },
  },
  { timestamps: true }
);

userSchema.index({ createdAt: -1 });
userSchema.index({ lastSeen: -1 });
userSchema.index({ role: 1, isSuspended: 1 });
userSchema.index({ resetPasswordTokenHash: 1 }, { sparse: true });

module.exports = mongoose.models.User || mongoose.model("User", userSchema);