const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({ path: path.join(__dirname, "../.env") });

async function cleanup() {
  if (process.env.K6_TEST_MODE !== "true") {
    throw new Error("Refusing cleanup unless K6_TEST_MODE=true is explicitly set.");
  }

  const runId = process.env.K6_RUN_ID || "";
  const chatId = process.env.K6_TEST_CHAT_ID || "";
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(runId)) {
    throw new Error("Set K6_RUN_ID to the unique ID used for this test run.");
  }
  if (!/^[a-f\d]{24}$/i.test(chatId)) {
    throw new Error("Set K6_TEST_CHAT_ID to the test chat ObjectId.");
  }
  if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not configured.");
  const dbName = new URL(process.env.MONGO_URI).pathname.replace(/^\//, "");
  if (dbName !== "chat_z_k6") {
    throw new Error("Cleanup is restricted to the dedicated chat_z_k6 database.");
  }

  await mongoose.connect(process.env.MONGO_URI);
  const Message = require("../src/models/Message.model");
  const Chat = require("../src/models/Chat.model");
  const matching = await Message.find({
    chatId,
    content: { $regex: `^k6:${runId}:` },
  }).select("_id").lean();
  if (matching.length) {
    const ids = matching.map((message) => message._id);
    await Message.deleteMany({ _id: { $in: ids } });
    const latest = await Message.findOne({ chatId }).sort({ createdAt: -1, _id: -1 }).select("_id").lean();
    await Chat.updateOne(
      { _id: chatId, latestMessage: { $in: ids } },
      { $set: { latestMessage: latest?._id || null } }
    );
  }
  console.log(`Removed ${matching.length} messages for k6 run ${runId} from the isolated test chat.`);
}

cleanup()
  .catch((error) => {
    console.error(`k6 cleanup failed: ${error.message}`);
    process.exitCode = 1;
  })
  .finally(async () => mongoose.disconnect());
