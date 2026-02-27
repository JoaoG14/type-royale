import { createServer } from "http";
import { parse } from "url";
import next from "next";
import { Server } from "socket.io";
import type { ClientToServerEvents, ServerToClientEvents } from "./lib/socket-events";
import { GAME_DURATION_SECONDS, COUNTDOWN_SECONDS, TARGET_TEXTS } from "./lib/socket-events";

const dev = process.env.NODE_ENV !== "production";
const app = next({ dev });
const handle = app.getRequestHandler();

// ── Data structures ───────────────────────────────────────────────────────────

interface PlayerState {
  id: string;
  username: string;
  typedChars: number;
  wpm: number;
  accuracy: number;
  finished: boolean;
}

type RoomPhase = "waiting" | "countdown" | "playing" | "finished";

interface Room {
  id: string;
  players: Map<string, PlayerState>;
  phase: RoomPhase;
  targetText: string;
  timerHandle: ReturnType<typeof setTimeout> | null;
  startedAt: number;
  isPrivate: boolean;
}

const matchmakingQueue: string[] = []; // socket IDs waiting for a random match
const rooms = new Map<string, Room>();

// ── Helpers ───────────────────────────────────────────────────────────────────

/** Generate a 6-char uppercase code without ambiguous chars (O, 0, I, 1) */
function generateRoomId(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let result = "";
  for (let i = 0; i < 6; i++) {
    result += chars[Math.floor(Math.random() * chars.length)];
  }
  // Retry on collision (practically impossible but safe)
  return rooms.has(result) ? generateRoomId() : result;
}

function randomText(): string {
  return TARGET_TEXTS[Math.floor(Math.random() * TARGET_TEXTS.length)];
}

// ── Game lifecycle ────────────────────────────────────────────────────────────

function startCountdown(io: Server<ClientToServerEvents, ServerToClientEvents>, room: Room) {
  room.phase = "countdown";

  const players = [...room.players.values()].map((p) => ({
    id: p.id,
    username: p.username,
  }));

  io.to(room.id).emit("game:countdown", {
    targetText: room.targetText,
    players,
    countdownSeconds: COUNTDOWN_SECONDS,
  });

  room.timerHandle = setTimeout(() => {
    startGame(io, room);
  }, COUNTDOWN_SECONDS * 1000);
}

function startGame(io: Server<ClientToServerEvents, ServerToClientEvents>, room: Room) {
  room.phase = "playing";
  room.startedAt = Date.now();

  io.to(room.id).emit("game:start", { startedAt: room.startedAt });

  room.timerHandle = setTimeout(() => {
    endGame(io, room);
  }, GAME_DURATION_SECONDS * 1000);
}

function endGame(io: Server<ClientToServerEvents, ServerToClientEvents>, room: Room) {
  if (room.phase === "finished") return;
  room.phase = "finished";

  if (room.timerHandle) {
    clearTimeout(room.timerHandle);
    room.timerHandle = null;
  }

  const playerList = [...room.players.values()];
  const results = playerList.map((p) => ({
    id: p.id,
    username: p.username,
    wpm: p.wpm,
    accuracy: p.accuracy,
    finished: p.finished,
  }));

  // Winner = highest WPM; tie → null
  const maxWpm = Math.max(...playerList.map((p) => p.wpm));
  const topPlayers = playerList.filter((p) => p.wpm === maxWpm);
  const winnerId = topPlayers.length === 1 ? topPlayers[0].id : null;

  io.to(room.id).emit("game:over", { results, winnerId });

  // Clean up room after 60 seconds
  setTimeout(() => rooms.delete(room.id), 60_000);
}

function createAndStartRoom(
  io: Server<ClientToServerEvents, ServerToClientEvents>,
  socketId1: string,
  socketId2: string,
  isPrivate: boolean
) {
  const roomId = generateRoomId();
  const room: Room = {
    id: roomId,
    players: new Map(),
    phase: "waiting",
    targetText: randomText(),
    timerHandle: null,
    startedAt: 0,
    isPrivate,
  };

  rooms.set(roomId, room);

  for (const sid of [socketId1, socketId2]) {
    const sock = io.sockets.sockets.get(sid);
    if (sock) {
      // Retrieve stored username from socket data
      const username = (sock.data as { username?: string }).username ?? "Anonymous";
      room.players.set(sid, {
        id: sid,
        username,
        typedChars: 0,
        wpm: 0,
        accuracy: 0,
        finished: false,
      });
      sock.join(roomId);
      (sock.data as { roomId?: string }).roomId = roomId;
    }
  }

  startCountdown(io, room);
}

// ── Main ──────────────────────────────────────────────────────────────────────

