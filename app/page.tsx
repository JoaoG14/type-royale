"use client";

import { useState, useEffect, useCallback, useRef } from "react";
import { useRouter } from "next/navigation";

type GamePhase = "idle" | "playing" | "finished";

const TARGET_TEXT =
  "tudo existir circuito realizar tanto porque o chegar saber conseguir problema ficar isso parte pai vez certo pequeno achar tão trabalho poder circuito acreditar possível de pouco verdade tudo primeiro importante";

export default function Home() {
  const router = useRouter();
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [typedChars, setTypedChars] = useState("");
  const [timeRemaining, setTimeRemaining] = useState(15);
  const [pressedKeys, setPressedKeys] = useState<Set<string>>(new Set());
  const [errorKeys, setErrorKeys] = useState<Set<string>>(new Set());
  const [caretPos, setCaretPos] = useState({ left: 0, top: 0 });
  const [scrollOffset, setScrollOffset] = useState(0);
  const [barWidth, setBarWidth] = useState(100);
  const charRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const textContainerRef = useRef<HTMLParagraphElement>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const lineHeightRef = useRef(0);
  const startTimeRef = useRef(0);

  const keyboardRows = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "←"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
    ["Z", "X", "C", "V", "B", "N", "M", ",", "."],
  ];

  const resetGame = useCallback(() => {
    setPhase("idle");
    setTypedChars("");
    setTimeRemaining(15);
    setPressedKeys(new Set());
    setErrorKeys(new Set());
    setScrollOffset(0);
    setBarWidth(100);
  }, []);

  // Keydown/keyup event handlers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Track pressed keys for keyboard highlighting
      setPressedKeys((prev) => new Set(prev).add(e.key.toUpperCase()));

      // Tab to reset
      if (e.key === "Tab") {
        e.preventDefault();
        resetGame();
        return;
      }

      // Don't accept input if game is finished
      if (phase === "finished") return;

      // Ctrl+Backspace: delete to previous space or start
      if (e.key === "Backspace" && e.ctrlKey) {
        e.preventDefault();
        setTypedChars((prev) => {
          if (prev.length === 0) return prev;
          // Find last space before current position
          const trimmed = prev.trimEnd();
          const lastSpaceIndex = trimmed.lastIndexOf(" ");
          if (lastSpaceIndex === -1) return "";
          return prev.slice(0, lastSpaceIndex + 1);
        });
        return;
      }

      // Backspace: delete single char
      if (e.key === "Backspace") {
        e.preventDefault();
        setTypedChars((prev) => prev.slice(0, -1));
        return;
      }

      // Don't accept more chars if text is complete
      if (typedChars.length >= TARGET_TEXT.length) return;

      // Accept printable characters
      if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
        e.preventDefault();

        // Start timer on first keypress
        if (phase === "idle") {
          setPhase("playing");
        }

        if (e.key !== TARGET_TEXT[typedChars.length]) {
          setErrorKeys((prev) => new Set(prev).add(e.key === " " ? " " : e.key.toUpperCase()));
        }

        setTypedChars((prev) => prev + e.key);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      const k = e.key === " " ? " " : e.key.toUpperCase();
      setPressedKeys((prev) => {
        const newSet = new Set(prev);
        newSet.delete(k);
        return newSet;
      });
      setErrorKeys((prev) => {
        const newSet = new Set(prev);
        newSet.delete(k);
        return newSet;
      });
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);

    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
    };
  }, [phase, typedChars.length, resetGame]);

  // Timer countdown + bar sync
  useEffect(() => {
    if (phase !== "playing") return;

    startTimeRef.current = Date.now();

    const countdownInterval = setInterval(() => {
      setTimeRemaining((prev) => {
        if (prev <= 1) {
          setPhase("finished");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    const barInterval = setInterval(() => {
      const elapsed = (Date.now() - startTimeRef.current) / 1000;
      const remaining = Math.max(0, 15 - elapsed);
      setBarWidth((remaining / 15) * 100);
    }, 50);

    return () => {
      clearInterval(countdownInterval);
      clearInterval(barInterval);
    };
  }, [phase]);

  // Check if text is complete
  useEffect(() => {
    if (phase === "playing" && typedChars.length >= TARGET_TEXT.length) {
      setPhase("finished");
    }
  }, [phase, typedChars.length]);

  // Measure line height once after mount
  useEffect(() => {
    if (wrapperRef.current) {
      lineHeightRef.current = parseFloat(window.getComputedStyle(wrapperRef.current).lineHeight);
    }
  }, []);

  // Update caret position and scroll offset
  useEffect(() => {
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
  }, [typedChars.length]);

  // Calculate results
  const correctChars = typedChars
    .split("")
    .filter((char, i) => char === TARGET_TEXT[i]).length;
  const wpm = Math.round((correctChars / 5) / 0.25);
  const accuracy =
    typedChars.length > 0
      ? Math.round((correctChars / typedChars.length) * 100)
      : 0;

  const getKeyState = (key: string): "idle" | "pressed" | "error" => {
    let isPressed: boolean;
    if (key === "←") isPressed = pressedKeys.has("BACKSPACE");
    else if (key === " ") isPressed = pressedKeys.has(" ");
    else isPressed = pressedKeys.has(key);

    if (!isPressed) return "idle";
    if (errorKeys.has(key)) return "error";
    return "pressed";
  };

  return (
    <div className="min-h-screen bg-white font-[family-name:var(--font-poppins)]">
      {/* Countdown bar */}
      <div className="fixed top-0 left-0 right-0 z-50 flex justify-center h-3">
        <div
          className={`h-full bg-emerald-500 ${phase === "idle" ? "opacity-0" : "opacity-100"}`}
          style={{ width: `${barWidth}%` }}
        />
      </div>
      {/* Header */}
      <header className="flex items-center justify-between px-12 py-6">
        {/* Logo */}
        <div className="flex items-center gap-3">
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
        </div>

        {/* Navigation */}
        <nav className="flex items-center gap-10">
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">
            Play
          </a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">
            Help
          </a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">
            About
          </a>
          <a href="#" className="text-sm font-medium text-gray-900 hover:text-gray-600">
            Settings
          </a>
        </nav>
      </header>

      {/* Main Content */}
      <main className="flex flex-col items-center px-12 pt-12">
        {/* Timer Display - invisible until playing to preserve layout */}
        <div className={`mb-6 ${phase === "playing" ? "visible" : "invisible"}`}>
          <span
            className={`text-4xl font-bold ${
              timeRemaining <= 5 ? "text-red-500" : "text-gray-900"
            }`}
          >
            {timeRemaining}
          </span>
          <span className="ml-1 text-gray-500">s</span>
        </div>

        {/* Mode Toggle */}
        <div className="mb-8 flex rounded-full bg-gray-900 p-1">
          <button className="rounded-full bg-white px-6 py-2 text-sm font-medium text-gray-900">
            Practice
          </button>
          <button
            className="rounded-full px-6 py-2 text-sm font-medium text-white"
            onClick={() => router.push("/multiplayer")}
          >
            Multiplayer
          </button>
        </div>

        {phase === "finished" ? (
          /* Results Screen */
          <div className="mb-12 text-center">
            <h2 className="mb-6 text-3xl font-bold text-gray-900">Results</h2>
            <div className="mb-8 flex gap-12">
              <div>
                <p className="text-5xl font-bold text-emerald-500">{wpm}</p>
                <p className="text-sm text-gray-500">WPM</p>
              </div>
              <div>
                <p className="text-5xl font-bold text-gray-900">{accuracy}%</p>
                <p className="text-sm text-gray-500">Accuracy</p>
              </div>
            </div>
            <p className="text-gray-500">
              Press <span className="rounded bg-gray-200 px-2 py-1 font-mono">Tab</span> to restart
            </p>
          </div>
        ) : (
          /* Text Display */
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
                {TARGET_TEXT.split("").map((char, index) => {
                  let className = "text-gray-400"; // untyped
                  if (index < typedChars.length) {
                    className =
                      typedChars[index] === char
                        ? "text-gray-900"
                        : "text-red-500";
                  }
                  return (
                    <span
                      key={index}
                      ref={(el) => { charRefs.current[index] = el; }}
                      className={className}
                    >
                      {char}
                    </span>
                  );
                })}
                {/* Animated caret */}
                <span
                  className="pointer-events-none absolute h-1 w-5 transition-all duration-100 ease-out"
                  style={{ left: caretPos.left, top: caretPos.top, backgroundColor: "#222" }}
                />
              </p>
            </div>
          </div>
        )}

        {/* Virtual Keyboard */}
        {phase !== "finished" && <div className="flex flex-col items-center gap-1">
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
          {/* Space Bar */}
          <div
            className={`h-8 w-44 rounded transition-colors ${
              getKeyState(" ") === "pressed"
                ? "bg-gray-700"
                : "bg-gray-300"
            }`}
          />
        </div>}

        {/* Instructions */}
        {phase === "idle" && (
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
    <svg
      width="48"
      height="48"
      viewBox="0 0 48 48"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
    >
      {/* 3D Cube - Top face */}
      <path
        d="M24 8L40 17V17L24 26L8 17L24 8Z"
        fill="#34D399"
      />
      {/* 3D Cube - Left face */}
      <path
        d="M8 17L24 26V40L8 31V17Z"
        fill="#10B981"
      />
      {/* 3D Cube - Right face */}
      <path
        d="M40 17L24 26V40L40 31V17Z"
        fill="#059669"
      />
    </svg>
  );
}
