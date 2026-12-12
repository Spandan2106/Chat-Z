import { runSocketSession, scriptExceptions } from "./socket-session.js";
import { fail } from "k6";

export const options = {
  summaryTrendStats: ["avg", "min", "med", "max", "p(90)", "p(95)", "p(99)"],
  scenarios: {
    socket_smoke: {
      executor: "per-vu-iterations",
      vus: 1,
      iterations: 1,
      maxDuration: "30s",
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
    socket_unexpected_disconnects: ["count==0"],
    socket_errors: ["count==0"],
    k6_script_exceptions: ["count==0"],
    socketio_namespace_connect_latency: ["p(95)<1000"],
  },
};

export default function () {
  // No message persistence in smoke mode; this checks authenticated socket and room access.
  try {
    runSocketSession({ sessionMs: 5000, sendMessages: false });
  } catch (error) {
    scriptExceptions.add(1);
    console.error(`Smoke test aborted due to JavaScript/configuration error (type=${error?.name || "Error"}); credentials were not logged.`);
    fail("Smoke test JavaScript/configuration failure");
  }
}
