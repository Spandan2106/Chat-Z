import ws from "k6/ws";
import { Counter, Gauge, Rate, Trend } from "k6/metrics";

export const engineConnections = new Rate("engine_io_connection_success");
export const engineConnectionObservations = new Counter("engine_io_connection_observations");
export const namespaceConnections = new Rate("socketio_namespace_success");
export const namespaceConnectionObservations = new Counter("socketio_namespace_connection_observations");
export const socketSetup = new Rate("socket_setup_success");
export const socketSetupObservations = new Counter("socket_setup_observations");
export const chatJoins = new Rate("socket_room_join_success");
export const chatJoinObservations = new Counter("socket_room_join_observations");
export const messageSends = new Rate("socket_message_send_success");
export const messageDeliveries = new Rate("socket_message_delivery_success");
export const unexpectedDisconnects = new Counter("socket_unexpected_disconnects");
export const socketErrors = new Counter("socket_errors");
export const scriptExceptions = new Counter("k6_script_exceptions");
export const activeSockets = new Gauge("active_socket_connections");
export const engineLatency = new Trend("engine_io_connection_latency", true);
export const engineLatencyObservations = new Counter("engine_io_connection_latency_observations");
export const namespaceLatency = new Trend("socketio_namespace_connect_latency", true);
export const namespaceLatencyObservations = new Counter("socketio_namespace_connect_latency_observations");
export const messageLatency = new Trend("socket_message_delivery_latency", true);
export const typingSent = new Counter("typing_events_sent");
export const typingReceived = new Counter("typing_events_received");
export const stopTypingSent = new Counter("stop_typing_events_sent");
export const stopTypingReceived = new Counter("stop_typing_events_received");
export const receivedTestMessages = new Counter("test_messages_received");

let fileConfig = {};
try {
  fileConfig = JSON.parse(open("./test-config.json"));
} catch {
  // Runtime environment variables can be used instead of a local ignored file.
}

function parseSocketPacket(packet, expectedType) {
  if (!packet.startsWith(expectedType)) return null;
  let rest = packet.slice(expectedType.length);
  let id = null;
  const idMatch = rest.match(/^(\d+)/);
  if (idMatch) {
    id = idMatch[1];
    rest = rest.slice(id.length);
  }
  try {
    return { id, data: JSON.parse(rest) };
  } catch {
    return null;
  }
}

function errorCategory(error) {
  const message = String(error?.message || error || "unknown").toLowerCase();
  if (message.includes("auth") || message.includes("token")) return "authentication";
  if (message.includes("timeout")) return "timeout";
  if (message.includes("redis") || message.includes("database")) return "dependency";
  return "transport_or_protocol";
}

function guardSocketCallback(socket, callback) {
  return (...args) => {
    try {
      callback(...args);
    } catch (error) {
      scriptExceptions.add(1);
      socketErrors.add(1, { category: "script_exception" });
      console.error(`Socket test callback threw (type=${error?.name || "Error"}); credentials were not logged.`);
      try {
        socket.close();
      } catch {
        // The test is already recording the callback exception.
      }
    }
  };
}

