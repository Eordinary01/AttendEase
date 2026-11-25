import React, { useState, useEffect } from "react";
import { Clock } from "lucide-react";

export default function LiveClock({ className = "", compact = false }) {
  const [time, setTime] = useState(new Date());

  useEffect(() => {
    const timer = setInterval(() => {
      setTime(new Date());
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const dayName = time.toLocaleDateString("en-US", { weekday: "short" });
  const dateFormatted = time.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
  const timeFormatted = time.toLocaleTimeString("en-US", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: true,
  });

  if (compact) {
    return (
      <div
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-surface border border-line/70 text-xs font-mono font-bold text-ink shadow-2xs ${className}`}
        title="Live Clock"
      >
        <span className="w-1.5 h-1.5 rounded-full bg-status-success-text animate-ping" />
        <span>{timeFormatted}</span>
      </div>
    );
  }

  return (
    <div
      className={`inline-flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-surface/90 border border-line/70 text-xs font-mono text-ink shadow-2xs backdrop-blur-xs ${className}`}
      title="Live Clock"
    >
      <div className="flex items-center gap-1.5 text-status-success-text font-bold">
        <span className="w-2 h-2 rounded-full bg-status-success-text animate-pulse" />
        <Clock className="w-3.5 h-3.5" />
      </div>
      <div className="flex items-center gap-1.5">
        <span className="font-bold text-ink">{dayName}, {dateFormatted}</span>
        <span className="text-ink-muted">•</span>
        <span className="font-black text-primary tracking-wide">{timeFormatted}</span>
      </div>
    </div>
  );
}

