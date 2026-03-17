interface MpLobbyProps {
  username: string;
  onUsernameChange: (v: string) => void;
  lobbyMode: "random" | "private";
  onLobbyModeChange: (v: "random" | "private") => void;
  roomCodeInput: string;
  onRoomCodeChange: (v: string) => void;
  roomError: string;
  onFindMatch: () => void;
  onCreateRoom: () => void;
  onJoinRoom: () => void;
}

export function MpLobby({
  username,
  onUsernameChange,
  lobbyMode,
  onLobbyModeChange,
  roomCodeInput,
  onRoomCodeChange,
  roomError,
  onFindMatch,
  onCreateRoom,
  onJoinRoom,
}: MpLobbyProps) {
  return (
    <div className="w-full max-w-sm">
      <div className="mb-6">
        <label className="mb-1 block text-sm font-medium text-gray-700">Username</label>
        <input
          type="text"
          value={username}
          onChange={(e) => onUsernameChange(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter" && lobbyMode === "random") onFindMatch(); }}
          placeholder="Enter your username"
          maxLength={20}
          className="w-full rounded-lg border border-gray-300 px-4 py-2 text-sm focus:border-emerald-500 focus:outline-none"
        />
      </div>

      <div className="mb-6 flex rounded-full bg-gray-100 p-1">
        <button
          onClick={() => onLobbyModeChange("random")}
          className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${
            lobbyMode === "random" ? "bg-[#181818] text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Random
        </button>
        <button
          onClick={() => onLobbyModeChange("private")}
          className={`flex-1 rounded-full py-2 text-sm font-medium transition-colors ${
            lobbyMode === "private" ? "bg-[#181818] text-white" : "text-gray-600 hover:text-gray-900"
          }`}
        >
          Private Room
        </button>
      </div>

      {lobbyMode === "random" ? (
        <button
          onClick={onFindMatch}
          disabled={!username.trim()}
          className="w-full rounded-lg bg-emerald-500 py-3 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
        >
          Find Match
        </button>
      ) : (
        <div className="space-y-3">
          <div>
            <p className="mb-1 text-xs font-medium uppercase tracking-wider text-gray-400">Create</p>
            <button
              onClick={onCreateRoom}
              disabled={!username.trim()}
              className="w-full rounded-lg bg-[#181818] py-3 text-sm font-semibold text-white hover:bg-[#2a2a2a] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Create Room
            </button>
          </div>
          <div className="relative flex items-center gap-3 py-1">
            <div className="h-px flex-1 bg-gray-200" />
            <span className="text-xs font-medium text-gray-400">or join a room</span>
            <div className="h-px flex-1 bg-gray-200" />
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={roomCodeInput}
              onChange={(e) => onRoomCodeChange(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === "Enter") onJoinRoom(); }}
              placeholder="Room code (e.g. ABCD23)"
              maxLength={6}
              className="flex-1 rounded-lg border border-gray-300 px-4 py-2 text-sm font-mono focus:border-emerald-500 focus:outline-none"
            />
            <button
              onClick={onJoinRoom}
              disabled={!username.trim() || !roomCodeInput.trim()}
              className="rounded-lg bg-emerald-500 px-4 py-2 text-sm font-semibold text-white hover:bg-emerald-600 disabled:opacity-40 disabled:cursor-not-allowed"
            >
              Join
            </button>
          </div>
        </div>
      )}

      {roomError && <p className="mt-3 text-center text-sm text-red-500">{roomError}</p>}
    </div>
  );
}
