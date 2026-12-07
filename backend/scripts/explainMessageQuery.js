const path = require("path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");
const Message = require("../src/models/Message.model");
const connectDB = require("../src/config/db");
const { isValidObjectId } = require("../src/utils/authHelpers");

dotenv.config({ path: path.join(__dirname, "../.env") });
dotenv.config({ path: path.join(__dirname, "../../.env") });

function summarizeExplain(explain) {
  const stages = [];
  const collectStages = (plan) => {
    if (!plan || typeof plan !== "object") return;
    if (typeof plan.stage === "string") {
      stages.push(plan.indexName ? `${plan.stage}:${plan.indexName}` : plan.stage);
    }
    Object.values(plan).forEach((value) => {
      if (Array.isArray(value)) value.forEach(collectStages);
      else if (value && typeof value === "object") collectStages(value);
    });
  };
  collectStages(explain.queryPlanner.winningPlan);

  return {
    nReturned: explain.executionStats.nReturned,
    totalKeysExamined: explain.executionStats.totalKeysExamined,
    totalDocsExamined: explain.executionStats.totalDocsExamined,
    executionTimeMillis: explain.executionStats.executionTimeMillis,
    stages,
  };
}

async function explainMessageQuery() {
  const [chatId, userId, beforeCreatedAt, beforeId] = process.argv.slice(2);
  if (
    !isValidObjectId(chatId) ||
    !isValidObjectId(userId) ||
    ((beforeCreatedAt || beforeId) &&
      (
        !beforeCreatedAt ||
        !isValidObjectId(beforeId) ||
        Number.isNaN(Date.parse(beforeCreatedAt))
      ))
  ) {
    throw new Error(
      "Usage: node scripts/explainMessageQuery.js <CHAT_ID> <USER_ID> [BEFORE_CREATED_AT BEFORE_ID]"
    );
  }

  try {
    await connectDB();
    const filter = {
      chatId,
      deletedFor: { $ne: userId },
    };
    if (beforeCreatedAt && beforeId) {
      const cursorDate = new Date(beforeCreatedAt);
      filter.$or = [
        { createdAt: { $lt: cursorDate } },
        { createdAt: cursorDate, _id: { $lt: beforeId } },
      ];
    }

    const buildQuery = () => Message.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .limit(51)
      .select("chatId sender content fileName type status replyTo reactions isEdited editedAt isDeleted isForwarded createdAt updatedAt");
    const collectionScanBaseline = await buildQuery()
      .hint({ $natural: 1 })
      .explain("executionStats");
    const indexedQuery = await buildQuery().explain("executionStats");

    console.log(JSON.stringify({
      collectionScanBaseline: summarizeExplain(collectionScanBaseline),
      indexedQuery: summarizeExplain(indexedQuery),
    }, null, 2));
  } finally {
    await mongoose.disconnect();
  }
}

explainMessageQuery().catch((error) => {
  console.error("Message query explain failed:", error.message);
  process.exitCode = 1;
});
