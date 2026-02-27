"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { io, Socket } from "socket.io-client";
import type { ClientToServerEvents, ServerToClientEvents } from "@/lib/socket-events";
import { GAME_DURATION_SECONDS, PROGRESS_THROTTLE_MS } from "@/lib/socket-events";
import { PRACTICE_TEXT } from "@/lib/constants";
import { Logo3D } from "@/components/Logo3D";
import { TextDisplay } from "@/components/TextDisplay";
import { VirtualKeyboard } from "@/components/VirtualKeyboard";
import { MpLobby } from "@/components/multiplayer/MpLobby";
import { MpWaiting } from "@/components/multiplayer/MpWaiting";
import { MpCountdown } from "@/components/multiplayer/MpCountdown";
import { MpPlaying } from "@/components/multiplayer/MpPlaying";
import { MpFinished } from "@/components/multiplayer/MpFinished";

// ── Types ──────────────────────────────────────────────────────────────────────

type GameMode = "practice" | "multiplayer";
type PracticePhase = "idle" | "playing" | "finished";
type MpPhase = "lobby" | "waiting" | "countdown" | "playing" | "finished";
type LobbyMode = "random" | "private";

interface PlayerInfo { id: string; username: string; }
interface OpponentProgress { typedCharsLength: number; wpm: number; accuracy: number; }
interface GameResult { id: string; username: string; wpm: number; accuracy: number; finished: boolean; }

// ── Component ──────────────────────────────────────────────────────────────────

