const express = require("express");
const fs = require("fs");
const path = require("path");
const helmet = require("helmet");
const cors = require("cors");
const mongoose = require("mongoose");
const { apiRateLimiter } = require("./middlewares/rateLimit.middleware");

const app = express();
app.set("trust proxy", 1);

const allowedOrigins = [
  "http://localhost:3000",
  "http://localhost:5173",
  process.env.FRONTEND_URL ? process.env.FRONTEND_URL.replace(/\/$/, "") : null,
].filter(Boolean);

const corsOptions = {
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
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  credentials: true,
};

app.use(cors(corsOptions));
app.use(
  helmet({
    contentSecurityPolicy: false,
    frameguard: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: false,
  })
);
app.use(express.json({ limit: "2mb" }));
app.use("/api", apiRateLimiter);

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "API is running successfully",
    dbConnected: mongoose.connection.readyState === 1,
    uptimeSeconds: Math.floor(process.uptime()),
  });
});

app.use("/api/auth", require("./routes/auth.routes"));
app.use("/api/users", require("./routes/user.routes"));
app.use("/api/chats", require("./routes/chat.routes"));
app.use("/api/messages", require("./routes/message.routes"));
app.use("/api/status", require("./routes/status.routes"));
app.use("/api/settings", require("./routes/settings.routes"));
app.use("/api/admin", require("./routes/admin.routes"));

// Serve static files from uploads directories safely
const uploadsDir = path.join(__dirname, "..", "uploads");
fs.mkdirSync(uploadsDir, { recursive: true });
app.use("/uploads", express.static(uploadsDir));
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// Serve built React frontend
const frontendDistPath = path.join(__dirname, "..", "..", "frontend", "dist");
if (fs.existsSync(frontendDistPath)) {
  app.use(express.static(frontendDistPath));
  app.get("*", (req, res, next) => {
    if (req.path.startsWith("/api") || req.path.startsWith("/socket.io")) {
      return next();
    }
    res.sendFile(path.join(frontendDistPath, "index.html"), (err) => {
      if (err) next(err);
    });
  });
} else {
  app.get("/", (req, res) => {
    res.send("API is running successfully");
  });
}

// Graceful route-level fallback & Multer/Mongoose error handling
app.use((err, req, res, next) => {
  if (err && (err.name === "MulterError" || err.message?.includes("File type") || err.message?.includes("Unsupported file"))) {
    return res.status(400).json({ message: err.message, error: err.message });
  }
  if (
    err &&
    (err.name === "MongooseError" ||
      err.name === "MongoNetworkError" ||
      err.name === "MongoServerSelectionError" ||
      (err.message && err.message.includes("buffering timed out")))
  ) {
    console.warn("[AI Studio] Database offline — returning fallback response");
    if (req.method === "GET") {
      return res.json(req.path.endsWith("s") || req.path.endsWith("s/") ? [] : {});
    }
    return res.status(503).json({
      message: "Service temporarily unavailable (database offline)",
      error: "Service temporarily unavailable (database offline)",
    });
  }
  next(err);
});

app.use(require("./middlewares/error.middleware"));

module.exports = app;
