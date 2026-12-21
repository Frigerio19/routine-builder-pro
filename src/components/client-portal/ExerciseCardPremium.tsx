import { useState } from "react";
import { Play, Check, History, Trophy } from "lucide-react";
import { ColumnKey } from "@/types";
import { PortalItem } from "./ExerciseCard";
import { cn } from "@/lib/utils";
import SetLogTable from "./SetLogTable";
import ExerciseHistoryDrawer from "./ExerciseHistoryDrawer";
import { SetLogBest, SetLogLast, SetLogToday, isPersonalRecord } from "@/lib/setLogs";



interface Props {
  item: PortalItem;
  numberLabel?: string;
  visibleCols: ColumnKey[];
  onPlay: (url: string, title: string) => void;
  done: boolean;
  onToggleDone: () => void;
  /** Beta: per-set logging */
  setLoggingEnabled?: boolean;
  portalToken?: string;
  todayLogs?: Map<number, SetLogToday>;
  lastLogs?: SetLogLast[];
  /** Best weight ever logged for this exercise before today. */
  bestLog?: SetLogBest;
  onSetLogged?: (itemId: string, setNumber: number, weight: number | null, reps: number | null) => void;
  /** Once the whole day is finished, set logs become read-only. */
  dayLocked?: boolean;
}



const COMPLETE = "#4CAF6E";
const COMPLETE_BG = "#F1F7F2";
const COMPLETE_BORDER = "#D4E5D6";
const ROW_BG = "#FAFAF9";
const ROW_BORDER = "#EDE8E3";
const TEXT = "#1A1410";
const TEXT_MUTED = "#7A6E68";
const LABEL = "#A89E98";

// Top row metadata: only numeric/short fields
const META_FIELDS: { key: ColumnKey; label: string }[] = [
  { key: "sets", label: "SETS" },
  { key: "reps", label: "REPS" },
  { key: "rest", label: "PAUSA" },
];

function getYoutubeThumb(url: string): string | null {
  try {
    const u = new URL(url);
    let id: string | null = null;
    if (u.hostname.includes("youtu.be")) id = u.pathname.slice(1);
    else if (u.searchParams.get("v")) id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/\/(embed|shorts)\/([^/?]+)/);
      if (m) id = m[2];
    }
    return id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null;
  } catch {
    return null;
  }
}

