module.exports = (io, socket, onlineUsers) => {
  const user = socket.user;
  if (!user || !user._id) return;

  socket.on("is-user-online", (targetUserId, callback) => {
    if (typeof callback !== "function") return;
    const isOnline = Boolean(onlineUsers && onlineUsers.has(String(targetUserId)));
    callback({ isOnline });
  });

  socket.on("get-online-users", (callback) => {
    if (typeof callback !== "function") return;
    const ids = onlineUsers ? Array.from(onlineUsers.keys()) : [];
    callback(ids);
  });
};