export default function Home() {
  // ── Mode ────────────────────────────────────────────────────────────────────
  const [mode, setMode] = useState<GameMode>("practice");

  // ── Shared state ────────────────────────────────────────────────────────────
  const [typedChars, setTypedChars] = useState("");
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(new Set());
  const [errorKeys, setErrorKeys] = useState<Set<string>>(new Set());
  const [caretPos, setCaretPos] = useState({ left: 0, top: 0 });
  const [scrollOffset, setScrollOffset] = useState(0);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const textContainerRef = useRef<HTMLParagraphElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lineHeightRef = useRef(0);
  // Ref mirror of typedChars to avoid stale closures in the mp keyboard handler
  const typedCharsRef = useRef("");

  // ── Practice state ──────────────────────────────────────────────────────────
  const [phase, setPhase] = useState<PracticePhase>("idle");
  const [timeRemaining, setTimeRemaining] = useState(GAME_DURATION_SECONDS);
  const startTimeRef = useRef(0);
  const endTimeRef = useRef(0);

  // ── Multiplayer state ────────────────────────────────────────────────────────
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
  const [players, setPlayers] = useState<PlayerInfo[]>([]);
  const [mySocketId, setMySocketId] = useState("");
  const [opponentName, setOpponentName] = useState("");
  const [opponentProgress, setOpponentProgress] = useState<OpponentProgress>({
    typedCharsLength: 0,
    wpm: 0,
    accuracy: 0,
  });
  const [opponentDisconnected, setOpponentDisconnected] = useState(false);
  const [results, setResults] = useState<GameResult[]>([]);
  const [winnerId, setWinnerId] = useState<string | null>(null);
  const socketRef = useRef<Socket<ServerToClientEvents, ClientToServerEvents> | null>(null);
  const lastEmitRef = useRef(0);
  const timerBarRef = useRef<HTMLDivElement>(null);

  // ── Reset helpers ────────────────────────────────────────────────────────────

  const resetTypingState = useCallback(() => {
    setTypedChars("");
    typedCharsRef.current = "";
    setPressedKeys(new Set());
    setErrorKeys(new Set());
    setScrollOffset(0);
  }, []);

  const resetPractice = useCallback(() => {
    resetTypingState();
    setPhase("idle");
    setTimeRemaining(GAME_DURATION_SECONDS);
  }, [resetTypingState]);

  const resetMp = useCallback(() => {
    resetTypingState();
    setMpPhase("lobby");
    setOpponentProgress({ typedCharsLength: 0, wpm: 0, accuracy: 0 });
    setOpponentDisconnected(false);
    setResults([]);
    setWinnerId(null);
    setMyRoomId("");
    setRoomCodeInput("");
    setRoomError("");
  }, [resetTypingState]);

  // ── Mode switching ───────────────────────────────────────────────────────────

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

  // ── Socket lifecycle (only active in multiplayer mode) ───────────────────────

  useEffect(() => {
    if (mode !== "multiplayer") return;

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({ path: "/socket.io" });
    socketRef.current = socket;

    socket.on("connect", () => setMySocketId(socket.id ?? ""));
    socket.on("queue:waiting", () => setMpPhase("waiting"));
    socket.on("room:created", ({ roomId }) => { setMyRoomId(roomId); setMpPhase("waiting"); });
    socket.on("room:error", ({ message }) => setRoomError(message));

    socket.on("game:countdown", ({ targetText, players: ps, countdownSeconds }) => {
      setMpTargetText(targetText);
      charRefs.current = new Array(targetText.length).fill(null);
      setPlayers(ps);
      setOpponentName(ps.find((p) => p.id !== socket.id)?.username ?? "Opponent");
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

  // ── Measure line height ──────────────────────────────────────────────────────

  useEffect(() => {
    if (wrapperRef.current) {
      lineHeightRef.current = parseFloat(
        window.getComputedStyle(wrapperRef.current).lineHeight
      );
    }
  }, [mode, phase, mpPhase]);

  // ── Practice timer ───────────────────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "practice" || phase !== "playing") return;

    startTimeRef.current = Date.now();

    const countdownInterval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          endTimeRef.current = Date.now();
          setPhase("finished");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => { clearInterval(countdownInterval); };
  }, [mode, phase]);

  // Practice text completion
  useEffect(() => {
    if (mode === "practice" && phase === "playing" && typedChars.length >= PRACTICE_TEXT.length) {
      endTimeRef.current = Date.now();
      setPhase("finished");
    }
  }, [mode, phase, typedChars.length]);

  // ── Multiplayer timer ────────────────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "multiplayer" || mpPhase !== "playing" || serverStartedAt === 0) return;

    const countdownInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      setMpTimeRemaining(Math.ceil(Math.max(0, GAME_DURATION_SECONDS - elapsed)));
    }, 1000);

    return () => { clearInterval(countdownInterval); };
  }, [mode, mpPhase, serverStartedAt]);

  // ── Caret position ───────────────────────────────────────────────────────────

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

  // ── Practice keyboard handler ────────────────────────────────────────────────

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

      if (e.key === "Backspace") {
        e.preventDefault();
        setTypedChars((prev) => prev.slice(0, -1));
        return;
      }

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
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [mode, phase, typedChars.length, resetPractice]);

  // ── Multiplayer progress emitter ─────────────────────────────────────────────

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

  // ── Multiplayer keyboard handler ─────────────────────────────────────────────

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
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [mode, mpPhase, mpTargetText, serverStartedAt, emitProgress]);

  // ── Multiplayer lobby actions ────────────────────────────────────────────────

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

  // ── Derived values ───────────────────────────────────────────────────────────

  const activeTimeRemaining = mode === "practice" ? timeRemaining : mpTimeRemaining;
  const showTimerBar =
    (mode === "practice" && phase === "playing") ||
    (mode === "multiplayer" && mpPhase === "playing");

  // ── rAF timer bar — writes width directly to DOM for 60fps smoothness ─────────

  useEffect(() => {
    if (!showTimerBar) {
      if (timerBarRef.current) timerBarRef.current.style.width = "100%";
      return;
    }

    let rafId: number;
    const tick = () => {
      if (timerBarRef.current) {
        const startTime = mode === "practice" ? startTimeRef.current : serverStartedAt;
        const elapsed = (Date.now() - startTime) / 1000;
        const pct = Math.max(0, (GAME_DURATION_SECONDS - elapsed) / GAME_DURATION_SECONDS) * 100;
        timerBarRef.current.style.width = `${pct}%`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(rafId);
      if (timerBarRef.current) timerBarRef.current.style.width = "100%";
    };
  }, [showTimerBar, mode, serverStartedAt]);

  const showKeyboard =
    (mode === "practice" && phase !== "finished") ||
    (mode === "multiplayer" && mpPhase === "playing");

  // Practice WPM uses actual elapsed time, not a hardcoded constant
  const practiceCorrect = typedChars.split("").filter((c, i) => c === PRACTICE_TEXT[i]).length;
  const practiceElapsedMin = endTimeRef.current > 0
    ? (endTimeRef.current - startTimeRef.current) / 60_000
    : GAME_DURATION_SECONDS / 60;
  const practiceWpm = practiceElapsedMin > 0 ? Math.round(practiceCorrect / 5 / practiceElapsedMin) : 0;
  const practiceAccuracy =
    typedChars.length > 0 ? Math.round((practiceCorrect / typedChars.length) * 100) : 0;

  // ── Render ───────────────────────────────────────────────────────────────────

  return (
    <div className="min-h-screen bg-white font-[family-name:var(--font-poppins)]">
      {/* Timer bar — width driven by rAF for smooth 60fps animation */}
      <div className="fixed top-0 left-0 right-0 z-50 flex justify-center h-3">
        <div
          ref={timerBarRef}
          className={`h-full bg-emerald-500 ${showTimerBar ? "opacity-100" : "opacity-0"}`}
          style={{ width: "100%" }}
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
        <div className={`mb-6 ${showTimerBar ? "visible" : "invisible"}`}>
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

        {/* ── Practice mode ──────────────────────────────────────────────────── */}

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
                  <TextDisplay
                    text={PRACTICE_TEXT}
                    typedChars={typedChars}
                    scrollOffset={scrollOffset}
                    caretPos={caretPos}
                    containerRef={textContainerRef}
                    onCharRef={(i, el) => { charRefs.current[i] = el; }}
                  />
                </div>
              </div>
            )}
          </>
        )}

        {/* ── Multiplayer mode ───────────────────────────────────────────────── */}

        {mode === "multiplayer" && (
          <>
            {mpPhase === "lobby" && (
              <MpLobby
                username={username}
                onUsernameChange={setUsername}
                lobbyMode={lobbyMode}
                onLobbyModeChange={setLobbyMode}
                roomCodeInput={roomCodeInput}
                onRoomCodeChange={setRoomCodeInput}
                roomError={roomError}
                onFindMatch={handleFindMatch}
                onCreateRoom={handleCreateRoom}
                onJoinRoom={handleJoinRoom}
              />
            )}
            {mpPhase === "waiting" && (
              <MpWaiting myRoomId={myRoomId} onCancel={handleCancel} />
            )}
            {mpPhase === "countdown" && (
              <MpCountdown
                players={players}
                mySocketId={mySocketId}
                countdownValue={countdownValue}
                targetText={mpTargetText}
                wrapperRef={wrapperRef}
              />
            )}
            {mpPhase === "playing" && (
              <MpPlaying
                targetText={mpTargetText}
                typedChars={typedChars}
                scrollOffset={scrollOffset}
                caretPos={caretPos}
                wrapperRef={wrapperRef}
                containerRef={textContainerRef}
                onCharRef={(i, el) => { charRefs.current[i] = el; }}
                opponentName={opponentName}
                opponentDisconnected={opponentDisconnected}
                opponentProgress={opponentProgress}
              />
            )}
            {mpPhase === "finished" && (
              <MpFinished
                results={results}
                winnerId={winnerId}
                mySocketId={mySocketId}
                onPlayAgain={resetMp}
              />
            )}
          </>
        )}

        {/* Virtual keyboard */}
        {showKeyboard && (
          <VirtualKeyboard pressedKeys={pressedKeys} errorKeys={errorKeys} />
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
