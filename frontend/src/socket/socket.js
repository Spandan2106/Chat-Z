import { io } from "socket.io-client";

const SOCKET_URL = import.meta.env.VITE_API_URL
  ? import.meta.env.VITE_API_URL.replace(/\/api$/, "")
  : window.location.origin;

export const socket = io(SOCKET_URL, {
  withCredentials: true,
  reconnectionDelay: 1000,
  reconnection: true,
  reconnectionAttempts: 15,
  transports: ["websocket", "polling"],
  autoConnect: false,
  auth: {
    token: null,
  },
});

export const connectSocketWithAuth = (token) => {
  socket.auth = { token: token || null };
  if (socket.connected) {
    socket.disconnect();
  }
  socket.connect();
};

export const disconnectSocket = () => {
  socket.auth = { token: null };
  if (socket.connected) {
    socket.disconnect();
  }
};

export const updateSocketAuth = (userOrToken) => {
  if (!userOrToken) {
    disconnectSocket();
    return;
  }
  const token = typeof userOrToken === "string" ? userOrToken : userOrToken?.token || null;
  connectSocketWithAuth(token);
};
