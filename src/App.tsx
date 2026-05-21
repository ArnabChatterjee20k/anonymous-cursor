import { useEffect, useState } from "react";
import { useAppwrite } from "./AppwriteContextProvider";

function throttle<T extends (...args: any[]) => void>(fn: T, delay: number) {
  let lastCall = 0;
  return (...args: Parameters<T>) => {
    const now = Date.now();
    if (now - lastCall >= delay) {
      lastCall = now;
      fn(...args);
    }
  };
}

export default function App() {
  const { user, loading, users, updateCursor } = useAppwrite();
  const [cursor, setCursor] = useState({ x: 0, y: 0 });

  useEffect(() => {
    const onMove = throttle((e: MouseEvent) => {
      setCursor({ x: e.clientX, y: e.clientY });
      updateCursor(e.clientX, e.clientY);
    }, 50);
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, [updateCursor]);

  if (loading) {
    return <div className="p-6 text-sm text-muted-foreground">Signing in as guest…</div>;
  }

  if (!user) {
    return <div className="p-6 text-sm text-red-500">Failed to create guest session.</div>;
  }

  return (
    <div className="p-6 space-y-2">
      <h1 className="text-xl font-semibold">Live Cursors</h1>
      <p className="text-sm">
        Session: <code className="font-mono">{user.$id}</code>
      </p>
      <p className="text-sm">
        User: <code className="font-mono">{user.userId}</code>
      </p>
      <p className="text-sm">
        cursor: <code className="font-mono">{cursor.x}, {cursor.y}</code>
      </p>
      <p className="text-sm">
        others online: <code className="font-mono">{users.length}</code>
      </p>

      {users.map((u) => (
        <Cursor key={u.userId} x={u.x} y={u.y} color={u.color} label={u.userId.slice(0, 6)} />
      ))}
    </div>
  );
}

type Props = {
  x: number;
  y: number;
  color?: string;
  label?: string;
};

function Cursor({ x, y, color = "black", label }: Props) {
  return (
    <div
      style={{
        position: "fixed",
        left: 0,
        top: 0,
        transform: `translate(${x}px, ${y}px)`,
        pointerEvents: "none",
        transition: "transform 80ms linear",
      }}
    >
      <svg width="16" height="16" viewBox="0 0 16 16" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path
          d="m13.67 6.03-11-4a.5.5 0 0 0-.64.64l4 11a.5.5 0 0 0 .935.015l1.92-4.8 4.8-1.92a.5.5 0 0 0 0-.935h-.015Z"
          fill={color}
        />
      </svg>
      {label && (
        <span
          style={{
            position: "absolute",
            left: 16,
            top: 12,
            padding: "2px 6px",
            fontSize: 11,
            color: "white",
            background: color,
            borderRadius: 4,
            whiteSpace: "nowrap",
            fontFamily: "ui-monospace, monospace",
          }}
        >
          {label}
        </span>
      )}
    </div>
  );
}
