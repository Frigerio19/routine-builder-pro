import { useCallback, useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw, SkipForward } from "lucide-react";
import { haptic } from "@/lib/haptics";

interface Props {
  seconds: number;
  onDone: () => void;
  onSkip: () => void;
  accent?: string;
}

export default function RestTimer({ seconds, onDone, onSkip, accent = "#B5838D" }: Props) {
  const [remaining, setRemaining] = useState(seconds);
  const [paused, setPaused] = useState(false);
  const doneRef = useRef(false);

  useEffect(() => {
    setRemaining(seconds);
    doneRef.current = false;
    setPaused(false);
  }, [seconds]);

  useEffect(() => {
    if (paused) return;
    if (remaining <= 0) {
      if (!doneRef.current) {
        doneRef.current = true;
        haptic("success");
        onDone();
      }
      return;
    }
    const t = setInterval(() => setRemaining((r) => Math.max(0, r - 1)), 1000);
    return () => clearInterval(t);
  }, [remaining, paused, onDone]);

  const reset = useCallback(() => {
    setRemaining(seconds);
    doneRef.current = false;
    setPaused(false);
    haptic("light");
  }, [seconds]);

  const pct = seconds > 0 ? remaining / seconds : 0;
  const radius = 54;
  const circ = 2 * Math.PI * radius;
  const offset = circ * (1 - pct);

  const mins = Math.floor(remaining / 60);
  const secs = remaining % 60;
  const display = `${mins}:${String(secs).padStart(2, "0")}`;

  return (
    <div className="flex flex-col items-center gap-4 py-6">
      <p
        className="font-portal-mono text-[10px] uppercase font-semibold tracking-widest"
        style={{ color: accent }}
      >
        Descanso
      </p>

      <div className="relative w-[140px] h-[140px]">
        <svg viewBox="0 0 120 120" className="w-full h-full -rotate-90">
          <circle cx="60" cy="60" r={radius} fill="none" stroke="rgba(181,131,141,0.15)" strokeWidth="6" />
          <circle
            cx="60"
            cy="60"
            r={radius}
            fill="none"
            stroke={accent}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circ}
            strokeDashoffset={offset}
            className="transition-[stroke-dashoffset] duration-1000 ease-linear"
          />
        </svg>
        <div className="absolute inset-0 flex items-center justify-center">
          <span
            className="font-portal-mono text-[32px] font-bold tabular-nums"
            style={{ color: "#1A1410" }}
          >
            {display}
          </span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={reset}
          className="h-10 w-10 rounded-full flex items-center justify-center transition active:scale-95"
          style={{ backgroundColor: "rgba(181,131,141,0.1)", color: accent }}
          aria-label="Reiniciar"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={() => { setPaused((p) => !p); haptic("light"); }}
          className="h-12 w-12 rounded-full flex items-center justify-center transition active:scale-95"
          style={{ backgroundColor: accent, color: "#FFFFFF" }}
          aria-label={paused ? "Reanudar" : "Pausar"}
        >
          {paused ? <Play className="h-5 w-5 ml-0.5" /> : <Pause className="h-5 w-5" />}
        </button>
        <button
          type="button"
          onClick={() => { haptic("light"); onSkip(); }}
          className="h-10 w-10 rounded-full flex items-center justify-center transition active:scale-95"
          style={{ backgroundColor: "rgba(181,131,141,0.1)", color: accent }}
          aria-label="Saltar descanso"
        >
          <SkipForward className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