export function runSocketSession({ sessionMs, sendMessages = true }) {
  const tokenPool = Array.isArray(fileConfig.tokens) ? fileConfig.tokens.filter(Boolean) : [];
  const token = __ENV.K6_TEST_TOKEN || tokenPool[(__VU - 1) % Math.max(tokenPool.length, 1)] || fileConfig.token;
  const chatId = __ENV.K6_TEST_CHAT_ID || fileConfig.chatId;
  const baseUrl = __ENV.BASE_URL || fileConfig.baseUrl || "http://localhost:5001";
  const baseMatch = String(baseUrl).match(
    /^(https?):\/\/(localhost|127\.0\.0\.1|\[::1\])(?::([0-9]{1,5}))?\/?$/i
  );

  if (!token || !chatId) {
    throw new Error("Set K6_TEST_TOKEN and K6_TEST_CHAT_ID for a valid local test account and chat.");
  }
  if (!/^[^.]+\.[^.]+\.[^.]+$/.test(token) || token.startsWith("REPLACE_")) {
    throw new Error("The k6 test token is missing or is still a placeholder.");
  }
  if (sendMessages && (
    fileConfig.testMode !== true ||
    fileConfig.enableMessages !== true ||
    !/^[A-Za-z0-9_-]{1,64}$/.test(__ENV.K6_RUN_ID || "")
  )) {
    throw new Error("Message load requires K6_TEST_MODE=true, K6_ENABLE_MESSAGES=true, and a unique K6_RUN_ID on an isolated test database.");
  }
  if (!/^[a-f\d]{24}$/i.test(chatId)) {
    throw new Error("K6_TEST_CHAT_ID must be a valid MongoDB ObjectId for a chat the test user can access.");
  }
  if (!baseMatch) {
    throw new Error("BASE_URL must be a localhost/loopback HTTP(S) origin, with no path, query, or credentials.");
  }
  const port = baseMatch[3] ? Number(baseMatch[3]) : null;
  if (port !== null && (port < 1 || port > 65535)) {
    throw new Error("BASE_URL contains an invalid port.");
  }

  // Narrow local-origin parsing avoids browser/Node URL globals in k6's Goja runtime.
  const socketScheme = baseMatch[1].toLowerCase() === "https" ? "wss" : "ws";
  const socketHost = baseMatch[2] + (port === null ? "" : `:${port}`);
  const wsUrl = `${socketScheme}://${socketHost}/socket.io/?EIO=4&transport=websocket`;
  const startedAt = Date.now();
  const runId = __ENV.K6_RUN_ID || "local";
  const content = `k6:${runId}:${__VU}:${__ITER}`;
  let engineOpen = false;
  let namespaceOpen = false;
  let expectedClose = false;
  let activeRecorded = false;
  let setupComplete = false;
  let joinComplete = false;
  let messageStartedAt = 0;
  let delivered = false;
  let sentMessage = false;
  let messageAcked = false;
  let engineObservationRecorded = false;
  let namespaceObservationRecorded = false;
  let setupObservationRecorded = false;
  let joinObservationRecorded = false;
  const earlyMessages = new Set();
  const recordEngineObservation = (success) => {
    if (engineObservationRecorded) return;
    engineObservationRecorded = true;
    engineConnections.add(success);
    engineConnectionObservations.add(1);
  };
  const recordNamespaceObservation = (success) => {
    if (namespaceObservationRecorded) return;
    namespaceObservationRecorded = true;
    namespaceConnections.add(success);
    namespaceConnectionObservations.add(1);
  };
  const recordSetupObservation = (success) => {
    if (setupObservationRecorded) return;
    setupObservationRecorded = true;
    socketSetup.add(success);
    socketSetupObservations.add(1);
  };
  const recordJoinObservation = (success) => {
    if (joinObservationRecorded) return;
    joinObservationRecorded = true;
    chatJoins.add(success);
    chatJoinObservations.add(1);
  };

  const response = ws.connect(
    wsUrl,
    { tags: { test_type: "socket_io" } },
    (socket) => {
      socket.on("open", guardSocketCallback(socket, () => {
        socket.setTimeout(guardSocketCallback(socket, () => {
          expectedClose = true;
          socket.close();
        }), sessionMs);
      }));

      socket.on("message", guardSocketCallback(socket, (raw) => {
        if (raw.startsWith("0{")) {
          if (!engineOpen) {
            engineOpen = true;
            recordEngineObservation(true);
            engineLatency.add(Date.now() - startedAt);
            engineLatencyObservations.add(1);
            // Namespace CONNECT carries Socket.IO auth for the server middleware.
            socket.send(`40${JSON.stringify({ token })}`);
          }
          return;
        }

        // Engine.IO v4 server ping; reply with pong to keep sessions alive.
        if (raw === "2") {
          socket.send("3");
          return;
        }

        if (raw.startsWith("40{")) {
          if (!namespaceOpen) {
            namespaceOpen = true;
            activeSockets.add(1);
            activeRecorded = true;
            recordNamespaceObservation(true);
            namespaceLatency.add(Date.now() - startedAt);
            namespaceLatencyObservations.add(1);
            socket.send('421["setup",{}]');
          }
          return;
        }

        if (raw.startsWith("44")) {
          const error = parseSocketPacket(raw, "44")?.data;
          const category = errorCategory(error?.message || "namespace rejected");
          socketErrors.add(1, { category });
          console.error(`Socket.IO namespace rejected (category=${category}); auth details were not logged.`);
          socket.close();
          return;
        }

        const ack = parseSocketPacket(raw, "43");
        if (ack?.id === "1") {
          const result = ack.data?.[0];
          setupComplete = Boolean(result?.ok);
          recordSetupObservation(setupComplete);
          if (!setupComplete) {
            socketErrors.add(1, { category: "setup_rejected" });
            console.error("Socket.IO setup acknowledgement was rejected.");
            socket.close();
            return;
          }
          socket.send(`422["join-chat",${JSON.stringify(chatId)}]`);
          return;
        }

        if (ack?.id === "2") {
          const result = ack.data?.[0];
          joinComplete = Boolean(result?.ok);
          recordJoinObservation(joinComplete);
          if (!joinComplete) {
            socketErrors.add(1, { category: "room_join_rejected" });
            console.error("Chat room join was rejected; verify the local test user belongs to this chat.");
            socket.close();
            return;
          }

          socket.send(`42["typing",${JSON.stringify({ chatId })}]`);
          typingSent.add(1);
          socket.setTimeout(guardSocketCallback(socket, () => {
            socket.send(`42["stop-typing",${JSON.stringify({ chatId })}]`);
            stopTypingSent.add(1);
          }), 250);

          if (sendMessages) {
            messageStartedAt = Date.now();
            sentMessage = true;
            socket.send(`423["send-message",${JSON.stringify({ chatId, content })}]`);
          }
          return;
        }

        if (ack?.id === "3") {
          const result = ack.data?.[0];
          const message = result?.message;
          messageAcked = Boolean(result?.ok && message?._id);
          messageSends.add(messageAcked);
          if (!messageAcked) {
            socketErrors.add(1, { category: "message_send_rejected" });
            return;
          }
          if (earlyMessages.has(String(message._id)) && !delivered) {
            delivered = true;
            messageDeliveries.add(true);
            messageLatency.add(Date.now() - messageStartedAt);
          }
          return;
        }

        const event = parseSocketPacket(raw, "42")?.data;
        if (!Array.isArray(event)) return;
        if (event[0] === "user-typing") typingReceived.add(1);
        if (event[0] === "stop-typing") stopTypingReceived.add(1);
        if (event[0] === "message received" && event[1]?.content === content) {
          const messageId = String(event[1]?._id || "");
          if (messageId && !earlyMessages.has(messageId)) {
            earlyMessages.add(messageId);
            receivedTestMessages.add(1);
            if (sentMessage && !delivered && messageStartedAt) {
              delivered = true;
              messageDeliveries.add(true);
              messageLatency.add(Date.now() - messageStartedAt);
            }
          }
        }
      }));

      socket.on("error", guardSocketCallback(socket, (error) => {
        const category = errorCategory(error);
        socketErrors.add(1, { category });
        console.error(`Socket.IO test socket error (category=${category}); credentials were not logged.`);
      }));

      socket.on("close", guardSocketCallback(socket, () => {
        if (activeRecorded) activeSockets.add(-1);
        if (sentMessage && messageStartedAt && !delivered) messageDeliveries.add(false);
        if (sentMessage && !messageAcked) messageSends.add(false);
        if (!expectedClose && namespaceOpen) unexpectedDisconnects.add(1);
        if (!engineOpen) recordEngineObservation(false);
        if (engineOpen && !namespaceOpen) recordNamespaceObservation(false);
        if (namespaceOpen && !setupComplete) recordSetupObservation(false);
        if (setupComplete && !joinComplete) recordJoinObservation(false);
      }));
    }
  );

  if (!response || response.status !== 101) {
    recordEngineObservation(false);
    socketErrors.add(1, { category: "websocket_upgrade_failed" });
    console.error(`Local WebSocket upgrade failed (status=${response?.status || "no response"}).`);
  }
}