export default function ExerciseCardPremium({
  item,
  numberLabel,
  visibleCols,
  onPlay,
  done,
  onToggleDone,
  setLoggingEnabled,
  portalToken,
  todayLogs,
  lastLogs,
  bestLog,
  onSetLogged,
  dayLocked,
}: Props) {
  const [historyOpen, setHistoryOpen] = useState(false);

  // Personal record: today's top weight beats the best ever logged for this exercise.
  const todayTop = todayLogs
    ? Array.from(todayLogs.values()).reduce<number | null>(
        (m, s) => (s.weight_kg === null ? m : m === null ? s.weight_kg : Math.max(m, s.weight_kg)),
        null,
      )
    : null;
  const isPR = isPersonalRecord(todayTop, bestLog);
  const historyEnabled = !!(setLoggingEnabled && portalToken && item.item_type === "exercise");





  if (item.item_type === "text") {
    return (
      <div
        className="rounded-xl border p-3.5 text-sm font-portal-sans italic leading-relaxed whitespace-pre-line"
        style={{ backgroundColor: "#FFFCF5", borderColor: "#EDE6D5", color: TEXT_MUTED }}
      >
        {item.text_content}
      </div>
    );
  }

  const url = item.resolved_youtube_url || item.youtube_url || "";
  const hasVideo = !!url;
  const thumb = hasVideo ? getYoutubeThumb(url) : null;
  const notes = item.notes || "";

  return (
    <article
      className="rounded-xl border transition-all duration-200 relative"
      style={{
        backgroundColor: done ? COMPLETE_BG : ROW_BG,
        borderColor: done ? COMPLETE_BORDER : ROW_BORDER,
        opacity: done ? 0.65 : 1,
      }}
    >
      {done && (
        <span
          className="absolute top-2 right-2 px-1.5 py-0.5 rounded-md font-portal-mono text-[9px] font-bold uppercase tracking-wider z-10"
          style={{ backgroundColor: COMPLETE, color: "white", letterSpacing: "0.06em" }}
        >
          ✓ Hecho
        </span>
      )}
      <div className="flex items-start gap-3 p-3">
        {/* Check circle */}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            onToggleDone();
          }}
          aria-label={done ? "Desmarcar" : "Marcar como hecho"}
          className={cn(
            "shrink-0 mt-0.5 w-[26px] h-[26px] rounded-full flex items-center justify-center transition-all",
            done && "animate-check-pop"
          )}
          style={{
            backgroundColor: done ? COMPLETE : "transparent",
            border: done ? `2px solid ${COMPLETE}` : `2px solid #D4CEC9`,
          }}
        >
          {done && <Check className="h-3.5 w-3.5 text-white stroke-[3]" />}
        </button>

        {/* Main content */}
        <div className="flex-1 min-w-0">
          {/* Top row: number + name */}
          <div className="flex items-start gap-1.5 flex-wrap">
            {numberLabel && (
              <span
                className="shrink-0 font-portal-mono text-[11px] font-medium leading-[1.4]"
                style={{ color: LABEL }}
              >
                {numberLabel}.
              </span>
            )}
            <h3
              className={cn(
                "flex-1 min-w-0 font-portal-display text-[16px] font-semibold leading-snug",
                done && "line-through"
              )}
              style={{ color: done ? LABEL : TEXT }}
            >
              {item.exercise_name || "Ejercicio"}
            </h3>
            {isPR && (
              <span
                className="font-portal-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded shrink-0 inline-flex items-center gap-0.5"
                style={{ backgroundColor: "#FBEFC9", color: "#9A6A14", letterSpacing: "0.07em" }}
                title="Récord personal: superaste tu mejor peso"
              >
                <Trophy className="h-2.5 w-2.5" /> PR
              </span>
            )}
          </div>

          {/* Historial button — explicit, easy to tap */}
          {historyEnabled && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); setHistoryOpen(true); }}
              className="mt-1.5 inline-flex items-center gap-1 px-2 py-1 rounded-md active:scale-95 transition-transform"
              style={{
                backgroundColor: "#FFFFFF",
                border: "1px solid #E8D8DC",
                color: "#B5838D",
              }}
              aria-label="Ver historial de cargas"
            >
              <History className="h-3 w-3" />
              <span className="font-portal-mono text-[10px] font-bold uppercase" style={{ letterSpacing: "0.07em" }}>
                Historial
              </span>
            </button>
          )}




          {/* Metadata row: SETS / REPS / PAUSA — flexible widths so numbers fit */}
          <div className="mt-2.5 flex items-start gap-3">
            {META_FIELDS.map((f) => {
              const raw = (item as any)[f.key] as string | undefined;
              const value = raw && raw.trim() ? raw : "—";
              const isReps = f.key === "reps";
              return (
                <div key={f.key} className={cn("min-w-0", isReps ? "flex-[2]" : "flex-1")}>
                  <p
                    className="font-portal-mono text-[9px] uppercase font-medium"
                    style={{ color: LABEL, letterSpacing: "0.07em" }}
                  >
                    {f.label}
                  </p>
                  <p
                    className={cn(
                      "mt-0.5 font-portal-mono text-[13px] font-bold",
                      isReps ? "whitespace-normal leading-tight" : "truncate"
                    )}
                    style={{
                      color: done ? LABEL : value === "—" ? LABEL : TEXT,
                      ...(isReps ? { overflowWrap: "anywhere", wordBreak: "break-word" } : {}),
                    }}
                    title={value}
                  >
                    {value}
                  </p>
                </div>
              );
            })}
          </div>

          {/* Intensidad — full width line below grid */}
          {item.rpe && item.rpe.trim() && (
            <p
              className="mt-2 font-portal-sans text-[12px]"
              style={{ color: done ? LABEL : TEXT_MUTED }}
            >
              <span
                className="font-portal-mono uppercase font-semibold mr-1.5"
                style={{ color: LABEL, fontSize: "10px", letterSpacing: "0.07em" }}
              >
                INTENSIDAD:
              </span>
              <span style={{ color: done ? LABEL : TEXT, fontWeight: 600 }}>{item.rpe}</span>
            </p>
          )}

          {/* Exercise note — full width below */}
          {notes && (
            <div
              className="mt-2 px-2.5 py-1.5 font-portal-sans italic text-[12px]"
              style={{
                backgroundColor: "rgba(0,0,0,0.03)",
                borderRadius: "6px",
                color: TEXT_MUTED,
              }}
            >
              <span
                className="not-italic font-portal-mono uppercase font-semibold mr-1.5"
                style={{ color: LABEL, fontSize: "10px", letterSpacing: "0.07em" }}
              >
                NOTAS:
              </span>
              {notes}
            </div>
          )}
        </div>

        {/* Right thumbnail 56x56 */}
        {hasVideo && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onPlay(url, item.exercise_name || "");
            }}
            aria-label="Ver video"
            className="relative shrink-0 self-center overflow-hidden transition active:scale-95"
            style={{
              width: "56px",
              height: "56px",
              borderRadius: "8px",
              backgroundColor: "#1A1410",
            }}
          >
            {thumb && (
              <img
                src={thumb}
                alt={item.exercise_name || ""}
                className={cn(
                  "absolute inset-0 w-full h-full object-cover",
                  done && "grayscale opacity-60"
                )}
                loading="lazy"
              />
            )}
            <div
              className="absolute inset-0 flex items-center justify-center"
              style={{ backgroundColor: "rgba(0,0,0,0.28)" }}
            >
              <Play className="h-4 w-4 text-white ml-0.5" fill="white" />
            </div>
          </button>
        )}
      </div>

      {/* Set logging (beta) — full width below the main row */}
      {setLoggingEnabled && portalToken && item.item_type === "exercise" && (
        <div className="px-3 pb-3 -mt-1">
          <SetLogTable
            itemId={item.id}
            prescribedSets={(item as any).sets}
            prescribedReps={(item as any).reps}
            token={portalToken}
            todayMap={todayLogs}
            lastList={lastLogs}
            best={bestLog}
            exerciseName={item.exercise_name || "Ejercicio"}
            onSetLogged={onSetLogged ?? (() => {})}
            onAllSetsDone={() => {
              if (!done) onToggleDone();
            }}
            readOnly={!!dayLocked}
          />
        </div>
      )}

      {historyEnabled && portalToken && (
        <ExerciseHistoryDrawer
          open={historyOpen}
          onOpenChange={setHistoryOpen}
          token={portalToken}
          itemId={item.id}
          exerciseName={item.exercise_name || "Ejercicio"}
        />
      )}
    </article>
  );
}


