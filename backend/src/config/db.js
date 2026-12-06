const mongoose = require("mongoose");

mongoose.set("bufferCommands", false);

module.exports = async () => {
  const mongoUri = process.env.MONGO_URI;
  if (!mongoUri) {
    console.warn("[AI Studio] MONGO_URI is not configured — running without MongoDB connection");
    return false;
  }

  try {
    await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000,
    });
    console.log("MongoDB connected");
    return true;
  } catch (err) {
    console.warn("[AI Studio] MongoDB not connected — some features may not work:", err.message);
    return false;
  }
};
