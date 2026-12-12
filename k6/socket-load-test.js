import { runSocketSession } from "./socket-session.js";

const target = Number(__ENV.VUS || 50);
const rampUp = __ENV.RAMP_UP || "15s";
const steady = __ENV.STEADY || "45s";
const rampDown = __ENV.RAMP_DOWN || "15s";
const sessionSeconds = Number(__ENV.SESSION_SECONDS || 15);

if (!Number.isInteger(target) || target < 1) {
  throw new Error("VUS must be a positive integer.");
}
if (!Number.isFinite(sessionSeconds) || sessionSeconds < 3) {
  throw new Error("SESSION_SECONDS must be at least 3.");
}
export const options = {
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  scenarios: {
    socket_load: {
      executor: "ramping-vus",
      startVUs: 0,
      stages: [
        { duration: rampUp, target },
        { duration: steady, target },
        { duration: rampDown, target: 0 },
      ],
      gracefulRampDown: `${sessionSeconds + 2}s`,
      gracefulStop: `${sessionSeconds + 2}s`,
    },
  },
  thresholds: {
    engine_io_connection_observations: ["count>=1"],
    engine_io_connection_success: ["rate==1"],
    engine_io_connection_latency_observations: ["count>=1"],
    socketio_namespace_connection_observations: ["count>=1"],
    socketio_namespace_success: ["rate==1"],
    socketio_namespace_connect_latency_observations: ["count>=1"],
    socket_setup_observations: ["count>=1"],
    socket_setup_success: ["rate==1"],
    socket_room_join_observations: ["count>=1"],
    socket_room_join_success: ["rate==1"],
    socket_message_send_success: ["rate==1"],
    socket_message_delivery_success: ["rate==1"],
    socket_unexpected_disconnects: ["count==0"],
    socket_errors: ["count==0"],
    k6_script_exceptions: ["count==0"],
    socketio_namespace_connect_latency: ["p(95)<1000"],
    socket_message_delivery_latency: ["p(95)<1000"],
  },
};

export default function () {
  runSocketSession({ sessionMs: sessionSeconds * 1000, sendMessages: true });
}
