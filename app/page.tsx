"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { io, Socket } from "socket.io-client";
import type {
  ClientToServerEvents,
  ServerToClientEvents,
} from "@/lib/socket-events";
import {
  GAME_DURATION_SECONDS,
  PROGRESS_THROTTLE_MS,
} from "@/lib/socket-events";
import { PRACTICE_TEXT, KEYBOARD_ROWS } from "@/lib/constants";
import Image from "next/image";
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

// ── PracticeResultsCard ────────────────────────────────────────────────────────

function KeyHeatmap({ typedChars }: { typedChars: string }) {
  const freq: Record<string, number> = {};
  for (const ch of typedChars) {
    const k = ch === " " ? " " : ch.toUpperCase();
    freq[k] = (freq[k] || 0) + 1;
  }
  const maxFreq = Math.max(1, ...Object.values(freq));

  const keyColor = (key: string) => {
    const lookupKey = key === "←" ? "BACKSPACE" : key;
    const count = freq[lookupKey] || 0;
    const t = count / maxFreq;
    const lum = Math.round(55 + t * 145);
    return `rgb(${lum},${lum},${lum})`;
  };

  return (
    <div className="flex flex-col items-center gap-1 mb-6">
      {KEYBOARD_ROWS.map((row, ri) => (
        <div key={ri} className="flex gap-1">
          {row.map((key) => (
            <div
              key={key}
              className="h-6 w-6 rounded-sm"
              style={{ backgroundColor: keyColor(key) }}
            />
          ))}
        </div>
      ))}
    </div>
  );
}

