const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const uploadsDir = path.join(__dirname, "../../uploads");
fs.mkdirSync(uploadsDir, { recursive: true });

const ALLOWED_MIME_PREFIXES = ["image/", "audio/", "video/"];
const ALLOWED_EXACT_MIMES = new Set([
  "application/pdf",
  "text/plain",
  "application/zip",
  "application/x-zip-compressed",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
]);
const BLOCKED_MIMES = new Set([
  "image/svg+xml",
  "text/html",
  "application/javascript",
  "text/javascript",
  "application/x-msdownload",
  "application/x-sh",
]);
const BLOCKED_EXTS = new Set([".svg", ".html", ".htm", ".js", ".mjs", ".cjs", ".exe", ".bat", ".sh", ".php"]);

function createUploader({ imagesOnly = false, maxBytes = 10 * 1024 * 1024 } = {}) {
  const storage = multer.diskStorage({
    destination: (_req, _file, cb) => cb(null, uploadsDir),
    filename: (_req, file, cb) => {
      const ext = path.extname(file.originalname || "").toLowerCase().replace(/[^a-z0-9.]/g, "");
      const safeExt = BLOCKED_EXTS.has(ext) ? "" : ext.slice(0, 10);
      cb(null, `${crypto.randomBytes(16).toString("hex")}${safeExt}`);
    },
  });

  return multer({
    storage,
    limits: { fileSize: maxBytes },
    fileFilter: (_req, file, cb) => {
      const mime = (file.mimetype || "").toLowerCase();
      const ext = path.extname(file.originalname || "").toLowerCase();
      if (BLOCKED_MIMES.has(mime) || BLOCKED_EXTS.has(ext)) {
        return cb(new Error("File type not allowed"));
      }
      if (imagesOnly) {
        if (mime.startsWith("image/") && mime !== "image/svg+xml") {
          return cb(null, true);
        }
        return cb(new Error("Only raster image files (PNG, JPG, WebP, GIF) are allowed"));
      }
      const allowed =
        ALLOWED_MIME_PREFIXES.some((prefix) => mime.startsWith(prefix)) ||
        ALLOWED_EXACT_MIMES.has(mime);
      if (!allowed) {
        return cb(new Error("Unsupported file type"));
      }
      cb(null, true);
    },
  });
}

module.exports = {
  uploadsDir,
  createUploader,
};
