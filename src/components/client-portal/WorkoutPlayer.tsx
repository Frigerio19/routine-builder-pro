import { ReactNode, useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowRight, Flag, SkipForward, Timer, X } from "lucide-react";
import { WorkoutStep, elapsedSeconds, formatClock } from "@/lib/workout";
import { getSupersetMeta } from "@/lib/supersets";
import { PortalItem } from "./ExerciseCard";
import RestTimer from "./RestTimer";

interface Props {
  dayName: string;
  steps: WorkoutStep<PortalItem>[];
  stepIndex: number;
  startedAt: number;
  doneIds: Set<string>;
  onStepChange: (index: number) => void;
  onExit: () => void;
  onFinish: () => void;
  /** Renders one exercise or note card; hideRest drops the pause inside a superset. */
  renderItem: (item: PortalItem, hideRest: boolean) => ReactNode;
}

const ACCENT = "#B5838D";
const TEXT = "#1A1410";
const MUTED = "#7A6E68";
const LABEL = "#A89E98";
const DONE = "#4CAF6E";

function parseRestSeconds(step: WorkoutStep<PortalItem>): number {
  for (const it of step.items) {
    const raw = (it as any).rest as string | undefined;
    if (!raw) continue;
    const s = raw.trim().toLowerCase();
    const secMatch = s.match(/^(\d+)\s*(?:s|seg|sec|")?$/);
    if (secMatch) return parseInt(secMatch[1], 10);
    const minMatch = s.match(/^(\d+)\s*(?:m|min|'|:00)$/);
    if (minMatch) return parseInt(minMatch[1], 10) * 60;
    const mmssMatch = s.match(/^(\d+):(\d{2})$/);
    if (mmssMatch) return parseInt(mmssMatch[1], 10) * 60 + parseInt(mmssMatch[2], 10);
    const num = parseInt(s, 10);
    if (!isNaN(num) && num > 0) return num <= 10 ? num * 60 : num;
  }
  return 0;
}

/** Guided workout: one exercise (or superset) at a time, with a running clock. */
export default function WorkoutPlayer({
  dayName, steps, stepIndex, startedAt, doneIds, onStepChange, onExit, onFinish, renderItem,
}: Props) {
  const [now, setNow] = useState(() => Date.now());
  const [resting, setResting] = useState(false);
  const [restSeconds, setRestSeconds] = useState(0);

  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, []);

  const index = Math.min(Math.max(0, stepIndex), Math.max(0, steps.length - 1));
  const step = steps[index];
  const isLast = index === steps.length - 1;
  const next = steps[index + 1];
  const stepDone = (s: WorkoutStep<PortalItem>) => s.items.length > 0 && s.items.every((i) => doneIds.has(i.id));

  useEffect(() => {
    setResting(false);
    window.scrollTo({ top: 0 });
  }, [index]);

  const go = (i: number) => onStepChange(Math.min(Math.max(0, i), steps.length - 1));

  const goNext = useCallback(() => {
    if (isLast) return;
    const rest = parseRestSeconds(step);
    if (rest > 0 && !resting) {
      setRestSeconds(rest);
      setResting(true);
    } else {
      setResting(false);
      go(index + 1);
    }
  }, [index, isLast, step, resting]);
  const meta = step?.isSuperset ? getSupersetMeta(step.items.length) : null;
  const nextName = next
    ? next.items.map((i) => i.exercise_name || "Ejercicio").join(" + ") || "Notas"
    : null;

  return (
    <div className="min-h-screen pb-28" style={{ backgroundColor: "#F5F0EC" }}>
      <header
        className="sticky top-0 z-30 backdrop-blur-xl"
        style={{ backgroundColor: "rgba(245,240,236,0.94)", borderBottom: "1px solid #EDE8E3" }}
      >
        <div className="max-w-[420px] mx-auto px-4 py-3 flex items-center gap-2">
          <button
            type="button"
            onClick={onExit}
            aria-label="Ver plan completo"
            className="p-2 -ml-2 rounded-full transition active:scale-95"
            style={{ color: TEXT }}
          >
            <X className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="font-portal-mono text-[10px] uppercase font-medium" style={{ color: LABEL, letterSpacing: "0.18em" }}>
              Entrenando
            </p>
            <h1 className="font-portal-display text-[16px] font-bold truncate leading-tight" style={{ color: TEXT }}>
              {dayName}
            </h1>
          </div>
          <div
            className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #E3CBD0", color: ACCENT }}
            aria-label="Tiempo de entrenamiento"
          >
            <Timer className="h-3.5 w-3.5" />
            <span className="font-portal-mono text-[13px] font-bold tabular-nums" style={{ color: TEXT }}>
              {formatClock(elapsedSeconds(startedAt, now))}
            </span>
          </div>
        </div>
        <div className="max-w-[420px] mx-auto px-4 pb-2.5 flex gap-1">
          {steps.map((s, i) => (
            <button
              key={i}
              type="button"
              onClick={() => go(i)}
              aria-label={`Ir al paso ${i + 1}`}
              className="flex-1 rounded-full transition-all"
              style={{
                height: i === index ? 6 : 4,
                alignSelf: "center",
                backgroundColor: stepDone(s) ? DONE : i === index ? ACCENT : "#E2DAD3",
              }}
            />
          ))}
        </div>
      </header>

      {step && !resting && (
        <main key={index} className="max-w-[420px] mx-auto px-4 pt-4 space-y-3 animate-fade-in">
          <div className="flex items-end justify-between gap-3">
            <div className="min-w-0">
              <p className="font-portal-mono text-[10px] uppercase font-semibold" style={{ color: ACCENT, letterSpacing: "0.16em" }}>
                {step.blockName}
              </p>
              <p className="font-portal-display text-[20px] font-extrabold leading-tight mt-0.5" style={{ color: TEXT }}>
                Paso {index + 1} de {steps.length}
              </p>
            </div>
            {stepDone(step) && (
              <span
                className="shrink-0 px-2 py-1 rounded-full font-portal-mono text-[10px] font-bold uppercase"
                style={{ backgroundColor: "#E9F4EC", color: "#2F7D4A", letterSpacing: "0.06em" }}
              >
                ✓ Completo
              </span>
            )}
          </div>

          {step.notes.map((n) => (
            <div key={n.id}>{renderItem(n, false)}</div>
          ))}

          {meta && (
            <div>
              <div
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md font-portal-mono text-[10px] font-medium"
                style={{ backgroundColor: "#2C2420", color: "#FFFFFF", letterSpacing: "0.08em" }}
              >
                <span style={{ color: "#C97B6E" }}>⟳</span>
                <span>{meta.shortBadge}</span>
              </div>
              <p className="text-[11px] italic px-1 mt-1.5" style={{ color: "#6B5D54" }}>
                {meta.description}
              </p>
            </div>
          )}

          <div
            className={meta ? "rounded-2xl p-2.5 flex flex-col gap-2.5" : "flex flex-col gap-2.5"}
            style={meta ? { border: "2px dashed #D0B8D6", backgroundColor: "rgba(255,255,255,0.45)" } : undefined}
          >
            {step.items.map((it, idx) => (
              <div key={it.id}>{renderItem(it, !!meta && idx < step.items.length - 1)}</div>
            ))}
          </div>

          {nextName && (
            <p className="font-portal-sans text-[12px] pt-1" style={{ color: MUTED }}>
              <span className="font-portal-mono uppercase text-[10px] font-semibold mr-1.5" style={{ color: LABEL, letterSpacing: "0.1em" }}>
                Sigue:
              </span>
              {nextName}
            </p>
          )}
        </main>
      )}

      {resting && (
        <main className="max-w-[420px] mx-auto px-4 pt-8 animate-fade-in">
          <RestTimer
            seconds={restSeconds}
            onDone={() => { setResting(false); go(index + 1); }}
            onSkip={() => { setResting(false); go(index + 1); }}
            accent={ACCENT}
          />
          {nextName && (
            <p className="text-center font-portal-sans text-[13px] mt-2" style={{ color: MUTED }}>
              <span className="font-portal-mono uppercase text-[10px] font-semibold mr-1.5" style={{ color: LABEL, letterSpacing: "0.1em" }}>
                Sigue:
              </span>
              {nextName}
            </p>
          )}
        </main>
      )}

      <div className="fixed bottom-0 left-0 right-0 z-30" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
        <div className="max-w-[420px] mx-auto px-4 pb-4">
          <div
            className="rounded-2xl p-2 flex items-center gap-2 shadow-portal-footer"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE8E3" }}
          >
            <button
              type="button"
              onClick={() => go(index - 1)}
              disabled={index === 0}
              className="h-12 px-4 rounded-xl font-portal-sans text-[14px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-30 active:scale-[0.98] transition"
              style={{ color: TEXT, backgroundColor: "#F5F0EC" }}
            >
              <ArrowLeft className="h-4 w-4" /> Anterior
            </button>
            {isLast ? (
              <button
                type="button"
                onClick={onFinish}
                className="flex-1 h-12 rounded-xl font-portal-sans text-[14px] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                style={{ backgroundColor: DONE, color: "#FFFFFF" }}
              >
                <Flag className="h-4 w-4" /> Finalizar entrenamiento
              </button>
            ) : (
              <button
                type="button"
                onClick={goNext}
                className="flex-1 h-12 rounded-xl font-portal-sans text-[14px] font-bold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                style={{ backgroundColor: resting ? MUTED : ACCENT, color: "#FFFFFF" }}
              >
                {resting ? <>Saltar <SkipForward className="h-4 w-4" /></> : <>Siguiente <ArrowRight className="h-4 w-4" /></>}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
