import React from "react";

interface MpCountdownProps {
  players: Array<{ id: string; username: string }>;
  mySocketId: string;
  countdownValue: number;
  targetText: string;
  wrapperRef: React.Ref<HTMLDivElement>;
}

export function MpCountdown({
  players,
  mySocketId,
  countdownValue,
  targetText,
  wrapperRef,
}: MpCountdownProps) {
  return (
    <div className="flex w-full max-w-7xl flex-col items-center gap-8">
      <div className="flex items-center gap-6 text-sm text-gray-600">
        {players.map((p, i) => (
          <span key={p.id}>
            <span className={`font-semibold ${p.id === mySocketId ? "text-emerald-600" : "text-gray-900"}`}>
              {p.username}
              {p.id === mySocketId && " (you)"}
            </span>
            {i < players.length - 1 && <span className="mx-4 text-gray-400">vs</span>}
          </span>
        ))}
      </div>

      <div className="flex h-32 w-32 items-center justify-center rounded-full bg-[#181818]">
        <span className="text-6xl font-bold text-white">
          {countdownValue > 0 ? countdownValue : "GO!"}
        </span>
      </div>

      <div ref={wrapperRef} className="w-full overflow-hidden text-4xl leading-relaxed" style={{ height: "3lh" }}>
        <p className="font-normal font-[family-name:var(--font-roboto-mono)] text-gray-300">{targetText}</p>
      </div>
    </div>
  );
}
