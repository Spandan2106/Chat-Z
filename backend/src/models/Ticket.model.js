const mongoose = require("mongoose");

const ticketSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    subject: { type: String, required: true, trim: true },
    description: { type: String, required: true, trim: true },
    status: { type: String, enum: ["Open", "Resolved"], default: "Open" },
    unreadBySupport: { type: Boolean, default: true },
    unreadByUser: { type: Boolean, default: false },
    responses: [
      {
        sender: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
        message: { type: String, required: true },
        createdAt: { type: Date, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

ticketSchema.index({ status: 1, updatedAt: -1 });
ticketSchema.index({ user: 1, updatedAt: -1 });

module.exports = mongoose.models.Ticket || mongoose.model("Ticket", ticketSchema);
