const mongoose = require("mongoose");

const messageSchema = new mongoose.Schema(
  {
    chatId: { type: mongoose.Schema.Types.ObjectId, ref: "Chat", required: true },
    sender: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    content: { type: String, default: "" },
    fileName: { type: String, default: "" },
    type: { type: String, enum: ["text", "image", "file", "audio", "video"], default: "text" },
    status: {
      type: String,
      enum: ["sent", "delivered", "seen"],
      default: "sent",
    },
    replyTo: { type: mongoose.Schema.Types.ObjectId, ref: "Message" },
    deletedFor: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: "User" }],
    reactions: [
      {
        emoji: { type: String, required: true },
        userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
      },
    ],
    isEdited: { type: Boolean, default: false },
    editedAt: { type: Date, default: null },
    isDeleted: { type: Boolean, default: false },
    isForwarded: { type: Boolean, default: false },
  },
  { timestamps: true }
);

messageSchema.index({ chatId: 1, createdAt: 1 });
messageSchema.index({ chatId: 1, sender: 1, readBy: 1 });
messageSchema.index({ createdAt: -1 });
messageSchema.index({chatId: 1, createdAt: -1, _id: -1});

module.exports = mongoose.models.Message || mongoose.model("Message", messageSchema);