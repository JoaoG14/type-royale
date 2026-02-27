"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { io, Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/socket-events";
import { GAME_DURATION_SECONDS, PROGRESS_THROTTLE_MS } from "@/lib/socket-events";

// ── Types ─────────────────────────────────────────────────────────────────────

type GameMode = "practice" | "multiplayer";
type PracticePhase = "idle" | "playing" | "finished";
type MpPhase = "lobby" | "waiting" | "countdown" | "playing" | "finished";
type LobbyMode = "random" | "private";

interface PlayerInfo { id: string; username: string; }
interface OpponentProgress { typedCharsLength: number; wpm: number; accuracy: number; }
interface GameResult { id: string; username: string; wpm: number; accuracy: number; finished: boolean; }

// ── Constants ─────────────────────────────────────────────────────────────────

const PRACTICE_TEXT =
  "tudo existir circuito realizar tanto porque o chegar saber conseguir problema ficar isso parte pai vez certo pequeno achar tão trabalho poder circuito acreditar possível de pouco verdade tudo primeiro importante";

const keyboardRows = [
  ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "←"],
  ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
  ["Z", "X", "C", "V", "B", "N", "M", ",", "."],
];

// ── Component ─────────────────────────────────────────────────────────────────

export default function Home() {
  // ── Mode ──────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<GameMode>("practice");

  // ── Shared typing/display state ───────────────────────────────────────────
  const [typedChars, setTypedChars] = useState("");
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(new Set());
  const [errorKeys, setErrorKeys] = useState<Set<string>>(new Set());
  const [caretPos, setCaretPos] = useState({ left: 0, top: 0 });
  const [scrollOffset, setScrollOffset] = useState(0);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const textContainerRef = useRef<HTMLParagraphElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lineHeightRef = useRef(0);
  const typedCharsRef = useRef(""); // for mp keyboard handler closures

  // ── Practice state ────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<PracticePhase>("idle");
  const [timeRemaining, setTimeRemaining] = useState(15);
  const [barWidth, setBarWidth] = useState(100);
  const startTimeRef = useRef(0);

  // ── Multiplayer state ─────────────────────────────────────────────────────
  const [mpPhase, setMpPhase] = useState<MpPhase>("lobby");
  const [lobbyMode, setLobbyMode] = useState<LobbyMode>("random");
  const [username, setUsername] = useState("");
  const [roomCodeInput, setRoomCodeInput] = useState("");
  const [myRoomId, setMyRoomId] = useState("");
  const [roomError, setRoomError] = useState("");
  const [mpTargetText, setMpTargetText] = useState("");
  const [countdownValue, setCountdownValue] = useState(3);
  const [serverStartedAt, setServerStartedAt] = useState(0);
  const [mpTimeRemaining, setMpTimeRemaining] = useState(GAME_DURATION_SECONDS);
  const [mpBarWidth, setMpBarWidth] = useState(100);
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [mySocketId, setMySocketId] = useState("");
  const [opponentName, setOpponentName] = useState("");
  const [opponentProgress, setOpponentProgress] = useState<OpponentProgress>({ typedCharsLength: 0, wpm: 0, accuracy: 0 });
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [results, setResults] = useState<GameResult[]>([]);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const lastEmitRef = useRef(0);

  // ── Reset helpers ─────────────────────────────────────────────────────────

  const resetPractice = useCallback(() => {
    setPhase("idle");
    setTypedChars("");
    typedCharsRef.current = "";
    setTimeRemaining(15);
    setPressedKeys(new Set());
    setErrorKeys(new Set());
    setScrollOffset(0);
    setBarWidth(100);
  }, []);

  const resetMp = useCallback(() => {
    setMpPhase("lobby");
    setTypedChars("");
    typedCharsRef.current = "";
    setPressedKeys(new Set());
    setErrorKeys(new Set());
    setScrollOffset(0);
    setOpponentProgress({ typedCharsLength: 0, wpm: 0, accuracy: 0 });
    setOpponentDisconnected(false);
    setResults([]);
    setWinnerId(null);
    setMyRoomId("");
    setRoomCodeInput("");
    setRoomError("");
  }, []);

  // ── Mode switching ────────────────────────────────────────────────────────

  const handleSwitchMode = (newMode: GameMode) => {
    if (newMode === mode) return;
    if (newMode === "practice") {
      setMode("practice");
      resetMp();
    } else {
      setMode("multiplayer");
      resetPractice();
    }
  };

  // ── Socket lifecycle (only active in multiplayer mode) ────────────────────

  useEffect(() => {
    if (mode !== "multiplayer") return;

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => setMySocketId(socket.id ?? ""));
    socket.on("queue:waiting", () => setMpPhase("waiting"));

    socket.on("room:created", ({ roomId }) => {
      setMyRoomId(roomId);
      setMpPhase("waiting");
    });

    socket.on("room:error", ({ message }) => setRoomError(message));

    socket.on("game:countdown", ({ targetText: text, players: ps, countdownSeconds }) => {
      setMpTargetText(text);
      charRefs.current = new Array(text.length).fill(null);
      setPlayers(ps);
      const opponent = ps.find((p) => p.id !== socket.id);
      setOpponentName(opponent?.username ?? "Opponent");
      setCountdownValue(countdownSeconds);
      setMpPhase("countdown");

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
      setMpTimeRemaining(GAME_DURATION_SECONDS);
      setMpBarWidth(100);
      setMpPhase("playing");
    });

    socket.on("opponent:progress", (data) => setOpponentProgress(data));
    socket.on("opponent:disconnected", () => setOpponentDisconnected(true));

    socket.on("game:over", ({ results: res, winnerId: wId }) => {
      setResults(res);
      setWinnerId(wId);
      setMpPhase("finished");
    });

    return () => {
      socket.disconnect();
      socketRef.current = null;
    };
  }, [mode]);

  // ── Measure line height ───────────────────────────────────────────────────

  useEffect(() => {
    if (wrapperRef.current) {
      lineHeightRef.current = parseFloat(window.getComputedStyle(wrapperRef.current).lineHeight);
    }
  }, [mode, phase, mpPhase]);

  // ── Practice timer ────────────────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "practice" || phase !== "playing") return;

    startTimeRef.current = Date.now();

    const countdownInterval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) { setPhase("finished"); return 0; }
        return prev - 1;
      });
    }, 1000);

    const barInterval = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      setBarWidth((Math.max(0, 15 - elapsed) / 15) * 100);
    }, 50);

    return () => { clearInterval(countdownInterval); clearInterval(barInterval); };
  }, [mode, phase]);

  // Practice text completion
  useEffect(() => {
    if (mode === "practice" && phase === "playing" && typedChars.length >= PRACTICE_TEXT.length) {
      setPhase("finished");
    }
  }, [mode, phase, typedChars.length]);

  // ── Multiplayer timer ─────────────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "multiplayer" || mpPhase !== "playing" || serverStartedAt === 0) return;

    const countdownInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      setMpTimeRemaining(Math.ceil(Math.max(0, GAME_DURATION_SECONDS - elapsed)));
    }, 1000);

    const barInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      setMpBarWidth((Math.max(0, GAME_DURATION_SECONDS - elapsed) / GAME_DURATION_SECONDS) * 100);
    }, 50);

    return () => { clearInterval(countdownInterval); clearInterval(barInterval); };
  }, [mode, mpPhase, serverStartedAt]);

  // ── Caret position (shared) ───────────────────────────────────────────────

  useEffect(() => {
    const isTyping =
      (mode === "practice" && phase !== "finished") ||
      (mode === "multiplayer" && mpPhase === "playing");
    if (!isTyping) return;

    const charEl = charRefs.current[typedChars.length];
    const containerEl = textContainerRef.current;
    if (charEl && containerEl) {
      const charRect = charEl.getBoundingClientRect();
      const containerRect = containerEl.getBoundingClientRect();
      setCaretPos({ left: charRect.left - containerRect.left, top: charRect.bottom - containerRect.top });
      const lineH = lineHeightRef.current;
      if (lineH > 0) {
        const caretTopInParagraph = charRect.top - containerRect.top;
        setScrollOffset(Math.max(0, Math.floor(caretTopInParagraph / lineH) - 2) * lineH);
      }
    }
  }, [typedChars.length, mode, phase, mpPhase]);

  // ── Practice keyboard handler ─────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "practice") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      setPressedKeys((prev) => new Set(prev).add(e.key.toUpperCase()));

      if (e.key === "Tab") { e.preventDefault(); resetPractice(); return; }
      if (phase === "finished") return;

      if (e.key === "Backspace" && e.ctrlKey) {
        e.preventDefault();
        setTypedChars((prev) => {
          const trimmed = prev.trimEnd();
          const lastSpace = trimmed.lastIndexOf(" ");
          return lastSpace === -1 ? "" : prev.slice(0, lastSpace + 1);
        });
        return;
      }

      if (e.key === "Backspace") { e.preventDefault(); setTypedChars((prev) => prev.slice(0, -1)); return; }
      if (typedChars.length >= PRACTICE_TEXT.length) return;

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (phase === "idle") setPhase("playing");
        if (e.key !== PRACTICE_TEXT[typedChars.length]) {
          setErrorKeys((prev) => new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase()));
        }
        setTypedChars((prev) => prev + e.key);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key === " " ? " " : e.key.toUpperCase();
      setPressedKeys((prev) => { const s = new Set(prev); s.delete(k); return s; });
      setErrorKeys((prev) => { const s = new Set(prev); s.delete(k); return s; });
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => { window.removeEventListener("keydown", handleKeyDown); window.removeEventListener("keyup", handleKeyUp); };
  }, [mode, phase, typedChars.length, resetPractice]);

  // ── Multiplayer progress emitter ──────────────────────────────────────────

  const emitProgress = useCallback((chars: string, text: string) => {
    if (!socketRef.current) return;
    const now = Date.now();
    if (now - lastEmitRef.current < PROGRESS_THROTTLE_MS) return;
    lastEmitRef.current = now;
    const correct = chars.split("").filter((c, i) => c === text[i]).length;
    const elapsedMin = (now - serverStartedAt) / 60_000;
    const wpm = elapsedMin > 0 ? Math.round(correct / 5 / elapsedMin) : 0;
    const accuracy = chars.length > 0 ? Math.round((correct / chars.length) * 100) : 0;
    socketRef.current.emit("game:progress", { typedChars: chars.length, wpm, accuracy });
  }, [serverStartedAt]);

  // ── Multiplayer keyboard handler ──────────────────────────────────────────

  useEffect(() => {
    if (mode !== "multiplayer" || mpPhase !== "playing") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      setPressedKeys((prev) => new Set(prev).add(e.key.toUpperCase()));
      if (e.key === "Tab") { e.preventDefault(); return; }

      if (e.key === "Backspace" && e.ctrlKey) {
        e.preventDefault();
        setTypedChars((prev) => {
          const trimmed = prev.trimEnd();
          const lastSpace = trimmed.lastIndexOf(" ");
          const next = lastSpace === -1 ? "" : prev.slice(0, lastSpace + 1);
          typedCharsRef.current = next;
          emitProgress(next, mpTargetText);
          return next;
        });
        return;
      }

      if (e.key === "Backspace") {
        e.preventDefault();
        setTypedChars((prev) => {
          const next = prev.slice(0, -1);
          typedCharsRef.current = next;
          emitProgress(next, mpTargetText);
          return next;
        });
        return;
      }

      if (typedCharsRef.current.length >= mpTargetText.length) return;

      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();
        if (e.key !== mpTargetText[typedCharsRef.current.length]) {
          setErrorKeys((prev) => new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase()));
        }
        setTypedChars((prev) => {
          const next = prev + e.key;
          typedCharsRef.current = next;
          emitProgress(next, mpTargetText);
          if (next.length >= mpTargetText.length && socketRef.current) {
            const correct = next.split("").filter((c, i) => c === mpTargetText[i]).length;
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
      setPressedKeys((prev) => { const s = new Set(prev); s.delete(k); return s; });
      setErrorKeys((prev) => { const s = new Set(prev); s.delete(k); return s; });
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    return () => { window.removeEventListener("keydown", handleKeyDown); window.removeEventListener("keyup", handleKeyUp); };
  }, [mode, mpPhase, mpTargetText, serverStartedAt, emitProgress]);

  // ── Derived stats ─────────────────────────────────────────────────────────

  const practiceCorrect = typedChars.split("").filter((c, i) => c === PRACTICE_TEXT[i]).length;
  const practiceWpm = Math.round((practiceCorrect / 5) / 0.25);
  const practiceAccuracy = typedChars.length > 0 ? Math.round((practiceCorrect / typedChars.length) * 100) : 0;

  const getKeyState = (key: string): "idle" | "pressed" | "error" => {
    let isPressed: boolean;
    if (key === "←") isPressed = pressedKeys.has("BACKSPACE");
    else if (key === " ") isPressed = pressedKeys.has(" ");
    else isPressed = pressedKeys.has(key);
    if (!isPressed) return "idle";
    if (errorKeys.has(key)) return "error";
    return "pressed";
  };

  // ── Multiplayer lobby actions ─────────────────────────────────────────────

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
    socketRef.current?.emit("room:join", { username: username.trim(), roomId: roomCodeInput.trim() });
  };

  const handleCancel = () => {
    socketRef.current?.emit("queue:leave");
    setMpPhase("lobby");
    setMyRoomId("");
    setRoomError("");
  };

  // ── Active timer values ───────────────────────────────────────────────────

  const activeTimeRemaining = mode === "practice" ? timeRemaining : mpTimeRemaining;
  const activeBarWidth = mode === "practice" ? barWidth : mpBarWidth;
  const showTimerBar = (mode === "practice" && phase === "playing") || (mode === "multiplayer" && mpPhase === "playing");
  const showTimerDisplay = showTimerBar;

  // ── Keyboard visibility ───────────────────────────────────────────────────

  const showKeyboard =
    (mode === "practice" && phase !== "finished") ||
    (mode === "multiplayer" && mpPhase === "playing");

  // ── Render ────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-white font-[family-name:var(--font-poppins)]">
      {/* Timer bar */}
      <div className="fixed top-0 left-0 right-0 z-50 flex justify-center h-3">
        <div
          className={`h-full bg-emerald-500 ${showTimerBar ? "opacity-100" : "opacity-0"}`}
          style={{ width: `${activeBarWidth}%` }}
        />
      </div>

      {/* Header */}
      <header className="flex items-center justify-between px-12 py-6">
        <div className="flex items-center gap-3">
          <Logo3D />
          <div className="flex items-center gap-2">
            <span className="text-xl font-semibold leading-tight">Type<br />Royale</span>
            <span className="rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-medium text-white">beta</span>
          </div>
        </div>
        <nav className="flex items-center gap-10">
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">Play</a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">Help</a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">About</a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">Settings</a>
        </nav>
      </header>

      <main className="flex flex-col items-center px-12 pt-12">
        {/* Timer display — invisible when not playing, to preserve layout */}
        <div className={`mb-6 ${showTimerDisplay ? "visible" : "invisible"}`}>
          <span className={`text-4xl font-bold ${activeTimeRemaining <= 5 ? "text-red-500" : "text-gray-900"}`}>
            {activeTimeRemaining}
          </span>
          <span className="ml-1 text-gray-500">s</span>
        </div>

        {/* Mode toggle */}
        <div className="mb-8 flex rounded-full bg-gray-900 p-1">
          <button
            className={`rounded-full px-6 py-2 text-sm font-medium transition-colors ${mode === "practice" ? "bg-white text-gray-900" : "text-white"}`}
            onClick={() => handleSwitchMode("practice")}
          >
            Practice
          </button>
          <button
            className={`rounded-full px-6 py-2 text-sm font-medium transition-colors ${mode === "multiplayer" ? "bg-white text-gray-900" : "text-white"}`}
            onClick={() => handleSwitchMode("multiplayer")}
          >
            Multiplayer
          </button>
        </div>

        {/* ── Practice mode ─────────────────────────────────────────────── */}

        {mode === "practice" && (
          <>
            {phase === "finished" ? (
              <div className="mb-12 text-center">
                <h2 className="mb-6 text-3xl font-bold text-gray-900">Results</h2>
                <div className="mb-8 flex gap-12">
                  <div>
                    <p className="text-5xl font-bold text-emerald-500">{practiceWpm}</p>
                    <p className="text-sm text-gray-500">WPM</p>
                  </div>
                  <div>
                    <p className="text-5xl font-bold text-gray-900">{practiceAccuracy}%</p>
                    <p className="text-sm text-gray-500">Accuracy</p>
                  </div>
                </div>
                <p className="text-gray-500">
                  Press <span className="rounded bg-gray-200 px-2 py-1 font-mono">Tab</span> to restart
                </p>
              </div>
            ) : (
              <div className="mb-12 max-w-7xl text-left">
                <div
                  ref={wrapperRef}
                  className="overflow-hidden text-4xl leading-relaxed"
                  style={{ height: "3lh" }}
                >
                  <p
                    ref={textContainerRef}
                    className="relative font-normal font-[family-name:var(--font-roboto-mono)]"
                    style={{ transform: `translateY(-${scrollOffset}px)`, transition: "transform 0.1s ease-out" }}
                  >
                    {PRACTICE_TEXT.split("").map((char, index) => {
                      let className = "text-gray-400";
                      if (index < typedChars.length) {
                        className = typedChars[index] === char ? "text-gray-900" : "text-red-500";
                      }
                      return (
                        <span key={index} ref={(el) => { charRefs.current[index] = el; }} className={className}>
                          {char}
                        </span>
                      );
                    })}
                    <span
                      className="pointer-events-none absolute h-1 w-5 transition-all duration-100 ease-out"
                      style={{ left: caretPos.left, top: caretPos.top, backgroundColor: "#222" }}
                    />
                  </p>
                </div>
              </div>
            )}
          </>
        )}

        {/* ── Multiplayer mode ───────────────────────────────────────────── */}

        {mode === "multiplayer" && (
          <>
            {/* Lobby */}
            {mpPhase === "lobby" && (
              <div className="w-full max-w-sm">
                <div className="mb-6">
                  <label className="mb-1 block text-sm font-medium text-gray-700">Username</label>
                  <input
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    onKeyDown={(e) => { if (e.key === "Enter" && lobbyMode === "random") handleFindMatch(); }}
                    placeholder="Enter your username"
                    maxLength={20}
                    className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-emerald-500 focus:outline-none"
                  />
                </div>

                <div className="mb-6 flex rounded-full bg-gray-100 p-1">
                  <button
                    onClick={() => setLobbyMode("random")}
                    className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${lobbyMode === "random" ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"}`}
                  >
                    Random
                  </button>
                  <button
                    onClick={() => setLobbyMode("private")}
                    className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${lobbyMode === "private" ? "bg-gray-900 text-white" : "text-gray-600 hover:text-gray-900"}`}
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
                        onKeyDown={(e) => { if (e.key === "Enter") handleJoinRoom(); }}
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

                {roomError && <p className="mt-3 text-sm text-red-500 text-center">{roomError}</p>}
              </div>
            )}

            {/* Waiting */}
            {mpPhase === "waiting" && (
              <div className="flex flex-col items-center gap-6 text-center">
                <div className="h-12 w-12 animate-spin rounded-full border-4 border-gray-200 border-t-emerald-500" />
                {myRoomId ? (
                  <>
                    <p className="text-lg font-medium text-gray-700">Waiting for opponent…</p>
                    <p className="text-sm text-gray-500">Share this code with a friend:</p>
                    <div className="rounded-xl bg-gray-100 px-10 py-6">
                      <span className="font-mono text-5xl font-bold tracking-widest text-gray-900">{myRoomId}</span>
                    </div>
                  </>
                ) : (
                  <p className="text-lg font-medium text-gray-700">Looking for an opponent…</p>
                )}
                <button onClick={handleCancel} className="text-sm text-gray-500 underline hover:text-gray-700">
                  Cancel
                </button>
              </div>
            )}

            {/* Countdown */}
            {mpPhase === "countdown" && (
              <div className="flex flex-col items-center gap-8 w-full max-w-7xl">
                <div className="flex items-center gap-6 text-sm text-gray-600">
                  {players.map((p, i) => (
                    <span key={p.id}>
                      <span className={`font-semibold ${p.id === mySocketId ? "text-emerald-600" : "text-gray-900"}`}>
                        {p.username}{p.id === mySocketId && " (you)"}
                      </span>
                      {i < players.length - 1 && <span className="mx-4 text-gray-400">vs</span>}
                    </span>
                  ))}
                </div>
                <div className="flex h-32 w-32 items-center justify-center rounded-full bg-gray-900">
                  <span className="text-6xl font-bold text-white">
                    {countdownValue > 0 ? countdownValue : "GO!"}
                  </span>
                </div>
                <div ref={wrapperRef} className="overflow-hidden text-4xl leading-relaxed w-full" style={{ height: "3lh" }}>
                  <p className="font-normal font-[family-name:var(--font-roboto-mono)] text-gray-300">{mpTargetText}</p>
                </div>
              </div>
            )}

            {/* Playing */}
            {mpPhase === "playing" && (
              <div className="flex flex-col items-center w-full max-w-7xl gap-4">
                {/* Opponent strip */}
                <div className="w-full rounded-xl bg-gray-50 border border-gray-200 px-5 py-3 flex items-center gap-4">
                  <span className="w-28 truncate text-sm font-medium text-gray-700">
                    {opponentDisconnected ? <span className="text-red-400">Disconnected</span> : opponentName}
                  </span>
                  <div className="flex-1 h-2 bg-gray-200 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-gray-400 rounded-full transition-all duration-300"
                      style={{ width: mpTargetText.length ? `${(opponentProgress.typedCharsLength / mpTargetText.length) * 100}%` : "0%" }}
                    />
                  </div>
                  <span className="w-16 text-right text-sm text-gray-500">{opponentProgress.wpm} WPM</span>
                </div>

                {/* Text display */}
                <div className="mb-4 w-full">
                  <div ref={wrapperRef} className="overflow-hidden text-4xl leading-relaxed" style={{ height: "3lh" }}>
                    <p
                      ref={textContainerRef}
                      className="relative font-normal font-[family-name:var(--font-roboto-mono)]"
                      style={{ transform: `translateY(-${scrollOffset}px)`, transition: "transform 0.1s ease-out" }}
                    >
                      {mpTargetText.split("").map((char, index) => {
                        let className = "text-gray-400";
                        if (index < typedChars.length) {
                          className = typedChars[index] === char ? "text-gray-900" : "text-red-500";
                        }
                        return (
                          <span key={index} ref={(el) => { charRefs.current[index] = el; }} className={className}>
                            {char}
                          </span>
                        );
                      })}
                      <span
                        className="pointer-events-none absolute h-1 w-5 transition-all duration-100 ease-out"
                        style={{ left: caretPos.left, top: caretPos.top, backgroundColor: "#222" }}
                      />
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* Finished */}
            {mpPhase === "finished" && (
              <div className="flex flex-col items-center gap-8 text-center">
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
                <div className="flex gap-12">
                  {results.map((r) => (
                    <div key={r.id} className="flex flex-col items-center gap-1">
                      <p className="text-sm font-medium text-gray-500">
                        {r.id === mySocketId ? "You" : r.username}
                        {r.id === winnerId && (
                          <span className="ml-2 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] text-white">winner</span>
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
                  onClick={resetMp}
                  className="rounded-lg bg-emerald-500 px-8 py-3 text-sm font-semibold text-white hover:bg-emerald-600"
                >
                  Play Again
                </button>
              </div>
            )}
          </>
        )}

        {/* Virtual keyboard */}
        {showKeyboard && (
          <div className="flex flex-col items-center gap-1">
            {keyboardRows.map((row, rowIndex) => (
              <div key={rowIndex} className="flex gap-1">
                {row.map((key) => (
                  <div
                    key={key}
                    className={`h-8 w-8 rounded transition-colors ${
                      getKeyState(key) === "error" ? "bg-red-500" : getKeyState(key) === "pressed" ? "bg-gray-700" : "bg-gray-300"
                    }`}
                  />
                ))}
              </div>
            ))}
            <div className={`h-8 w-44 rounded transition-colors ${getKeyState(" ") === "pressed" ? "bg-gray-700" : "bg-gray-300"}`} />
          </div>
        )}

        {/* Practice hint */}
        {mode === "practice" && phase === "idle" && (
          <p className="mt-8 text-sm text-gray-500">
            Start typing to begin • Press Tab to restart
          </p>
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
