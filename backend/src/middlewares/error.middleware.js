module.exports = (err, req, res, _next) => {
  const uploadError = err?.name === "MulterError" || /file type|unsupported file/i.test(err?.message || "");
  if (uploadError) {
    const tooLarge = err.code === "LIMIT_FILE_SIZE";
    return res.status(tooLarge ? 413 : 400).json({
      message: tooLarge ? "The uploaded file exceeds the allowed size." : "This file type is not supported.",
    });
  }

  const databaseUnavailable = ["MongooseError", "MongoNetworkError", "MongoServerSelectionError"].includes(err?.name)
    || /buffering timed out/i.test(err?.message || "");
  if (databaseUnavailable) {
    console.error("Database request failed:", err.name);
    return res.status(503).json({ message: "Service temporarily unavailable. Please try again." });
  }

  const status = Number.isInteger(err?.statusCode) && err.statusCode >= 400 && err.statusCode < 500
    ? err.statusCode
    : 500;
  if (status >= 500) console.error("Unhandled request error:", err?.name || "Error");
  return res.status(status).json({
    message: status < 500 ? err.message : "An unexpected server error occurred.",
  });
};
