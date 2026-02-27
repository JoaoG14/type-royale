import { KEYBOARD_ROWS } from "@/lib/constants";

interface VirtualKeyboardProps {
  pressedKeys: Set<string>;
  errorKeys: Set<string>;
}

function getKeyState(
  key: string,
  pressedKeys: Set<string>,
  errorKeys: Set<string>
): "idle" | "pressed" | "error" {
  let isPressed: boolean;
  if (key === "←") isPressed = pressedKeys.has("BACKSPACE");
  else if (key === " ") isPressed = pressedKeys.has(" ");
  else isPressed = pressedKeys.has(key);
  if (!isPressed) return "idle";
  if (errorKeys.has(key)) return "error";
  return "pressed";
}

export function VirtualKeyboard({ pressedKeys, errorKeys }: VirtualKeyboardProps) {
  return (
    <div className="flex flex-col items-center gap-1">
      {KEYBOARD_ROWS.map((row, rowIndex) => (
        <div key={rowIndex} className="flex gap-1">
          {row.map((key) => {
            const state = getKeyState(key, pressedKeys, errorKeys);
            return (
              <div
                key={key}
                className={`h-8 w-8 rounded transition-colors ${
                  state === "error"
                    ? "bg-red-500"
                    : state === "pressed"
                    ? "bg-gray-700"
                    : "bg-gray-300"
                }`}
              />
            );
          })}
        </div>
      ))}
      <div
        className={`h-8 w-44 rounded transition-colors ${
          getKeyState(" ", pressedKeys, errorKeys) === "pressed" ? "bg-gray-700" : "bg-gray-300"
        }`}
      />
    </div>
  );
}
