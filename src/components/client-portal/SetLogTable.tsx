import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronDown, ChevronUp, History, Loader2, Copy, Trophy } from "lucide-react";
import { toast } from "sonner";
import {
  SetLogBest,
  SetLogLast,
  SetLogToday,
  isPersonalRecord,
  logSetByToken,
  parseSetsCount,
  isSetComplete,
} from "@/lib/setLogs";
import { haptic } from "@/lib/haptics";

const ROW_BG = "#FAFAF9";
const ROW_BORDER = "#EDE8E3";
const ACCENT = "#B5838D";
const COMPLETE = "#4CAF6E";
const TEXT = "#1A1410";
const TEXT_MUTED = "#7A6E68";
const LABEL = "#A89E98";
const GOLD = "#9A6A14";
const GOLD_BG = "#FBEFC9";

interface Props {
  itemId: string;
  prescribedSets: string | undefined;
  prescribedReps: string | undefined;
  token: string;
  todayMap: Map<number, SetLogToday> | undefined;
  lastList: SetLogLast[] | undefined;
  /** Best weight ever logged for this exercise before today. */
  best?: SetLogBest;
  exerciseName?: string;
  onSetLogged: (itemId: string, setNumber: number, weight: number | null, reps: number | null) => void;
  /** Last fully completed set (>=) auto-checks the exercise as done. */
  onAllSetsDone?: () => void;
  /** Whether the parent ejercicio is done (read-only mode). */
  readOnly?: boolean;
}

