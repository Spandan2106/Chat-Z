const { accessChat } = require("./message.controller");

// Delegate legacy /api/chats endpoint to hardened accessChat (validates ObjectId, enforces mutual blocking & Socket.IO room join)
exports.createChat = accessChat;