app.prepare().then(() => {
  const httpServer = createServer((req, res) => {
    const parsedUrl = parse(req.url!, true);
    handle(req, res, parsedUrl);
  });

  const io = new Server<ClientToServerEvents, ServerToClientEvents>(httpServer, {
    cors: { origin: "*" },
  });

  io.on("connection", (socket) => {
    // ── Queue events ─────────────────────────────────────────────────────────

    socket.on("queue:join", ({ username }) => {
      (socket.data as { username?: string }).username = username;

      // Remove from queue if already present (re-join)
      const existingIdx = matchmakingQueue.indexOf(socket.id);
      if (existingIdx !== -1) matchmakingQueue.splice(existingIdx, 1);

      matchmakingQueue.push(socket.id);

      if (matchmakingQueue.length >= 2) {
        const [id1, id2] = matchmakingQueue.splice(0, 2);
        createAndStartRoom(io, id1, id2, false);
      } else {
        socket.emit("queue:waiting");
      }
    });

    socket.on("queue:leave", () => {
      const idx = matchmakingQueue.indexOf(socket.id);
      if (idx !== -1) matchmakingQueue.splice(idx, 1);
    });

    // ── Room events ──────────────────────────────────────────────────────────

    socket.on("room:create", ({ username }) => {
      (socket.data as { username?: string }).username = username;

      const roomId = generateRoomId();
      const room: Room = {
        id: roomId,
        players: new Map(),
        phase: "waiting",
        targetText: randomText(),
        timerHandle: null,
        startedAt: 0,
        isPrivate: true,
      };

      room.players.set(socket.id, {
        id: socket.id,
        username,
        typedChars: 0,
        wpm: 0,
        accuracy: 0,
        finished: false,
      });

      rooms.set(roomId, room);
      socket.join(roomId);
      (socket.data as { roomId?: string }).roomId = roomId;
      socket.emit("room:created", { roomId });
    });

    socket.on("room:join", ({ username, roomId }) => {
      const normalizedId = roomId.toUpperCase().trim();
      const room = rooms.get(normalizedId);

      if (!room) {
        socket.emit("room:error", { message: "Room not found. Check the code and try again." });
        return;
      }
      if (room.phase !== "waiting") {
        socket.emit("room:error", { message: "This game has already started." });
        return;
      }
      if (room.players.size >= 2) {
        socket.emit("room:error", { message: "This room is full." });
        return;
      }

      (socket.data as { username?: string }).username = username;
      room.players.set(socket.id, {
        id: socket.id,
        username,
        typedChars: 0,
        wpm: 0,
        accuracy: 0,
        finished: false,
      });
      socket.join(normalizedId);
      (socket.data as { roomId?: string }).roomId = normalizedId;

      if (room.players.size === 2) {
        startCountdown(io, room);
      }
    });

    // ── Game events ──────────────────────────────────────────────────────────

    socket.on("game:progress", ({ typedChars, wpm, accuracy }) => {
      const roomId = (socket.data as { roomId?: string }).roomId;
      if (!roomId) return;

      const room = rooms.get(roomId);
      if (!room || room.phase !== "playing") return;

      const player = room.players.get(socket.id);
      if (!player) return;

      player.typedChars = typedChars;
      player.wpm = wpm;
      player.accuracy = accuracy;

      // Relay to other players in the room
      socket.to(roomId).emit("opponent:progress", {
        typedCharsLength: typedChars,
        wpm,
        accuracy,
      });
    });

    socket.on("game:finished", ({ wpm, accuracy }) => {
      const roomId = (socket.data as { roomId?: string }).roomId;
      if (!roomId) return;

      const room = rooms.get(roomId);
      if (!room || room.phase !== "playing") return;

      const player = room.players.get(socket.id);
      if (!player) return;

      player.wpm = wpm;
      player.accuracy = accuracy;
      player.finished = true;

      // Check if all players finished
      const allFinished = [...room.players.values()].every((p) => p.finished);
      if (allFinished) {
        endGame(io, room);
      }
    });

    // ── Disconnect ───────────────────────────────────────────────────────────

    socket.on("disconnect", () => {
      // Remove from matchmaking queue
      const qIdx = matchmakingQueue.indexOf(socket.id);
      if (qIdx !== -1) matchmakingQueue.splice(qIdx, 1);

      // Handle room cleanup
      const roomId = (socket.data as { roomId?: string }).roomId;
      if (!roomId) return;

      const room = rooms.get(roomId);
      if (!room) return;

      room.players.delete(socket.id);

      if (room.players.size === 0) {
        // Last player left — clean up
        if (room.timerHandle) clearTimeout(room.timerHandle);
        rooms.delete(roomId);
      } else {
        // Notify remaining player
        socket.to(roomId).emit("opponent:disconnected");

        // If game was in progress, end it
        if (room.phase === "playing" || room.phase === "countdown") {
          if (room.timerHandle) {
            clearTimeout(room.timerHandle);
            room.timerHandle = null;
          }
          // The remaining player wins by default
          room.phase = "finished";
          const [remainingPlayer] = room.players.values();
          const results = [
            {
              id: remainingPlayer.id,
              username: remainingPlayer.username,
              wpm: remainingPlayer.wpm,
              accuracy: remainingPlayer.accuracy,
              finished: remainingPlayer.finished,
            },
          ];
          io.to(roomId).emit("game:over", { results, winnerId: remainingPlayer.id });
          setTimeout(() => rooms.delete(roomId), 60_000);
        }
      }
    });
  });

  const port = parseInt(process.env.PORT ?? "3000", 10);
  httpServer.listen(port, () => {
    console.log(`> Ready on http://localhost:${port}`);
  });
});