function PracticeResultsCard({
  wpm,
  accuracy,
  typedChars,
  onRetry,
}: {
  wpm: number;
  accuracy: number;
  typedChars: string;
  onRetry: () => void;
}) {
  const cardRef = useRef<HTMLDivElement>(null);

  const handleShare = async () => {
    const text = `I typed ${wpm} WPM with ${accuracy}% accuracy on Type Royale!`;
    if (navigator.share) {
      await navigator.share({ text });
    } else {
      await navigator.clipboard.writeText(text);
    }
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const card = cardRef.current;
    if (!card) return;
    const rect = card.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const rotateX = (y / rect.height - 0.5) * -8;
    const rotateY = (x / rect.width - 0.5) * 8;
    card.style.transform = `perspective(900px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) scale(1.01)`;
  };

  const handleMouseLeave = () => {
    const card = cardRef.current;
    if (!card) return;
    card.style.transform =
      "perspective(900px) rotateX(0deg) rotateY(0deg) scale(1)";
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center"
      style={{
        backdropFilter: "blur(3px)",
        backgroundColor: "rgba(0,0,0,0.45)",
      }}
    >
      <div
        ref={cardRef}
        onMouseMove={handleMouseMove}
        onMouseLeave={handleMouseLeave}
        className="flex flex-col items-center rounded-3xl bg-[#181818] px-10 py-14 text-center"
        style={{
          minWidth: 320,
          transition: "transform 0.15s ease-out",
          willChange: "transform",
          boxShadow: "0 30px 80px rgba(0,0,0,0.6)",
        }}
      >
        <KeyHeatmap typedChars={typedChars} />

        <p className="font-[family-name:var(--font-bebas-neue)] text-8xl leading-none text-white">
          {wpm}
        </p>
        <p className="mb-4 text-sm font-semibold uppercase tracking-widest text-gray-400">
          WPM
        </p>

        <p className="font-[family-name:var(--font-bebas-neue)] text-6xl leading-none text-white">
          {accuracy}%
        </p>
        <p className="mb-6 text-sm font-semibold uppercase tracking-widest text-gray-400">
          accuracy
        </p>

        <div className="mb-8 font-[family-name:var(--font-roboto-mono)] text-sm text-gray-500">
          <p>English</p>
          <p>15 seconds</p>
        </div>

        <div className="flex items-center gap-14">
          <button
            onClick={onRetry}
            className="group flex flex-col items-center gap-1 text-white hover:bg-white/10 active:scale-95 transition-all rounded-xl px-4 py-2 cursor-pointer"
          >
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8" />
              <path d="M3 3v5h5" />
            </svg>
            <span className="text-sm text-gray-400 group-hover:text-white transition-colors">retry</span>
          </button>
          <button onClick={handleShare} className="group flex flex-col items-center gap-1 text-white hover:bg-white/10 active:scale-95 transition-all rounded-xl px-4 py-2 cursor-pointer">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8" />
              <polyline points="16 6 12 2 8 6" />
              <line x1="12" y1="2" x2="12" y2="15" />
            </svg>
            <span className="text-sm text-gray-400 group-hover:text-white transition-colors">Share</span>
          </button>
          <button onClick={onRetry} className="group flex flex-col items-center gap-1 text-white hover:bg-white/10 active:scale-95 transition-all rounded-xl px-4 py-2 cursor-pointer">
            <svg
              width="32"
              height="32"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <polyline points="9 18 15 12 9 6" />
            </svg>
            <span className="text-sm text-gray-400 group-hover:text-white transition-colors">New</span>
          </button>
        </div>
      </div>
    </div>
  );
}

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
  const socketRef = useRef<Socket<
    ServerToClientEvents,
    ClientToServerEvents
  > | null>(null);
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

    const socket: Socket<ServerToClientEvents, ClientToServerEvents> = io({
      path: "/socket.io",
    });
    socketRef.current = socket;

    socket.on("connect", () => setMySocketId(socket.id ?? ""));
    socket.on("queue:waiting", () => setMpPhase("waiting"));
    socket.on("room:created", ({ roomId }) => {
      setMyRoomId(roomId);
      setMpPhase("waiting");
    });
    socket.on("room:error", ({ message }) => setRoomError(message));

    socket.on(
      "game:countdown",
      ({ targetText, players: ps, countdownSeconds }) => {
        setMpTargetText(targetText);
        charRefs.current = new Array(targetText.length).fill(null);
        setPlayers(ps);
        setOpponentName(
          ps.find((p) => p.id !== socket.id)?.username ?? "Opponent",
        );
        setCountdownValue(countdownSeconds);
        setMpPhase("countdown");

        let remaining = countdownSeconds - 1;
        const interval = setInterval(() => {
          setCountdownValue(remaining);
          remaining--;
          if (remaining < 0) clearInterval(interval);
        }, 1000);
      },
    );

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
        window.getComputedStyle(wrapperRef.current).lineHeight,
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

    return () => {
      clearInterval(countdownInterval);
    };
  }, [mode, phase]);

  // Practice text completion
  useEffect(() => {
    if (
      mode === "practice" &&
      phase === "playing" &&
      typedChars.length >= PRACTICE_TEXT.length
    ) {
      endTimeRef.current = Date.now();
      setPhase("finished");
    }
  }, [mode, phase, typedChars.length]);

  // ── Multiplayer timer ────────────────────────────────────────────────────────

  useEffect(() => {
    if (
      mode !== "multiplayer" ||
      mpPhase !== "playing" ||
      serverStartedAt === 0
    )
      return;

    const countdownInterval = setInterval(() => {
      const elapsed = (Date.now() - serverStartedAt) / 1000;
      setMpTimeRemaining(
        Math.ceil(Math.max(0, GAME_DURATION_SECONDS - elapsed)),
      );
    }, 1000);

    return () => {
      clearInterval(countdownInterval);
    };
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
      setCaretPos({
        left: charRect.left - containerRect.left,
        top: charRect.bottom - containerRect.top,
      });
      const lineH = lineHeightRef.current;
      if (lineH > 0) {
        const caretTopInParagraph = charRect.top - containerRect.top;
        setScrollOffset(
          Math.max(0, Math.floor(caretTopInParagraph / lineH) - 2) * lineH,
        );
      }
    }
  }, [typedChars.length, mode, phase, mpPhase]);

  // ── Practice keyboard handler ────────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "practice") return;

    const handleKeyDown = (e: KeyboardEvent) => {
      setPressedKeys((prev) => new Set(prev).add(e.key.toUpperCase()));

      if (e.key === "Tab") {
        e.preventDefault();
        resetPractice();
        return;
      }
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
          setErrorKeys((prev) =>
            new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase()),
          );
        }
        setTypedChars((prev) => prev + e.key);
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
  }, [mode, phase, typedChars.length, resetPractice]);

  // ── Multiplayer progress emitter ─────────────────────────────────────────────

  const emitProgress = useCallback(
    (chars: string, text: string) => {
      if (!socketRef.current) return;
      const now = Date.now();
      if (now - lastEmitRef.current < PROGRESS_THROTTLE_MS) return;
      lastEmitRef.current = now;
      const correct = chars.split("").filter((c, i) => c === text[i]).length;
      const elapsedMin = (now - serverStartedAt) / 60_000;
      const wpm = elapsedMin > 0 ? Math.round(correct / 5 / elapsedMin) : 0;
      const accuracy =
        chars.length > 0 ? Math.round((correct / chars.length) * 100) : 0;
      socketRef.current.emit("game:progress", {
        typedChars: chars.length,
        wpm,
        accuracy,
      });
    },
    [serverStartedAt],
  );

  // ── Multiplayer keyboard handler ─────────────────────────────────────────────

  useEffect(() => {
    if (mode !== "multiplayer" || mpPhase !== "playing") return;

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
          setErrorKeys((prev) =>
            new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase()),
          );
        }
        setTypedChars((prev) => {
          const next = prev + e.key;
          typedCharsRef.current = next;
          emitProgress(next, mpTargetText);
          if (next.length >= mpTargetText.length && socketRef.current) {
            const correct = next
              .split("")
              .filter((c, i) => c === mpTargetText[i]).length;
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

  // ── Derived values ───────────────────────────────────────────────────────────

  const activeTimeRemaining =
    mode === "practice" ? timeRemaining : mpTimeRemaining;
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
        const startTime =
          mode === "practice" ? startTimeRef.current : serverStartedAt;
        const elapsed = (Date.now() - startTime) / 1000;
        const pct =
          Math.max(
            0,
            (GAME_DURATION_SECONDS - elapsed) / GAME_DURATION_SECONDS,
          ) * 100;
        timerBarRef.current.style.width = `${pct}%`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    const timerBar = timerBarRef.current;
    return () => {
      cancelAnimationFrame(rafId);
      if (timerBar) timerBar.style.width = "100%";
    };
  }, [showTimerBar, mode, serverStartedAt]);

  const showKeyboard =
    (mode === "practice" && phase !== "finished") ||
    (mode === "multiplayer" && mpPhase === "playing");

  // Practice WPM uses actual elapsed time, not a hardcoded constant
  const practiceCorrect = typedChars
    .split("")
    .filter((c, i) => c === PRACTICE_TEXT[i]).length;
  const practiceElapsedMin =
    endTimeRef.current > 0
      ? (endTimeRef.current - startTimeRef.current) / 60_000
      : GAME_DURATION_SECONDS / 60;
  const practiceWpm =
    practiceElapsedMin > 0
      ? Math.round(practiceCorrect / 5 / practiceElapsedMin)
      : 0;
  const practiceAccuracy =
    typedChars.length > 0
      ? Math.round((practiceCorrect / typedChars.length) * 100)
      : 0;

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
        <Image
          src="/home-logo.png"
          alt="Type Royale"
          width={200}
          height={60}
          priority
        />
        <nav className="flex items-center gap-10">
          <a
            href="#"
            className="text-sm font-medium text-gray-900 hover:text-gray-600"
          >
            Play
          </a>
          <a
            href="#"
            className="text-sm font-medium text-gray-900 hover:text-gray-600"
          >
            Help
          </a>
          <a
            href="#"
            className="text-sm font-medium text-gray-900 hover:text-gray-600"
          >
            About
          </a>
          <a
            href="#"
            className="text-sm font-medium text-gray-900 hover:text-gray-600"
          >
            Settings
          </a>
        </nav>
      </header>

      <main className="flex flex-col items-center px-12 pt-12">
        {/* Timer display — invisible when not playing, to preserve layout */}
        <div className={`mb-6 ${showTimerBar ? "visible" : "invisible"}`}>
          <span
            className={`text-4xl font-bold ${activeTimeRemaining <= 5 ? "text-red-500" : "text-gray-900"}`}
          >
            {activeTimeRemaining}
          </span>
          <span className="ml-1 text-gray-500">s</span>
        </div>

        {/* Mode toggle */}
        <div className="mb-8 flex rounded-full bg-[#181818] p-1">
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
            <div className="mb-12 max-w-7xl text-left">
              <div
                ref={wrapperRef}
                className="overflow-hidden text-5xl leading-relaxed"
                style={{ height: "3lh" }}
              >
                <TextDisplay
                  text={PRACTICE_TEXT}
                  typedChars={typedChars}
                  scrollOffset={scrollOffset}
                  caretPos={caretPos}
                  containerRef={textContainerRef}
                  onCharRef={(i, el) => {
                    charRefs.current[i] = el;
                  }}
                />
              </div>
            </div>
            {phase === "finished" && (
              <PracticeResultsCard
                wpm={practiceWpm}
                accuracy={practiceAccuracy}
                typedChars={typedChars}
                onRetry={resetPractice}
              />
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
                onCharRef={(i, el) => {
                  charRefs.current[i] = el;
                }}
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
