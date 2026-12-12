
const { createClient } = require("redis");

let pubClient;
let subClient;

async function connectRedis() {
  const redisUrl = process.env.REDIS_URL;

  if (!redisUrl) {
    throw new Error("REDIS_URL is not configured");
  }

  pubClient = createClient({
    url: redisUrl,
    socket: {
      reconnectStrategy: (retries) => {
        if (retries >= 5) {
          return new Error("Redis connection failed after 5 retries");
        }
        return Math.min(retries * 500, 5000);
      },
    },
  });

  pubClient.on("error", (error) => {
    console.error("Redis Publisher Error:", error.message);
  });

  await pubClient.connect();

  subClient = pubClient.duplicate();

  subClient.on("error", (error) => {
    console.error("Redis Subscriber Error:", error.message);
  });

  await subClient.connect();

  console.log("Redis Publisher connected");
  console.log("Redis Subscriber connected");

  return {
    pubClient,
    subClient,
  };
}

async function disconnectRedis() {
  const clients = [subClient, pubClient];

  for (const client of clients) {
    if (client?.isOpen) {
      try {
        await client.quit();
      } catch (error) {
        console.error("Redis shutdown error:", error.message);
      }
    }
  }
}

module.exports = {
  connectRedis,
  disconnectRedis,
};
