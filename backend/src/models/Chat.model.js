const mongoose = require("mongoose");

const chatSchema = new mongoose.Schema(
  {
    chatName: { type: String, trim: true },
    description: { type: String, trim: true, default: "" },
    avatar: { type: String, default: "" },
    isGroupChat: { type: Boolean, default: false },
    isSupportChat: { type: Boolean, default: false },
    supportStatus: { type: String, enum: ["open", "resolved"], default: "open" },
    users: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    latestMessage: { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
    groupAdmin: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    moderators: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
  },
  { timestamps: true }
);

chatSchema.index({ users: 1, updatedAt: -1 });
chatSchema.index({ isGroupChat: 1, chatName: 1 });
chatSchema.index({ isSupportChat: 1, supportStatus: 1, updatedAt: -1 });

module.exports = mongoose.models.Chat || mongoose.model("Chat", chatSchema);