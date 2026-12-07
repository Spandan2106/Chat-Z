const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const Message = require("../src/models/Message.model");
const connectDB = require("../src/config/db");

dotenv.config({ path: path.join(__dirname, "../.env") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

const messageHistoryIndex = { chatId: 1, createdAt: -1, _id: -1 };

async function createIndexes() {
  try {
    await connectDB();
    const indexName = await Message.collection.createIndex(messageHistoryIndex);
    const indexes = await Message.collection.indexes();
    const createdIndex = indexes.find((index) => index.name === indexName);

    if (!createdIndex) {
      throw new Error("Message history index was not found after creation");
    }

    console.log("Message history index verified:", createdIndex);
  } catch (error) {
    console.error("Index creation failed:", error.message);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
}

createIndexes().catch((error) => {
  console.error("Index setup failed:", error.message);
  process.exitCode = 1;
});
