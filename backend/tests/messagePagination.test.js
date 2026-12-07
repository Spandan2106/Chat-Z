const test = require("node:test");
const assert = require("node:assert/strict");
const Message = require("../src/models/Message.model");
const Chat = require("../src/models/Chat.model");
const { allMessages } = require("../src/controllers/message.controller");

const chatId = "507f1f77bcf86cd799439011";
const userId = "507f1f77bcf86cd799439012";
const cursorId = "507f1f77bcf86cd799439013";

function createResponse() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(body) {
      this.body = body;
      return this;
    },
  };
}

function authorizedRequest(query) {
  return {
    params: { chatId },
    query,
    user: { _id: userId, role: "user" },
  };
}

test("message history uses the cursor and returns the page in chronological order", async () => {
  const originalFindById = Chat.findById;
  const originalFind = Message.find;
  const cursorDate = "2026-12-01T10:00:00.000Z";
  const results = [
    { _id: "507f1f77bcf86cd799439016", createdAt: new Date("2026-12-01T12:00:00.000Z") },
    { _id: "507f1f77bcf86cd799439015", createdAt: new Date("2026-12-01T11:00:00.000Z") },
    { _id: "507f1f77bcf86cd799439014", createdAt: new Date("2026-12-01T09:00:00.000Z") },
  ];
  let capturedFilter;
  let capturedSort;
  let capturedLimit;
  let capturedProjection;

  try {
    Chat.findById = () => ({
      select() {
        return this;
      },
      lean: async () => ({ users: [userId], isSupportChat: false }),
    });
    Message.find = (filter) => {
      capturedFilter = filter;
      return {
        sort(value) {
          capturedSort = value;
          return this;
        },
        limit(value) {
          capturedLimit = value;
          return this;
        },
        select(value) {
          capturedProjection = value;
          return this;
        },
        populate() {
          return this;
        },
        lean() {
          return Promise.resolve(results);
        },
      };
    };

    const response = createResponse();
    await allMessages(
      {
        ...authorizedRequest({
          limit: "2",
          beforeCreatedAt: cursorDate,
          beforeId: cursorId,
        }),
        params: { chatId },
      },
      response
    );

    assert.equal(response.statusCode, 200);
    assert.deepEqual(response.body.messages.map((message) => message._id), [
      "507f1f77bcf86cd799439015",
      "507f1f77bcf86cd799439016",
    ]);
    assert.equal(response.body.hasMore, true);
    assert.equal(response.body.nextCursor.beforeId, "507f1f77bcf86cd799439015");
    assert.deepEqual(capturedSort, { createdAt: -1, _id: -1 });
    assert.equal(capturedLimit, 3);
    assert.match(capturedProjection, /sender/);
    assert.deepEqual(capturedFilter.$or, [
      { createdAt: { $lt: new Date(cursorDate) } },
      { createdAt: new Date(cursorDate), _id: { $lt: cursorId } },
    ]);
  } finally {
    Chat.findById = originalFindById;
    Message.find = originalFind;
  }
});

test("message history rejects incomplete pagination cursors", async () => {
  const originalFindById = Chat.findById;
  const originalFind = Message.find;

  try {
    Chat.findById = () => ({
      select() {
        return this;
      },
      lean: async () => ({ users: [userId], isSupportChat: false }),
    });
    Message.find = () => {
      throw new Error("Message query should not run for an invalid cursor");
    };

    const response = createResponse();
    await allMessages(authorizedRequest({ beforeId: cursorId }), response);

    assert.equal(response.statusCode, 400);
    assert.deepEqual(response.body, { message: "Invalid pagination cursor" });
  } finally {
    Chat.findById = originalFindById;
    Message.find = originalFind;
  }
});
