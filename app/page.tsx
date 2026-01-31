export default function Home() {
  const sampleText =
    "tudo existir circuito realizar tanto porque o chegar saber conseguir problema ficar isso parte pai vez certo pequeno achar tão trabalho poder circuito acreditar possível de pouco verdade tudo primeiro importante";

  const keyboardRows = [
    ["Q", "W", "E", "R", "T", "Y", "U", "I", "O", "P", "←"],
    ["A", "S", "D", "F", "G", "H", "J", "K", "L", ";"],
    ["Z", "X", "C", "V", "B", "N", "M", ",", "."],
  ];

  return (
    <div className="min-h-screen bg-white font-[family-name:var(--font-poppins)]">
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
        {/* Mode Toggle */}
        <div className="mb-8 flex rounded-full bg-gray-900 p-1">
          <button className="rounded-full bg-white px-6 py-2 text-sm font-medium text-gray-900">
            Practice
          </button>
          <button className="rounded-full px-6 py-2 text-sm font-medium text-white">
            Multiplayer
          </button>
        </div>

        {/* Text Display */}
        <div className="mb-12 max-w-4xl text-center">
          <p className="text-2xl font-medium leading-relaxed text-gray-900">
            {sampleText}
          </p>
        </div>

        {/* Virtual Keyboard */}
        <div className="flex flex-col items-center gap-2">
          {keyboardRows.map((row, rowIndex) => (
            <div key={rowIndex} className="flex gap-2">
              {row.map((key) => (
                <div
                  key={key}
                  className="flex h-11 w-11 items-center justify-center rounded-lg border border-gray-300 bg-white text-sm font-medium text-gray-900"
                >
                  {key}
                </div>
              ))}
            </div>
          ))}
          {/* Space Bar */}
          <div className="flex h-11 w-80 items-center justify-center rounded-lg border border-gray-300 bg-white">
            <div className="h-0.5 w-12 rounded bg-gray-400" />
          </div>
        </div>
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
