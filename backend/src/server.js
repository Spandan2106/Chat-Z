const path = require("path");
const dotenv = require("dotenv");

dotenv.config({ path: path.join(__dirname, "../.env") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

const http = require("http");

const app = require("./app");
const connectDB = require("./config/db");

// ==========================================
// CONNECT DATABASE (NON-FATAL IN SANDBOX)
// ==========================================

connectDB();

// ==========================================
// CREATE HTTP SERVER
// ==========================================

const server = http.createServer(app);

// ==========================================
// SOCKET.IO
// ==========================================

const { Server } = require("socket.io");

const io = new Server(server, {
  cors: {
    origin: true,
    methods: ["GET", "POST", "PUT", "DELETE"],
    credentials: true,
  },
  transports: ["websocket", "polling"],
  reconnectionDelay: 1000,
  reconnection: true,
  reconnectionAttempts: 10,
});

// ==========================================
// SOCKET HANDLERS
// ==========================================

const messageSocketHandler = require("./sockets/message.socket");
const typingSocketHandler = require("./sockets/typing.socket");
const chatSocketHandler = require("./sockets/chat.socket");

// ==========================================
// SOCKET.IO CONNECTION
// ==========================================

io.on("connection", (socket) => {
  console.log("New client connected:", socket.id);

  messageSocketHandler(io, socket);
  typingSocketHandler(io, socket);
  chatSocketHandler(io, socket);

  socket.on("callUser", (data) => {
    io.to(data.userToCall).emit("callUser", {
      signal: data.signalData,
      from: data.from,
      name: data.name,
    });
  });

  socket.on("answerCall", (data) => {
    io.to(data.to).emit("callAccepted", data.signal);
  });

  socket.on("disconnect", () => {
    console.log("Client disconnected:", socket.id);
  });
});

// ==========================================
// MAKE SOCKET.IO AVAILABLE TO EXPRESS
// ==========================================

app.set("io", io);

// ==========================================
// START SERVER
// ==========================================

const PORT = 3000;
const HOST = "0.0.0.0";

server.listen(PORT, HOST, () => {
  console.log(`Server running on http://${HOST}:${PORT}`);
});