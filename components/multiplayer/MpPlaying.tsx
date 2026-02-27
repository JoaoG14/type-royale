import React from "react";
import { TextDisplay } from "@/components/TextDisplay";

interface OpponentProgress {
  typedCharsLength: number;
  wpm: number;
  accuracy: number;
}

interface MpPlayingProps {
  targetText: string;
  typedChars: string;
  scrollOffset: number;
  caretPos: { left: number; top: number };
  wrapperRef: React.Ref<HTMLDivElement>;
  containerRef: React.Ref<HTMLParagraphElement>;
  onCharRef: (index: number, el: HTMLSpanElement | null) => void;
  opponentName: string;
  opponentDisconnected: boolean;
  opponentProgress: OpponentProgress;
}

export function MpPlaying({
  targetText,
  typedChars,
  scrollOffset,
  caretPos,
  wrapperRef,
  containerRef,
  onCharRef,
  opponentName,
  opponentDisconnected,
  opponentProgress,
}: MpPlayingProps) {
  const opponentPct = targetText.length
    ? (opponentProgress.typedCharsLength / targetText.length) * 100
    : 0;

  return (
    <div className="flex w-full max-w-7xl flex-col items-center gap-4">
      {/* Opponent strip */}
      <div className="flex w-full items-center gap-4 rounded-xl border border-gray-200 bg-gray-50 px-5 py-3">
        <span className="w-28 truncate text-sm font-medium text-gray-700">
          {opponentDisconnected ? (
            <span className="text-red-400">Disconnected</span>
          ) : (
            opponentName
          )}
        </span>
        <div className="flex-1 h-2 overflow-hidden rounded-full bg-gray-200">
          <div
            className="h-full rounded-full bg-gray-400 transition-all duration-300"
            style={{ width: `${opponentPct}%` }}
          />
        </div>
        <span className="w-16 text-right text-sm text-gray-500">{opponentProgress.wpm} WPM</span>
      </div>

      {/* Text display */}
      <div className="mb-4 w-full">
        <div ref={wrapperRef} className="overflow-hidden text-4xl leading-relaxed" style={{ height: "3lh" }}>
          <TextDisplay
            text={targetText}
            typedChars={typedChars}
            scrollOffset={scrollOffset}
            caretPos={caretPos}
            containerRef={containerRef}
            onCharRef={onCharRef}
          />
        </div>
      </div>
    </div>
  );
}
