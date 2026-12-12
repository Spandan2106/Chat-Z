
module.exports = (io, socket, presence) => {
  const user = socket.user;

  if (!user || !user._id || !presence) return;

  // Check whether a particular user is online.
  socket.on("is-user-online", async (targetUserId, callback) => {
    if (typeof callback !== "function") return;

    try {
      const isOnline = await presence.isOnline(
        String(targetUserId)
      );

      callback({ isOnline });
    } catch (error) {
      console.error("Online status check failed:", error.message);

      callback({
        isOnline: false,
        error: "Presence unavailable",
      });
    }
  });

  // Get all currently online users.
  socket.on("get-online-users", async (callback) => {
    if (typeof callback !== "function") return;

    try {
      const ids = await presence.getOnlineUsers();

      callback(ids);
    } catch (error) {
      console.error("Online users retrieval failed:", error.message);

      callback([]);
    }
  });
};
