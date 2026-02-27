"use client";

import { useState, useEffect, useRef, useCallback } from "react";
import { useRouter } from "next/navigation";
import { io, Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/socket-events";
import { GAME_DURATION_SECONDS, PROGRESS_THROTTLE_MS } from "@/lib/socket-events";

// ── Types ─────────────────────────────────────────────────────────────────────

type MpPhase = "lobby" | "waiting" | "countdown" | "playing" | "finished";
type LobbyMode = "random" | "private";

interface PlayerInfo {
  id: string;
  username: string;
}

interface OpponentProgress {
  typedCharsLength: number;
  wpm: number;
  accuracy: number;
}

interface GameResult {
  id: string;
  username: string;
  wpm: number;
  accuracy: number;
  finished: boolean;
}

// ── Constants ─────────────────────────────────────────────────────────────────

const keyboardRows = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "←"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
  ["Z", "X", "C", "V", "B", "N", "M", ",", "."],
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function MultiplayerPage() {
  const router = useRouter();

  // Phase & lobby state
  const [mpPhase, setMpPhase] = useState<MpPhase>("lobby");
  const [lobbyMode, setLobbyMode] = useState<LobbyMode>("random");
  const [username, setUsername] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [myRoomId, setMyRoomId] = useState(""); // created private room code
  const [roomError, setRoomError] = useState("");

  // Game state
  const [targetText, setTargetText] = useState("");
  const [typedChars, setTypedChars] = useState("");
  const [countdownValue, setCountdownValue] = useState(3);
  const [serverStartedAt, setServerStartedAt] = useState(0);
  const [timeRemaining, setTimeRemaining] = useState(GAME_DURATION_SECONDS);
  const [barWidth, setBarWidth] = useState(100);

  // Players
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [mySocketId, setMySocketId] = useState("");
  const [opponentName, setOpponentName] = useState("");
  const [opponentProgress, setOpponentProgress] = useState<OpponentProgress>({
    typedCharsLength: 0,
    wpm: 0,
    accuracy: 0,
  });
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);

  // Results
  const [results, setResults] = useState<GameResult[]>([]);
  const [winnerId, setWinnerId] = useState<string | null>(null);

  // Keyboard visual state
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(new Set());
  const [errorKeys, setErrorKeys] = useState<Set<string>>(new Set());

  // Refs
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const textContainerRef = useRef<HTMLParagraphElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lineHeightRef = useRef(0);
  const [caretPos, setCaretPos] = useState({ left: 0, top: 0 });
  const [scrollOffset, setScrollOffset] = useState(0);
  const lastEmitRef = useRef(0);
  const typedCharsRef = useRef("");

  // ── Socket initialization ─────────────────────────────────────────────────

  useEffect(() => {
    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: "/socket.io",
    });

    socketRef.current = socket;
    socket.on("connect", () => setMySocketId(socket.id ?? ""));

    socket.on("queue:waiting", () => {
      setMpPhase("waiting");
    });

    socket.on("room:created", ({ roomId }) => {
      setMyRoomId(roomId);
      setMpPhase("waiting");
    });

    socket.on("room:error", ({ message }) => {
      setRoomError(message);
    });

    socket.on("game:countdown", ({ targetText: text, players: ps, countdownSeconds }) => {
      setTargetText(text);
      setPlayers(ps);
      charRefs.current = new Array(text.length).fill(null);

      // Figure out opponent name
      const myId = socket.id ?? "";
      const opponent = ps.find((p) => p.id !== myId);
      setOpponentName(opponent?.username ?? "Opponent");

      setCountdownValue(countdownSeconds);
      setMpPhase("countdown");

      // Animate countdown 3 → 2 → 1
      let remaining = countdownSeconds - 1;
      const interval = setInterval(() => {
        setCountdownValue(remaining);
        remaining--;
        if (remaining < 0) clearInterval(interval);
      }, 1000);
    });

    socket.on("game:start", ({ startedAt }) => {
      setServerStartedAt(startedAt);
      setTypedChars("");
      typedCharsRef.current = "";
      setTimeRemaining(GAME_DURATION_SECONDS);
      setBarWidth(100);
      setMpPhase("playing");
    });

    socket.on("opponent:progress", (data) => {
      setOpponentProgress(data);
    });

    socket.on("opponent:disconnected", () => {
      setOpponentDisconnected(true);
    });

    socket.on("game:over", ({ results: res, winnerId: wId }) => {
      setResults(res);
      setWinnerId(wId);
      setMpPhase("finished");
    });

    return () => {
      socket.disconnect();
    };
  }, []);

  // ── Measure line height ───────────────────────────────────────────────────

  useEffect(() => {
    if (wrapperRef.current) {
      lineHeightRef.current = parseFloat(
        window.getComputedStyle(wrapperRef.current).lineHeight
      );
    }
  }, [mpPhase]);

  // ── Timer sync ────────────────────────────────────────────────────────────

  useEffect(() => {
    if (mpPhase !== "playing" || serverStartedAt === 0) return;

    const countdownInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      const remaining = Math.max(0, GAME_DURATION_SECONDS - elapsed);
      setTimeRemaining(Math.ceil(remaining));
    }, 1000);

    const barInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      const remaining = Math.max(0, GAME_DURATION_SECONDS - elapsed);
      setBarWidth((remaining / GAME_DURATION_SECONDS) * 100);
    }, 50);

    return () => {
      clearInterval(countdownInterval);
      clearInterval(barInterval);
    };
  }, [mpPhase, serverStartedAt]);

  // ── Caret position ────────────────────────────────────────────────────────

  useEffect(() => {
    if (mpPhase !== "playing") return;
    const currentIndex = typedChars.length;
    const charEl = charRefs.current[currentIndex];
    const containerEl = textContainerRef.current;
    if (charEl && containerEl) {
      const charRect = charEl.getBoundingClientRect();
      const containerRect = containerEl.getBoundingClientRect();
      setCaretPos({
        left: charRect.left - containerRect.left,
        top: charRect.bottom - containerRect.top,
      });
      const lineH = lineHeightRef.current;
      if (lineH > 0) {
        const caretTopInParagraph = charRect.top - containerRect.top;
        const currentLine = Math.floor(caretTopInParagraph / lineH);
        setScrollOffset(Math.max(0, currentLine - 2) * lineH);
      }
    }
  }, [typedChars.length, mpPhase]);

  // ── Keyboard handler ──────────────────────────────────────────────────────

  const emitProgress = useCallback(
    (chars: string, text: string) => {
      if (!socketRef.current) return;
      const now = Date.now();
      if (now - lastEmitRef.current < PROGRESS_THROTTLE_MS) return;
      lastEmitRef.current = now;

      const correct = chars.split("").filter((c, i) => c === text[i]).length;
      const elapsedMin = (now - serverStartedAt) / 60_000;
      const wpm = elapsedMin > 0 ? Math.round(correct / 5 / elapsedMin) : 0;
      const accuracy = chars.length > 0 ? Math.round((correct / chars.length) * 100) : 0;

      socketRef.current.emit("game:progress", {
        typedChars: chars.length,
        wpm,
        accuracy,
      });
    },
    [serverStartedAt]
  );

  useEffect(() => {
    if (mpPhase !== "playing") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      setPressedKeys((prev) => new Set(prev).add(e.key.toUpperCase()));

      if (e.key === "Tab") {
        e.preventDefault();
        return;
      }

      if (e.key === "Backspace" && e.ctrlKey) {
        e.preventDefault();
        setTypedChars((prev) => {
          const trimmed = prev.trimEnd();
          const lastSpaceIndex = trimmed.lastIndexOf(" ");
          const next = lastSpaceIndex === -1 ? "" : prev.slice(0, lastSpaceIndex + 1);
          typedCharsRef.current = next;
          emitProgress(next, targetText);
          return next;
        });
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        setTypedChars((prev) => {
          const next = prev.slice(0, -1);
          typedCharsRef.current = next;
          emitProgress(next, targetText);
          return next;
        });
        return;
      }

      if (typedCharsRef.current.length >= targetText.length) return;

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();

        if (e.key !== targetText[typedCharsRef.current.length]) {
          setErrorKeys((prev) =>
            new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase())
          );
        }

        setTypedChars((prev) => {
          const next = prev + e.key;
          typedCharsRef.current = next;
          emitProgress(next, targetText);

          // Check if text is complete
          if (next.length >= targetText.length && socketRef.current) {
            const correct = next.split("").filter((c, i) => c === targetText[i]).length;
            const elapsed = (Date.now() - serverStartedAt) / 60_000;
            const wpm = elapsed > 0 ? Math.round(correct / 5 / elapsed) : 0;
            const accuracy = Math.round((correct / next.length) * 100);
            socketRef.current.emit("game:finished", { wpm, accuracy });
          }

          return next;
        });
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key === " " ? " " : e.key.toUpperCase();
      setPressedKeys((prev) => {
        const s = new Set(prev);
        s.delete(k);
        return s;
      });
      setErrorKeys((prev) => {
        const s = new Set(prev);
        s.delete(k);
        return s;
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [mpPhase, targetText, serverStartedAt, emitProgress]);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const correctChars = typedChars.split("").filter((c, i) => c === targetText[i]).length;
  const elapsedMin = serverStartedAt > 0 ? (Date.now() - serverStartedAt) / 60_000 : 0;
  const myWpm = elapsedMin > 0 ? Math.round(correctChars / 5 / elapsedMin) : 0;
  const myAccuracy =
    typedChars.length > 0 ? Math.round((correctChars / typedChars.length) * 100) : 0;

  const getKeyState = (key: string): "idle" | "pressed" | "error" => {
    let isPressed: boolean;
    if (key === "←") isPressed = pressedKeys.has("BACKSPACE");
    else if (key === " ") isPressed = pressedKeys.has(" ");
    else isPressed = pressedKeys.has(key);
    if (!isPressed) return "idle";
    if (errorKeys.has(key)) return "error";
    return "pressed";
  };

  // ── Lobby actions ─────────────────────────────────────────────────────────

  const handleFindMatch = () => {
    if (!username.trim()) return;
    setRoomError("");
    socketRef.current?.emit("queue:join", { username: username.trim() });
    setMpPhase("waiting");
  };

  const handleCreateRoom = () => {
    if (!username.trim()) return;
    setRoomError("");
    socketRef.current?.emit("room:create", { username: username.trim() });
  };

  const handleJoinRoom = () => {
    if (!username.trim() || !roomCodeInput.trim()) return;
    setRoomError("");
    socketRef.current?.emit("room:join", {
      username: username.trim(),
      roomId: roomCodeInput.trim(),
    });
  };

  const handleCancel = () => {
    socketRef.current?.emit("queue:leave");
    setMpPhase("lobby");
    setMyRoomId("");
    setRoomError("");
  };

  const handlePlayAgain = () => {
    setMpPhase("lobby");
    setTypedChars("");
    typedCharsRef.current = "";
    setOpponentProgress({ typedCharsLength: 0, wpm: 0, accuracy: 0 });
    setOpponentDisconnected(false);
    setResults([]);
    setWinnerId(null);
    setMyRoomId("");
    setRoomCodeInput("");
    setRoomError("");
  };

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-white font-[family-name:var(--font-poppins)]">
      {/* Timer bar */}
      <div className="fixed top-0 left-0 right-0 z-50 flex justify-center h-3">
        <div
          className={`h-full bg-emerald-500 transition-all ${
            mpPhase === "playing" ? "opacity-100" : "opacity-0"
          }`}
          style={{ width: `${barWidth}%` }}
        />
      </div>

      {/* Header */}
      <header className="flex items-center justify-between px-12 py-6">
        <button
          onClick={() => router.push("/")}
          className="flex items-center gap-3 hover:opacity-80"
        >
          <Logo3D />
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold leading-tight">
              Type
              <br />
              Royale
            </span>
            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-medium text-white">
              beta
            </span>
          </div>
        </button>

        <nav className="flex items-center gap-10">
          <button
            onClick={() => router.push("/")}
            className="text-sm font-medium text-gray-900 hover:text-gray-600"
          >
            Practice
          </button>
          <span className="text-sm font-medium text-emerald-600">Multiplayer</span>
        </nav>
      </header>

      <main className="flex flex-col items-center px-12 pt-12">
        {/* ── Lobby ─────────────────────────────────────────────────── */}
        {mpPhase === "lobby" && (
          <div className="w-full max-w-sm">
            <h1 className="mb-8 text-center text-3xl font-bold text-gray-900">Multiplayer</h1>

            {/* Username */}
            <div className="mb-6">
              <label className="mb-1 block text-sm font-medium text-gray-700">Username</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    if (lobbyMode === "random") handleFindMatch();
                  }
                }}
                placeholder="Enter your username"
                maxLength={20}
                className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-emerald-500 focus:outline-none"
              />
            </div>

            {/* Mode toggle */}
            <div className="mb-6 flex rounded-full bg-gray-100 p-1">
              <button
                onClick={() => setLobbyMode("random")}
                className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${
                  lobbyMode === "random"
                    ? "bg-gray-900 text-white"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Random
              </button>
              <button
                onClick={() => setLobbyMode("private")}
                className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${
                  lobbyMode === "private"
                    ? "bg-gray-900 text-white"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                Private Room
              </button>
            </div>

            {lobbyMode === "random" ? (
              <button
                onClick={handleFindMatch}
                disabled={!username.trim()}
                className="w-full rounded-lg bg-emerald-500 py-3 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Find Match
              </button>
            ) : (
              <div className="space-y-3">
                <button
                  onClick={handleCreateRoom}
                  disabled={!username.trim()}
                  className="w-full rounded-lg bg-gray-900 py-3 text-sm font-semibold text-white hover:bg-gray-700 disabled:opacity-40 disabled:cursor-not-allowed"
                >
                  Create Room
                </button>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value.toUpperCase())}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") handleJoinRoom();
                    }}
                    placeholder="Room code (e.g. ABCD23)"
                    maxLength={6}
                    className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
                  />
                  <button
                    onClick={handleJoinRoom}
                    disabled={!username.trim() || !roomCodeInput.trim()}
                    className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
                  >
                    Join
                  </button>
                </div>
              </div>
            )}

            {roomError && (
              <p className="mt-3 text-sm text-red-500 text-center">{roomError}</p>
            )}
          </div>
        )}

        {/* ── Waiting ───────────────────────────────────────────────── */}
        {mpPhase === "waiting" && (
          <div className="flex flex-col items-center gap-6 text-center">
            {/* Spinner */}
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-emerald-500" />

            {myRoomId ? (
              <>
                <p className="text-lg font-medium text-gray-700">Waiting for opponent…</p>
                <p className="text-sm text-gray-500">Share this code with a friend:</p>
                <div className="rounded-xl bg-gray-100 px-10 py-6">
                  <span className="font-mono text-5xl font-bold tracking-widest text-gray-900">
                    {myRoomId}
                  </span>
                </div>
              </>
            ) : (
              <p className="text-lg font-medium text-gray-700">Looking for an opponent…</p>
            )}

            <button
              onClick={handleCancel}
              className="text-sm text-gray-500 underline hover:text-gray-700"
            >
              Cancel
            </button>
          </div>
        )}

        {/* ── Countdown ─────────────────────────────────────────────── */}
        {mpPhase === "countdown" && (
          <div className="flex flex-col items-center gap-8 w-full max-w-7xl">
            {/* Players */}
            <div className="flex items-center gap-6 text-sm text-gray-600">
              {players.map((p, i) => (
                <span key={p.id}>
                  <span
                    className={`font-semibold ${
                      p.id === mySocketId ? "text-emerald-600" : "text-gray-900"
                    }`}
                  >
                    {p.username}
                    {p.id === mySocketId && " (you)"}
                  </span>
                  {i < players.length - 1 && (
                    <span className="mx-4 text-gray-400">vs</span>
                  )}
                </span>
              ))}
            </div>

            {/* Big countdown number */}
            <div className="flex h-32 w-32 items-center justify-center rounded-full bg-gray-900">
              <span className="text-6xl font-bold text-white">
                {countdownValue > 0 ? countdownValue : "GO!"}
              </span>
            </div>

            {/* Text preview (greyed out) */}
            <div
              ref={wrapperRef}
              className="overflow-hidden text-4xl leading-relaxed w-full"
              style={{ height: "3lh" }}
            >
              <p className="font-normal font-[family-name:var(--font-roboto-mono)] text-gray-300">
                {targetText}
              </p>
            </div>
          </div>
        )}

        {/* ── Playing ───────────────────────────────────────────────── */}
        {mpPhase === "playing" && (
          <div className="flex flex-col items-center w-full max-w-7xl gap-4">
            {/* Timer */}
            <div className="mb-2">
              <span
                className={`text-4xl font-bold ${
                  timeRemaining <= 5 ? "text-red-500" : "text-gray-900"
                }`}
              >
                {timeRemaining}
              </span>
              <span className="ml-1 text-gray-500">s</span>
            </div>

            {/* Opponent strip */}
            <div className="w-full rounded-xl bg-gray-50 border border-gray-200 px-5 py-3 flex items-center gap-4">
              <span className="w-28 truncate text-sm font-medium text-gray-700">
                {opponentDisconnected ? (
                  <span className="text-red-400">Disconnected</span>
                ) : (
                  opponentName
                )}
              </span>
              <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                <div
                  className="h-full bg-gray-400 rounded-full transition-all duration-300"
                  style={{
                    width: targetText.length
                      ? `${(opponentProgress.typedCharsLength / targetText.length) * 100}%`
                      : "0%",
                  }}
                />
              </div>
              <span className="w-16 text-right text-sm text-gray-500">
                {opponentProgress.wpm} WPM
              </span>
            </div>

            {/* Text display */}
            <div className="mb-4 w-full">
              <div
                ref={wrapperRef}
                className="overflow-hidden text-4xl leading-relaxed"
                style={{ height: "3lh" }}
              >
                <p
                  ref={textContainerRef}
                  className="relative font-normal font-[family-name:var(--font-roboto-mono)]"
                  style={{
                    transform: `translateY(-${scrollOffset}px)`,
                    transition: "transform 0.1s ease-out",
                  }}
                >
                  {targetText.split("").map((char, index) => {
                    let className = "text-gray-400";
                    if (index < typedChars.length) {
                      className =
                        typedChars[index] === char ? "text-gray-900" : "text-red-500";
                    }
                    return (
                      <span
                        key={index}
                        ref={(el) => {
                          charRefs.current[index] = el;
                        }}
                        className={className}
                      >
                        {char}
                      </span>
                    );
                  })}
                  {/* Caret */}
                  <span
                    className="pointer-events-none absolute h-1 w-5 transition-all duration-100 ease-out"
                    style={{
                      left: caretPos.left,
                      top: caretPos.top,
                      backgroundColor: "#222",
                    }}
                  />
                </p>
              </div>
            </div>

            {/* Virtual keyboard */}
            <div className="flex flex-col items-center gap-1">
              {keyboardRows.map((row, rowIndex) => (
                <div key={rowIndex} className="flex gap-1">
                  {row.map((key) => (
                    <div
                      key={key}
                      className={`h-8 w-8 rounded transition-colors ${
                        getKeyState(key) === "error"
                          ? "bg-red-500"
                          : getKeyState(key) === "pressed"
                          ? "bg-gray-700"
                          : "bg-gray-300"
                      }`}
                    />
                  ))}
                </div>
              ))}
              <div
                className={`h-8 w-44 rounded transition-colors ${
                  getKeyState(" ") === "pressed" ? "bg-gray-700" : "bg-gray-300"
                }`}
              />
            </div>
          </div>
        )}

        {/* ── Finished ──────────────────────────────────────────────── */}
        {mpPhase === "finished" && (
          <div className="flex flex-col items-center gap-8 text-center">
            {/* Winner banner */}
            {winnerId === mySocketId ? (
              <div className="rounded-2xl bg-emerald-50 border border-emerald-200 px-10 py-5">
                <p className="text-3xl font-bold text-emerald-600">You won!</p>
              </div>
            ) : winnerId === null ? (
              <div className="rounded-2xl bg-gray-50 border border-gray-200 px-10 py-5">
                <p className="text-3xl font-bold text-gray-700">It&apos;s a tie!</p>
              </div>
            ) : (
              <div className="rounded-2xl bg-red-50 border border-red-200 px-10 py-5">
                <p className="text-3xl font-bold text-red-500">You lost!</p>
              </div>
            )}

            {/* Side-by-side results */}
            <div className="flex gap-12">
              {results.map((r) => (
                <div key={r.id} className="flex flex-col items-center gap-1">
                  <p className="text-sm font-medium text-gray-500">
                    {r.id === mySocketId ? "You" : r.username}
                    {r.id === winnerId && (
                      <span className="ml-2 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] text-white">
                        winner
                      </span>
                    )}
                  </p>
                  <p className="text-5xl font-bold text-gray-900">{r.wpm}</p>
                  <p className="text-sm text-gray-400">WPM</p>
                  <p className="text-lg font-semibold text-gray-600">{r.accuracy}%</p>
                  <p className="text-xs text-gray-400">accuracy</p>
                </div>
              ))}
            </div>

            <button
              onClick={handlePlayAgain}
              className="rounded-lg bg-emerald-500 px-8 py-3 text-sm font-semibold text-white hover:bg-emerald-600"
            >
              Play Again
            </button>
          </div>
        )}
      </main>
    </div>
  );
}

function Logo3D() {
  return (
    <svg width="48" height="48" viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
      <path d="M24 8L40 17V17L24 26L8 17L24 8Z" fill="#34D399" />
      <path d="M8 17L24 26V40L8 31V17Z" fill="#10B981" />
      <path d="M40 17L24 26V40L40 31V17Z" fill="#059669" />
    </svg>
  );
}
