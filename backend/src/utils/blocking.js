const Block = require("../models/Block.model");
const User = require("../models/User.model");

async function isBlockedBetween(userAId, userBId) {
  const a = String(userAId);
  const b = String(userBId);
  if (a === b) {
    return { blockedByA: false, blockedByB: false, eitherBlocked: false };
  }

  const [blockDocs, users] = await Promise.all([
    Block.find({
      $or: [
        { blocker: a, blocked: b },
        { blocker: b, blocked: a },
      ],
    }).lean(),
    User.find({ _id: { $in: [a, b] } })
      .select("_id blockedUsers")
      .lean(),
  ]);

  const userA = users.find((u) => String(u._id) === a);
  const userB = users.find((u) => String(u._id) === b);

  const blockedByA =
    blockDocs.some((d) => String(d.blocker) === a && String(d.blocked) === b) ||
    Boolean(userA?.blockedUsers?.some((id) => String(id) === b));

  const blockedByB =
    blockDocs.some((d) => String(d.blocker) === b && String(d.blocked) === a) ||
    Boolean(userB?.blockedUsers?.some((id) => String(id) === a));

  return {
    blockedByA,
    blockedByB,
    eitherBlocked: blockedByA || blockedByB,
  };
}

async function blockUserPair(blockerId, blockedId) {
  await Promise.all([
    Block.updateOne(
      { blocker: blockerId, blocked: blockedId },
      { $setOnInsert: { blocker: blockerId, blocked: blockedId } },
      { upsert: true }
    ),
    User.findByIdAndUpdate(blockerId, { $addToSet: { blockedUsers: blockedId } }),
  ]);
}

async function unblockUserPair(blockerId, blockedId) {
  await Promise.all([
    Block.deleteOne({ blocker: blockerId, blocked: blockedId }),
    User.findByIdAndUpdate(blockerId, { $pull: { blockedUsers: blockedId } }),
  ]);
}

async function getBlockedListForUser(userId) {
  const [blockDocs, user] = await Promise.all([
    Block.find({ blocker: userId }).populate("blocked", "username avatar email about").lean(),
    User.findById(userId).populate("blockedUsers", "username avatar email about").lean(),
  ]);

  const byId = new Map();
  (user?.blockedUsers || []).forEach((u) => {
    if (u && u._id) byId.set(String(u._id), u);
  });
  (blockDocs || []).forEach((d) => {
    if (d.blocked && d.blocked._id) byId.set(String(d.blocked._id), d.blocked);
  });

  return Array.from(byId.values());
}

module.exports = {
  isBlockedBetween,
  blockUserPair,
  unblockUserPair,
  getBlockedListForUser,
};
