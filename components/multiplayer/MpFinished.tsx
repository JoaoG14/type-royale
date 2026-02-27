interface GameResult {
  id: string;
  username: string;
  wpm: number;
  accuracy: number;
  finished: boolean;
}

interface MpFinishedProps {
  results: GameResult[];
  winnerId: string | null;
  mySocketId: string;
  onPlayAgain: () => void;
}

export function MpFinished({ results, winnerId, mySocketId, onPlayAgain }: MpFinishedProps) {
  const iWon = winnerId === mySocketId;
  const isTie = winnerId === null;

  return (
    <div className="flex flex-col items-center gap-8 text-center">
      {iWon ? (
        <div className="rounded-2xl border border-emerald-200 bg-emerald-50 px-10 py-5">
          <p className="text-3xl font-bold text-emerald-600">You won!</p>
        </div>
      ) : isTie ? (
        <div className="rounded-2xl border border-gray-200 bg-gray-50 px-10 py-5">
          <p className="text-3xl font-bold text-gray-700">It&apos;s a tie!</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-10 py-5">
          <p className="text-3xl font-bold text-red-500">You lost!</p>
        </div>
      )}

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
        onClick={onPlayAgain}
        className="rounded-lg bg-emerald-500 px-8 py-3 text-sm font-semibold text-white hover:bg-emerald-600"
      >
        Play Again
      </button>
    </div>
  );
}
