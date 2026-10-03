import { io, type Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "../lib/socket-events";
import { PROGRESS_THROTTLE_MS } from "../lib/socket-events";

const SERVER_URL = process.env.TYPE_ROYALE_URL ?? "http://localhost:3000";
const DEFAULT_NAME = "Demo Rival";
const DEFAULT_WPM = 42;
const DEFAULT_ACCURACY = 98;
const JOIN_DELAY_MS = 3_000;

const roomId = process.argv[2]?.trim().toUpperCase();

if (!roomId) {
  console.error("Usage: npm run demo:opponent -- ROOMCODE");
  process.exit(1);
}

let targetText = "";
let joinTimer: ReturnType<typeof setTimeout> | null = null;
let progressTimer: ReturnType<typeof setInterval> | null = null;

const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io(SERVER_URL, {
  path: "/socket.io",
  reconnection: false,
});

function stopProgress() {
  if (progressTimer) {
    clearInterval(progressTimer);
    progressTimer = null;
  }
}

function shutdown(exitCode = 0) {
  if (joinTimer) {
    clearTimeout(joinTimer);
    joinTimer = null;
  }
  stopProgress();
  socket.disconnect();
  process.exit(exitCode);
}

socket.on("connect", () => {
  console.log(`Connected as ${DEFAULT_NAME}. Joining room ${roomId} in 3 seconds...`);
  joinTimer = setTimeout(() => {
    joinTimer = null;
    socket.emit("room:join", { username: DEFAULT_NAME, roomId });
  }, JOIN_DELAY_MS);
});

socket.on("connect_error", (error) => {
  console.error(`Could not connect to ${SERVER_URL}: ${error.message}`);
  console.error("Start Type Royale with `npm run dev` first.");
  shutdown(1);
});

socket.on("room:error", ({ message }) => {
  console.error(`Could not join room ${roomId}: ${message}`);
  shutdown(1);
});

socket.on("game:countdown", ({ targetText: nextTarget, countdownSeconds }) => {
  targetText = nextTarget;
  console.log(`Joined. Race starts in ${countdownSeconds} seconds.`);
});

socket.on("game:start", () => {
  const startedAt = Date.now();
  console.log(`Typing at about ${DEFAULT_WPM} WPM...`);

  progressTimer = setInterval(() => {
    const elapsedMinutes = (Date.now() - startedAt) / 60_000;
    const typedChars = Math.min(
      targetText.length,
      Math.floor(DEFAULT_WPM * 5 * elapsedMinutes),
    );

    socket.emit("game:progress", {
      typedChars,
      wpm: DEFAULT_WPM,
      accuracy: DEFAULT_ACCURACY,
    });

    if (typedChars >= targetText.length) {
      stopProgress();
      socket.emit("game:finished", {
        wpm: DEFAULT_WPM,
        accuracy: DEFAULT_ACCURACY,
      });
    }
  }, PROGRESS_THROTTLE_MS);
});

socket.on("game:over", ({ results, winnerId }) => {
  stopProgress();

  for (const result of results) {
    const outcome = result.id === winnerId ? " (winner)" : "";
    console.log(
      `${result.username}: ${result.wpm} WPM, ${result.accuracy}% accuracy${outcome}`,
    );
  }

  shutdown();
});

process.on("SIGINT", () => shutdown());
process.on("SIGTERM", () => shutdown());