function trimNum(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

function fmtSet(weight: number | null, reps: number | null) {
  if (weight === null && reps === null) return "—";
  if (weight === null) return `${reps} reps`;
  const w = trimNum(weight);
  return reps !== null ? `${w} × ${reps}` : `${w} kg`;
}

export default function SetLogTable({
  itemId,
  prescribedSets,
  prescribedReps,
  token,
  todayMap,
  lastList,
  best,
  exerciseName,
  onSetLogged,
  onAllSetsDone,
  readOnly,
}: Props) {
  const targetCount = useMemo(() => parseSetsCount(prescribedSets) || 3, [prescribedSets]);
  const [open, setOpen] = useState(() => (todayMap && todayMap.size > 0) || false);

  // Local input buffers (so we can type freely; commit on blur)
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [saveStatus, setSaveStatus] = useState<"idle" | "saving" | "saved">("idle");
  const savedTimer = useRef<number | null>(null);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    // Auto-open when client starts logging
    if (todayMap && todayMap.size > 0) setOpen(true);
  }, [todayMap]);

  const rows = Array.from({ length: targetCount }, (_, i) => i + 1);
  const hasLast = !!(lastList && lastList.length > 0);
  // A set counts as completed once its reps are written; the weight is optional (bodyweight).
  const completed = rows.filter((n) => isSetComplete(todayMap?.get(n))).length;

  // Auto-mark exercise as done when ALL sets have their reps.
  useEffect(() => {
    if (completed === targetCount && targetCount > 0 && !readOnly) {
      onAllSetsDone?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [completed, targetCount]);

  /** Highest weight logged today in the other sets. */
  const todayTopExcept = (setNumber: number) => {
    let top: number | null = null;
    todayMap?.forEach((t, n) => {
      if (n !== setNumber && t.weight_kg !== null) top = top === null ? t.weight_kg : Math.max(top, t.weight_kg);
    });
    return top as number | null;
  };

  /** Save one set; on failure, put the previous values back and tell the client. */
  const save = async (setNumber: number, weight: number | null, reps: number | null) => {
    const existing = todayMap?.get(setNumber);
    const prevWeight = existing?.weight_kg ?? null;
    const prevReps = existing?.reps ?? null;
    const otherTop = todayTopExcept(setNumber);

    onSetLogged(itemId, setNumber, weight, reps);
    haptic("light");
    setSaveStatus("saving");
    if (savedTimer.current) window.clearTimeout(savedTimer.current);
    const res = await logSetByToken(token, itemId, setNumber, weight, reps);
    if (res.error || !res.ok) {
      console.warn("Set log failed:", res.error);
      onSetLogged(itemId, setNumber, prevWeight, prevReps);
      setSaveStatus("idle");
      toast.error("No se pudo guardar la serie", {
        description: "Revisá tu conexión y volvé a anotarla.",
      });
      return;
    }
    setSaveStatus("saved");
    savedTimer.current = window.setTimeout(() => setSaveStatus("idle"), 1600);

    // Celebrate once per new top weight that beats the earlier best.
    const beatsToday = otherTop === null || (weight !== null && weight > otherTop);
    const beatsOwnPrev = prevWeight === null || (weight !== null && weight > prevWeight);
    if (weight !== null && best?.weight_kg != null && isPersonalRecord(weight, best) && beatsToday && beatsOwnPrev) {
      haptic("success");
      toast.success("¡Nuevo récord personal!", {
        description: `${exerciseName ? exerciseName + " · " : ""}${trimNum(weight)} kg (+${trimNum(weight - best.weight_kg)} kg)`,
      });
    }
  };

  const commit = async (setNumber: number, field: "weight" | "reps", raw: string) => {
    const existing = todayMap?.get(setNumber);
    const parsed = raw.trim() === "" ? null : Number(raw.replace(",", "."));
    const value = parsed !== null && !isNaN(parsed) ? parsed : null;
    const weight = field === "weight" ? value : existing?.weight_kg ?? null;
    const reps =
      field === "reps" ? (value !== null ? Math.round(value) : null) : existing?.reps ?? null;

    // Skip network if nothing actually changed
    const sameWeight = (existing?.weight_kg ?? null) === weight;
    const sameReps = (existing?.reps ?? null) === reps;
    if (sameWeight && sameReps) return;
    await save(setNumber, weight, reps);
  };

  const draftKey = (setNumber: number, field: "weight" | "reps") => `${setNumber}-${field}`;

  const getValue = (setNumber: number, field: "weight" | "reps") => {
    const k = draftKey(setNumber, field);
    if (k in drafts) return drafts[k];
    const t = todayMap?.get(setNumber);
    if (!t) return "";
    if (field === "weight") return t.weight_kg !== null ? trimNum(t.weight_kg) : "";
    return t.reps !== null ? String(t.reps) : "";
  };

  const lastFor = (setNumber: number) => lastList?.find((l) => l.set_number === setNumber);

  /** Suggested values for an empty cell: today's previous filled set first, else last session's same-numbered set. */
  const getSuggestion = (setNumber: number): { weight: number | null; reps: number | null } => {
    for (let i = setNumber - 1; i >= 1; i--) {
      const prev = todayMap?.get(i);
      if (prev && (prev.weight_kg !== null || prev.reps !== null)) {
        return { weight: prev.weight_kg, reps: prev.reps };
      }
    }
    const last = lastFor(setNumber);
    if (last) return { weight: last.weight_kg, reps: last.reps };
    const lastAny = lastList?.[lastList.length - 1];
    return { weight: lastAny?.weight_kg ?? null, reps: lastAny?.reps ?? null };
  };

  /** Apply suggestion to an empty row in one tap. */
  const applySuggestion = async (setNumber: number) => {
    const s = getSuggestion(setNumber);
    if (s.weight === null && s.reps === null) return;
    const existing = todayMap?.get(setNumber);
    await save(setNumber, existing?.weight_kg ?? s.weight, existing?.reps ?? s.reps);
  };

  /** Enter jumps to the next field: peso → reps → peso of the next set. */
  const focusNext = (setNumber: number, field: "weight" | "reps") => {
    const next = field === "weight" ? `${setNumber}-reps` : `${setNumber + 1}-weight`;
    const el = rootRef.current?.querySelector<HTMLInputElement>(`input[data-cell="${next}"]`);
    if (el) el.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  };

  const progressPct = targetCount > 0 ? Math.round((completed / targetCount) * 100) : 0;
  const gridCols = hasLast
    ? "grid grid-cols-[20px_62px_1fr_1fr_26px] gap-2"
    : "grid grid-cols-[20px_1fr_1fr_26px] gap-2";
  const headStyle = { color: LABEL, letterSpacing: "0.07em" };
  const headClass = "font-portal-mono text-[9px] uppercase font-medium";

  const renderInput = (n: number, field: "weight" | "reps", placeholder: string, fullyDone: boolean, record: boolean) => (
    <input
      type="text"
      inputMode={field === "weight" ? "decimal" : "numeric"}
      enterKeyHint="next"
      data-cell={`${n}-${field}`}
      aria-label={`${field === "weight" ? "Peso" : "Repeticiones"} del set ${n}`}
      placeholder={placeholder}
      disabled={readOnly}
      value={getValue(n, field)}
      onFocus={(e) => e.target.select()}
      onChange={(e) => setDrafts((d) => ({ ...d, [draftKey(n, field)]: e.target.value }))}
      onKeyDown={(e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          focusNext(n, field);
        }
      }}
      onBlur={(e) => {
        const k = draftKey(n, field);
        commit(n, field, e.target.value);
        setDrafts((d) => {
          const nx = { ...d };
          delete nx[k];
          return nx;
        });
      }}
      // 16px keeps iPhone from zooming the page when the field is focused.
      className="w-full min-w-0 h-9 rounded-md px-2 font-portal-mono text-[16px] font-semibold bg-white outline-none placeholder:font-normal placeholder:text-[#C9C1BB] focus:ring-2 focus:ring-[#E8D8DC] disabled:opacity-70"
      style={{
        color: TEXT,
        border: `1px solid ${record ? "#EBD79A" : fullyDone ? "#D4E5D6" : "#E0DAD4"}`,
      }}
    />
  );

  return (
    <div
      ref={rootRef}
      className="mt-2.5 rounded-lg overflow-hidden"
      style={{ border: `1px solid ${ROW_BORDER}`, backgroundColor: "#FFFFFF" }}
    >
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between px-3 py-2.5 transition-colors active:opacity-80"
        style={{ backgroundColor: completed > 0 ? "#EFE1E4" : "#F2EAEC" }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <span
            className="font-portal-mono text-[10px] font-semibold uppercase"
            style={{ color: ACCENT, letterSpacing: "0.07em" }}
          >
            {completed > 0 || readOnly ? "Mis sets de hoy" : "Anotar mis cargas"}
          </span>
          {completed > 0 && (
            <span
              className="font-portal-mono text-[10px] font-bold px-1.5 py-0.5 rounded"
              style={{ backgroundColor: ACCENT, color: "#FFFFFF" }}
            >
              {completed}/{targetCount}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          {saveStatus === "saving" && (
            <span
              className="font-portal-mono text-[9px] uppercase font-semibold inline-flex items-center gap-1"
              style={{ color: TEXT_MUTED, letterSpacing: "0.07em" }}
            >
              <Loader2 className="h-2.5 w-2.5 animate-spin" /> Guardando
            </span>
          )}
          {saveStatus === "saved" && (
            <span
              className="font-portal-mono text-[9px] uppercase font-semibold inline-flex items-center gap-1 transition-opacity"
              style={{ color: COMPLETE, letterSpacing: "0.07em" }}
            >
              <Check className="h-2.5 w-2.5" strokeWidth={3} /> Guardado
            </span>
          )}
          {saveStatus === "idle" && !open && best?.weight_kg != null && (
            <span
              className="font-portal-mono text-[9px] uppercase font-semibold inline-flex items-center gap-1"
              style={{ color: TEXT_MUTED, letterSpacing: "0.07em" }}
            >
              <Trophy className="h-2.5 w-2.5" style={{ color: "#D4A24C" }} /> Mejor {trimNum(best.weight_kg)} kg
            </span>
          )}
          {open ? <ChevronUp className="h-3.5 w-3.5" style={{ color: ACCENT }} /> : <ChevronDown className="h-3.5 w-3.5" style={{ color: ACCENT }} />}
        </div>
      </button>

      {/* Thin progress bar under header */}
      {targetCount > 0 && (
        <div className="h-[3px] w-full" style={{ backgroundColor: "#F2EAEC" }}>
          <div
            className="h-full transition-all duration-300"
            style={{ width: `${progressPct}%`, backgroundColor: completed === targetCount ? COMPLETE : ACCENT }}
          />
        </div>
      )}

      {open && (
        <div className="px-2.5 pb-2.5">
          {/* Header row */}
          <div className={`${gridCols} px-1 pt-2 pb-1.5`}>
            <span className={headClass} style={headStyle}>SET</span>
            {hasLast && <span className={headClass} style={headStyle}>ANTERIOR</span>}
            <span className={headClass} style={headStyle}>PESO (kg)</span>
            <span className={headClass} style={headStyle}>REPS</span>
            <span />
          </div>

          <div className="space-y-1">
            {rows.map((n) => {
              const t = todayMap?.get(n);
              const filled = !!(t && (t.weight_kg !== null || t.reps !== null));
              const fullyDone = isSetComplete(t);
              const record = fullyDone && isPersonalRecord(t?.weight_kg ?? null, best);
              const sugg = getSuggestion(n);
              const last = lastFor(n);
              const wPlaceholder = sugg.weight !== null ? trimNum(sugg.weight) : "—";
              const rPlaceholder = sugg.reps !== null ? String(sugg.reps) : (prescribedReps || "—");
              const canQuickFill = !readOnly && !filled && (sugg.weight !== null || sugg.reps !== null);
              return (
                <div
                  key={n}
                  className={`${gridCols} items-center px-1 py-1 rounded-md transition-colors`}
                  style={{ backgroundColor: record ? "#FDF8E7" : fullyDone ? "#F1F7F2" : filled ? "#FBF5F0" : ROW_BG }}
                >
                  <span
                    className="font-portal-mono text-[12px] font-bold"
                    style={{ color: record ? GOLD : fullyDone ? COMPLETE : filled ? ACCENT : TEXT_MUTED }}
                  >
                    {n}
                  </span>
                  {hasLast && (
                    <span className="font-portal-mono text-[11px] truncate" style={{ color: TEXT_MUTED }}>
                      {last ? fmtSet(last.weight_kg, last.reps) : "—"}
                    </span>
                  )}
                  {renderInput(n, "weight", wPlaceholder, fullyDone, record)}
                  {renderInput(n, "reps", rPlaceholder, fullyDone, record)}
                  {record ? (
                    <span
                      className="h-6 w-6 rounded-md flex items-center justify-center"
                      style={{ backgroundColor: GOLD_BG }}
                      title="Récord personal"
                      aria-label="Récord personal"
                    >
                      <Trophy className="h-3 w-3" style={{ color: GOLD }} />
                    </span>
                  ) : fullyDone ? (
                    <Check className="h-4 w-4 justify-self-center" style={{ color: COMPLETE }} strokeWidth={3} />
                  ) : canQuickFill ? (
                    <button
                      type="button"
                      onClick={() => applySuggestion(n)}
                      className="h-7 w-7 -ml-0.5 rounded-md flex items-center justify-center active:scale-90 transition-transform"
                      style={{ backgroundColor: "#FFFFFF", border: `1px solid ${ROW_BORDER}` }}
                      title={`Repetir ${fmtSet(sugg.weight, sugg.reps)}`}
                      aria-label={`Repetir carga sugerida en el set ${n}`}
                    >
                      <Copy className="h-3 w-3" style={{ color: ACCENT }} />
                    </button>
                  ) : (
                    <span />
                  )}
                </div>
              );
            })}
          </div>

          {!readOnly && (
            <p className="mt-2 px-1 font-portal-sans text-[10px] leading-snug" style={{ color: LABEL }}>
              ¿Sin carga? Dejá el peso vacío y anotá solo las repeticiones.
            </p>
          )}

          {/* Hint line */}
          {hasLast && !readOnly && (
            <p className="mt-2 px-1 font-portal-sans text-[10px] leading-snug" style={{ color: LABEL }}>
              <History className="h-2.5 w-2.5 inline -mt-0.5 mr-1" style={{ color: "#B57E6E" }} />
              "Anterior" es lo que hiciste la última vez. Tocá{" "}
              <Copy className="h-2.5 w-2.5 inline -mt-0.5" /> para repetirlo.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
