const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

const http = require("http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { Server } = require("socket.io");

const app = require("./app");
const connectDB = require("./config/db");
const User = require("./models/User.model");
const Chat = require("./models/Chat.model");
const getJwtSecret = require("./utils/jwtSecret");
const { COOKIE_NAME, parseCookies, getUserRole } = require("./utils/authHelpers");
const { isBlockedBetween } = require("./utils/blocking");

const server = http.createServer(app);

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/$/, "") : null,
].filter(Boolean);

const io = new Server(server, {
  cors: {
    origin: (origin, callback) => {
      if (!origin) return callback(null, true);
      if (
        allowedOrigins.includes(origin) ||
        /^https:\/\/[a-z0-9-]+\.[a-z0-9.-]+\.run\.app$/i.test(origin)
      ) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
  reconnectionDelay: 1000,
  reconnection: true,
  reconnectionAttempts: 10,
});

// Shared presence map: userId -> Set<socketId>
const onlineUsers = new Map();
app.set("onlineUsers", onlineUsers);
app.set("io", io);

// Verify JWT from socket auth payload or HttpOnly cookie
io.use(async (socket, next) => {
  try {
    let token = socket.handshake.auth?.token;
    if (!token && socket.handshake.headers?.cookie) {
      const cookies = parseCookies(socket.handshake.headers.cookie);
      token = cookies[COOKIE_NAME];
    }

    if (!token) {
      return next(new Error("Authentication required"));
    }

    const decoded = jwt.verify(token, getJwtSecret());
    if (mongoose.connection.readyState !== 1) {
      return next(new Error("Database offline"));
    }

    const user = await User.findById(decoded.id).select(
      "_id username email avatar isAdmin role isSuspended tokenVersion"
    );
    if (!user || user.isSuspended) {
      return next(new Error("User not authorized"));
    }
    if (typeof decoded.tv === "number" && typeof user.tokenVersion === "number" && decoded.tv !== user.tokenVersion) {
      return next(new Error("Session expired"));
    }

    socket.user = {
      _id: String(user._id),
      username: user.username,
      email: user.email,
      avatar: user.avatar || "",
      role: getUserRole(user),
      isAdmin: getUserRole(user) === "admin" || Boolean(user.isAdmin),
    };
    next();
  } catch (err) {
    next(new Error("Invalid authentication token"));
  }
});

const messageSocketHandler = require("./sockets/message.socket");
const typingSocketHandler = require("./sockets/typing.socket");
const chatSocketHandler = require("./sockets/chat.socket");

io.on("connection", async (socket) => {
  const userId = socket.user._id;

  // Join personal room and support staff room if applicable
  socket.join(userId);
  if (socket.user.role === "support" || socket.user.role === "admin") {
    socket.join("support-agents");
  }

  // Track multi-tab presence safely
  if (!onlineUsers.has(userId)) {
    onlineUsers.set(userId, new Set());
  }
  onlineUsers.get(userId).add(socket.id);
  io.emit("online-users", Array.from(onlineUsers.keys()));

  // Automatically join all existing chat rooms for instant real-time updates
  try {
    const userChats = await Chat.find({ users: userId }).select("_id").lean();
    userChats.forEach((c) => socket.join(String(c._id)));
  } catch (err) {
    console.warn("Failed to auto-join chat rooms:", err.message);
  }

  messageSocketHandler(io, socket);
  typingSocketHandler(io, socket);
  chatSocketHandler(io, socket, onlineUsers);

  socket.on("callUser", async (data) => {
    if (!data?.userToCall) return;
    try {
      const blocked = await isBlockedBetween(userId, data.userToCall);
      if (blocked.eitherBlocked) return;
      io.to(String(data.userToCall)).emit("callUser", {
        signal: data.signalData,
        from: userId,
        name: socket.user.username,
      });
    } catch {
      // ignore invalid target
    }
  });

  socket.on("answerCall", (data) => {
    if (!data?.to) return;
    io.to(String(data.to)).emit("callAccepted", data.signal);
  });

  socket.on("disconnect", async () => {
    const sockets = onlineUsers.get(userId);
    if (sockets) {
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        onlineUsers.delete(userId);
        io.emit("user-offline", { userId, lastSeen: new Date() });
        io.emit("online-users", Array.from(onlineUsers.keys()));
        try {
          await User.findByIdAndUpdate(userId, { lastSeen: new Date() });
        } catch {
          // non-fatal
        }
      }
    }
  });
});

// Respect custom local PORT (e.g. PORT=5000 in .env), while keeping port 3000 in AI Studio preview where PORT=8080 is injected.
const envPort = Number(process.env.PORT);
const isHostedSandbox = Boolean(process.env.K_SERVICE || envPort === 8080);
const PORT = !isHostedSandbox && envPort > 0 ? envPort : 3000;
const HOST = "0.0.0.0";

if (require.main === module) {
  connectDB()
    .then(() => {
      server.listen(PORT, HOST, () => {
        console.log(`Server running on http://${HOST}:${PORT}`);
      });
    })
    .catch((error) => {
      console.error("Server startup failed:", error.message);
      process.exitCode = 1;
    });
}

module.exports = { server, io, app };