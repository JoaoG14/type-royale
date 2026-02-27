// Shared Socket.io event types used by both server.ts and browser components

// ── Client → Server ──────────────────────────────────────────────────────────

export interface ClientToServerEvents {
  /** Join random matchmaking queue */
  "queue:join": (data: { username: string }) => void;
  /** Leave random matchmaking queue */
  "queue:leave": () => void;
  /** Create a new private room */
  "room:create": (data: { username: string }) => void;
  /** Join a private room by code */
  "room:join": (data: { username: string; roomId: string }) => void;
  /** Throttled progress update (max every 300ms) */
  "game:progress": (data: { typedChars: number; wpm: number; accuracy: number }) => void;
  /** Player finished all text early */
  "game:finished": (data: { wpm: number; accuracy: number }) => void;
}

// ── Server → Client ──────────────────────────────────────────────────────────

export interface ServerToClientEvents {
  /** Only 1 player in queue, keep waiting */
  "queue:waiting": () => void;
  /** Private room created, show code to creator */
  "room:created": (data: { roomId: string }) => void;
  /** Room error (not found / full / already started) */
  "room:error": (data: { message: string }) => void;
  /** Both players matched — text and players revealed, countdown begins */
  "game:countdown": (data: {
    targetText: string;
    players: Array<{ id: string; username: string }>;
    countdownSeconds: number;
  }) => void;
  /** Countdown done, game starts */
  "game:start": (data: { startedAt: number }) => void;
  /** Relayed opponent progress */
  "opponent:progress": (data: { typedCharsLength: number; wpm: number; accuracy: number }) => void;
  /** Opponent disconnected mid-game */
  "opponent:disconnected": () => void;
  /** Game over — server timer fired */
  "game:over": (data: {
    results: Array<{ id: string; username: string; wpm: number; accuracy: number; finished: boolean }>;
    winnerId: string | null;
  }) => void;
}

// ── Constants ────────────────────────────────────────────────────────────────

export const GAME_DURATION_SECONDS = 15;
export const COUNTDOWN_SECONDS = 3;
export const PROGRESS_THROTTLE_MS = 300;

export const TARGET_TEXTS = [
  "tudo existir circuito realizar tanto porque o chegar saber conseguir problema ficar isso parte pai vez certo pequeno achar tão trabalho poder circuito acreditar possível de pouco verdade tudo primeiro importante",
  "casa mão vida tempo lugar mundo olhar falar criar pensar junto dizer caminhar aprender sonhar esperar crescer lembrar sentir encontrar seguir abrir correr ouvir começar tentar passar buscar viver escrever",
  "conhecimento liberdade esperança futuro presente passado momento instante memória alegria tristeza amor ódio medo coragem força fraqueza vitória derrota sonho realidade fantasia verdade mentira",
];
