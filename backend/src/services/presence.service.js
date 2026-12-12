
const ONLINE_USERS_KEY = "presence:online-users";

const REMOVE_SOCKET_SCRIPT = `
  redis.call("SREM", KEYS[1], ARGV[1])

  local remaining = redis.call("SCARD", KEYS[1])

  if remaining == 0 then
    redis.call("DEL", KEYS[1])
    redis.call("SREM", KEYS[2], ARGV[2])
    return 1
  end

  return 0
`;

function createPresenceService(redis) {
  function userSocketsKey(userId) {
    return `presence:user:${userId}`;
  }

  async function addSocket(userId, socketId) {
    const result = await redis
      .multi()
      .sAdd(userSocketsKey(userId), socketId)
      .sAdd(ONLINE_USERS_KEY, userId)
      .exec();
    // Redis SADD returns 1 only when this is the user's first live socket.
    return Number(result?.[1]) === 1;
  }

  async function removeSocket(userId, socketId) {
    const result = await redis.eval(REMOVE_SOCKET_SCRIPT, {
      keys: [
        userSocketsKey(userId),
        ONLINE_USERS_KEY,
      ],
      arguments: [socketId, userId],
    });

    return {
      isOffline: Number(result) === 1,
    };
  }

  async function isOnline(userId) {
    return redis.sIsMember(
      ONLINE_USERS_KEY,
      String(userId)
    );
  }

  async function getOnlineUsers() {
    return redis.sMembers(ONLINE_USERS_KEY);
  }

  return {
    addSocket,
    removeSocket,
    isOnline,
    getOnlineUsers,
  };
}

module.exports = createPresenceService;
