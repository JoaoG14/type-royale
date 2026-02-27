import React from "react";

interface TextDisplayProps {
  text: string;
  typedChars: string;
  scrollOffset: number;
  caretPos: { left: number; top: number };
  containerRef: React.Ref<HTMLParagraphElement>;
  onCharRef: (index: number, el: HTMLSpanElement | null) => void;
}

export function TextDisplay({
  text,
  typedChars,
  scrollOffset,
  caretPos,
  containerRef,
  onCharRef,
}: TextDisplayProps) {
  return (
    <p
      ref={containerRef}
      className="relative font-normal font-[family-name:var(--font-roboto-mono)]"
      style={{ transform: `translateY(-${scrollOffset}px)`, transition: "transform 0.1s ease-out" }}
    >
      {text.split("").map((char, index) => {
        let className = "text-gray-400";
        if (index < typedChars.length) {
          className = typedChars[index] === char ? "text-gray-900" : "text-red-500";
        }
        return (
          <span key={index} ref={(el) => onCharRef(index, el)} className={className}>
            {char}
          </span>
        );
      })}
      <span
        className="pointer-events-none absolute h-1 w-5 transition-all duration-100 ease-out"
        style={{ left: caretPos.left, top: caretPos.top, backgroundColor: "#222" }}
      />
    </p>
  );
}
