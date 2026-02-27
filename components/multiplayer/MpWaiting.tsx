interface MpWaitingProps {
  myRoomId: string;
  onCancel: () => void;
}

export function MpWaiting({ myRoomId, onCancel }: MpWaitingProps) {
  return (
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
      <button onClick={onCancel} className="text-sm text-gray-500 underline hover:text-gray-700">
        Cancel
      </button>
    </div>
  );
}
