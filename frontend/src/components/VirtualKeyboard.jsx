import { useState } from "react";
import { Keyboard, X } from "lucide-react";

const rows = [
  ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"],
  ["q", "w", "e", "r", "t", "y", "u", "i", "o", "p"],
  ["a", "s", "d", "f", "g", "h", "j", "k", "l"],
  ["z", "x", "c", "v", "b", "n", "m", ",", ".", "?"],
  ["😀", "😂", "❤️", "👍", "🎉", "😊", "✨", "🙏", "Space", "Backspace"],
];

export default function VirtualKeyboard({ onInsert }) {
  const [open, setOpen] = useState(false);

  const press = (key) => {
    if (key === "Backspace") return onInsert?.("Backspace");
    onInsert?.(key === "Space" ? " " : key);
  };

  return (
    <div style={{ position: "relative", flexShrink: 0 }}>
      <button
        type="button"
        className="cz-btn cz-btn-secondary"
        aria-label={open ? "Close virtual keyboard" : "Open virtual keyboard"}
        aria-expanded={open}
        title="Virtual keyboard"
        onClick={() => setOpen((visible) => !visible)}
        style={{ minHeight: 40, padding: "0 10px", gap: 7, whiteSpace: "nowrap" }}
      >
        {open ? <X size={17} /> : <Keyboard size={17} />}
        <span>Keyboard</span>
      </button>
      {open && (
        <div
          role="group"
          aria-label="On-screen keyboard"
          style={{
            position: "fixed",
            right: 12,
            bottom: "calc(76px + env(safe-area-inset-bottom))",
            zIndex: 1000,
            width: "min(500px, calc(100vw - 24px))",
            padding: 8,
            display: "grid",
            gap: 5,
            border: "1px solid var(--border-default)",
            borderRadius: "var(--radius-md)",
            background: "var(--bg-surface)",
            boxShadow: "var(--shadow-lg)",
          }}
        >
          {rows.map((row, rowIndex) => (
            <div key={rowIndex} style={{ display: "flex", gap: 4 }}>
              {row.map((key) => (
                <button
                  key={key}
                  type="button"
                  className="cz-btn cz-btn-secondary"
                  aria-label={key === "Backspace" ? "Backspace" : key === "Space" ? "Space" : key}
                  onClick={() => press(key)}
                  style={{ flex: key === "Space" ? 2 : 1, minWidth: 0, minHeight: 36, padding: "4px 6px" }}
                >
                  {key === "Space" ? "Space" : key}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
