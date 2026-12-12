const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

const http = require("http");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const { createAdapter } = require("@socket.io/redis-adapter");

const app = require("./app");
const connectDB = require("./config/db");
const { connectRedis, disconnectRedis } = require("./config/redis");
const createPresenceService = require("./services/presence.service");
const User = require("./models/User.model");
const Chat = require("./models/Chat.model");
const getJwtSecret = require("./utils/jwtSecret");
const { COOKIE_NAME, parseCookies, getUserRole } = require("./utils/authHelpers");
const { isBlockedBetween } = require("./utils/blocking");

const messageSocketHandler = require("./sockets/message.socket");
const typingSocketHandler = require("./sockets/typing.socket");
const chatSocketHandler = require("./sockets/chat.socket");

const envPort = Number(process.env.PORT);
const isHostedSandbox = Boolean(process.env.K_SERVICE || envPort === 8080);
const PORT = !isHostedSandbox && envPort > 0 ? envPort : 3000;
const HOST = "0.0.0.0";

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

app.set("io", io);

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
    if (
      typeof decoded.tv === "number" &&
      typeof user.tokenVersion === "number" &&
      decoded.tv !== user.tokenVersion
    ) {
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

io.on("connection", async (socket) => {
  const userId = socket.user._id;
  const presence = app.get("presence");

  if (!presence) {
    socket.disconnect(true);
    return;
  }

  messageSocketHandler(io, socket);
  typingSocketHandler(io, socket);
  chatSocketHandler(io, socket, presence);

  try {
    const becameOnline = await presence.addSocket(userId, socket.id);
    // Send the full snapshot only to this socket. Existing clients receive a
    // small delta, avoiding a growing full-list broadcast on every connection.
    socket.emit("online-users", await presence.getOnlineUsers());
    if (becameOnline) {
      io.emit("user-online", { userId });
    }
  } catch (err) {
    console.error("Presence registration failed:", err.message);
    socket.disconnect(true);
    return;
  }

  socket.join(userId);
  if (socket.user.role === "support" || socket.user.role === "admin") {
    socket.join("support-agents");
  }

  try {
    const userChats = await Chat.find({ users: userId }).select("_id").lean();
    userChats.forEach((c) => socket.join(String(c._id)));
  } catch (err) {
    console.warn("Failed to auto-join chat rooms:", err.message);
  }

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
    try {
      const result = await presence.removeSocket(userId, socket.id);
      if (result.isOffline) {
        io.emit("user-offline", { userId, lastSeen: new Date() });
        try {
          await User.findByIdAndUpdate(userId, { lastSeen: new Date() });
        } catch {
          // non-fatal
        }
      }
    } catch (err) {
      console.error("Presence cleanup failed:", err.message);
    }
  });
});

async function startServer() {
  await connectDB();
  const { pubClient, subClient } = await connectRedis();
  io.adapter(createAdapter(pubClient, subClient));

  const presence = createPresenceService(pubClient);
  app.set("presence", presence);

  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(PORT, HOST, () => {
      server.removeListener("error", reject);
      resolve();
    });
  });

  console.log(`Server running on http://${HOST}:${PORT}`);
  console.log("Socket.IO Redis Adapter enabled");
}

async function shutdown(signal) {
  console.log(`${signal} received. Shutting down...`);
  try {
    await new Promise((resolve) => {
      io.close(resolve);
    });
    await disconnectRedis();
    await mongoose.disconnect();
    console.log("Graceful shutdown completed.");
    process.exit(0);
  } catch (err) {
    console.error("Shutdown error:", err.message);
    process.exit(1);
  }
}

if (require.main === module) {
  startServer().catch(async (error) => {
    console.error("Server startup failed:", error.message);
    await disconnectRedis().catch(() => {});
    await mongoose.disconnect().catch(() => {});
    process.exitCode = 1;
  });

  process.on("SIGINT", () => shutdown("SIGINT"));
  process.on("SIGTERM", () => shutdown("SIGTERM"));
}

module.exports = { server, io, app, startServer };
