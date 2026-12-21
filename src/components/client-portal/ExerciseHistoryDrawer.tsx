import { useEffect, useMemo, useState } from "react";
import { Drawer, DrawerContent, DrawerHeader, DrawerTitle } from "@/components/ui/drawer";
import { Loader2, TrendingUp, TrendingDown, Minus, History, Trophy, ChevronDown, Calendar } from "lucide-react";
import {
  ExerciseHistoryResponse,
  ExerciseHistorySession,
  getExerciseHistoryByToken,
} from "@/lib/setLogs";

const ACCENT = "#B5838D";
const ACCENT_SOFT = "#EFE1E4";
const TEXT = "#1A1410";
const TEXT_MUTED = "#7A6E68";
const LABEL = "#A89E98";
const BORDER = "#EDE8E3";
const UP = "#4CAF6E";
const DOWN = "#C9926F";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  token: string;
  itemId: string;
  exerciseName: string;
}

function trimNum(n: number) {
  return Number.isInteger(n) ? String(n) : n.toFixed(1).replace(/\.0$/, "");
}

function fmtDateLong(iso: string) {
  try {
    const d = new Date(iso + "T00:00:00");
    return d.toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" });
  } catch {
    return iso;
  }
}

function relative(iso: string) {
  try {
    const d = new Date(iso + "T00:00:00").getTime();
    const days = Math.floor((Date.now() - d) / 86400000);
    if (days <= 0) return "hoy";
    if (days === 1) return "ayer";
    if (days < 7) return `hace ${days} d`;
    if (days < 30) return `hace ${Math.floor(days / 7)} sem`;
    return `hace ${Math.floor(days / 30)} mes`;
  } catch {
    return "";
  }
}

export default function ExerciseHistoryDrawer({ open, onOpenChange, token, itemId, exerciseName }: Props) {
  const [loading, setLoading] = useState(false);
  const [data, setData] = useState<ExerciseHistoryResponse | null>(null);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!open) return;
    setLoading(true);
    setData(null);
    setExpanded(new Set());
    getExerciseHistoryByToken(token, itemId, 30).then((r) => {
      setData(r);
      // expand the most recent session by default
      if (r?.sessions?.[0]?.date) setExpanded(new Set([r.sessions[0].date]));
      setLoading(false);
    });
  }, [open, token, itemId]);

  const sessions = data?.sessions ?? [];
  const allTimeTop = useMemo(
    () =>
      sessions.reduce<number | null>((m, s) => {
        if (s.top_weight === null) return m;
        return m === null ? s.top_weight : Math.max(m, s.top_weight);
      }, null),
    [sessions],
  );

  const toggle = (date: string) =>
    setExpanded((prev) => {
      const n = new Set(prev);
      n.has(date) ? n.delete(date) : n.add(date);
      return n;
    });

  return (
    <Drawer open={open} onOpenChange={onOpenChange}>
      <DrawerContent className="max-h-[90vh]">
        <DrawerHeader className="pb-2">
          <div className="flex items-center gap-2">
            <History className="h-4 w-4" style={{ color: ACCENT }} />
            <DrawerTitle
              className="font-portal-display text-base font-semibold text-left capitalize"
              style={{ color: TEXT }}
            >
              {exerciseName}
            </DrawerTitle>
          </div>
          <div className="flex items-center gap-3 mt-1 flex-wrap">
            <p className="font-portal-sans text-[11px]" style={{ color: TEXT_MUTED }}>
              <Calendar className="h-3 w-3 inline -mt-0.5 mr-1" style={{ color: LABEL }} />
              {sessions.length} {sessions.length === 1 ? "sesión" : "sesiones"}
            </p>
            {allTimeTop !== null && (
              <p className="font-portal-sans text-[11px]" style={{ color: TEXT_MUTED }}>
                <Trophy className="h-3 w-3 inline -mt-0.5 mr-1" style={{ color: "#D4A24C" }} />
                Mejor:{" "}
                <span className="font-portal-mono font-bold" style={{ color: TEXT }}>
                  {trimNum(allTimeTop)} kg
                </span>
              </p>
            )}
          </div>
        </DrawerHeader>

        <div className="px-4 pb-6 overflow-y-auto">
          {loading && (
            <div className="flex justify-center py-10">
              <Loader2 className="h-5 w-5 animate-spin" style={{ color: ACCENT }} />
            </div>
          )}

          {!loading && sessions.length === 0 && (
            <div className="text-center py-12">
              <p className="font-portal-sans text-sm" style={{ color: TEXT_MUTED }}>
                Todavía no cargaste series de este ejercicio.
              </p>
              <p className="font-portal-sans text-xs mt-1" style={{ color: LABEL }}>
                Cuando registres peso y reps, vas a ver acá tu evolución.
              </p>
            </div>
          )}

          {!loading && sessions.length > 0 && (
            <div className="space-y-2">
              {sessions.map((s, i) => {
                const prev = sessions[i + 1];
                const isOpen = expanded.has(s.date);
                const isPR = allTimeTop !== null && s.top_weight === allTimeTop && i === 0;
                return (
                  <DateRow
                    key={s.date}
                    session={s}
                    previous={prev}
                    isOpen={isOpen}
                    isPR={isPR}
                    onToggle={() => toggle(s.date)}
                  />
                );
              })}
            </div>
          )}
        </div>
      </DrawerContent>
    </Drawer>
  );
}

function DateRow({
  session,
  previous,
  isOpen,
  isPR,
  onToggle,
}: {
  session: ExerciseHistorySession;
  previous?: ExerciseHistorySession;
  isOpen: boolean;
  isPR: boolean;
  onToggle: () => void;
}) {
  const delta =
    session.top_weight !== null && previous?.top_weight !== undefined && previous?.top_weight !== null
      ? session.top_weight - previous.top_weight
      : null;

  const filledSets = session.sets.filter(
    (s) => s.weight_kg !== null || s.reps !== null,
  );

  return (
    <div
      className="rounded-xl border overflow-hidden transition-all"
      style={{ borderColor: isOpen ? ACCENT_SOFT : BORDER, backgroundColor: "#FFFFFF" }}
    >
      <button
        type="button"
        onClick={onToggle}
        className="w-full px-3 py-3 flex items-center gap-3 text-left active:opacity-80"
        style={{ backgroundColor: isOpen ? "#FAF6F7" : "#FFFFFF" }}
      >
        <div
          className="h-9 w-9 rounded-lg flex flex-col items-center justify-center shrink-0"
          style={{ backgroundColor: ACCENT_SOFT }}
        >
          <span className="font-portal-mono text-[9px] uppercase font-bold leading-none" style={{ color: ACCENT }}>
            {new Date(session.date + "T00:00:00").toLocaleDateString("es-AR", { month: "short" }).replace(".", "")}
          </span>
          <span className="font-portal-display text-[14px] font-bold leading-none mt-0.5" style={{ color: TEXT }}>
            {new Date(session.date + "T00:00:00").getDate()}
          </span>
        </div>

        <div className="flex-1 min-w-0">
          <p className="font-portal-display text-[13px] font-semibold first-letter:uppercase truncate" style={{ color: TEXT }}>
            {fmtDateLong(session.date)}
          </p>
          <div className="flex items-center flex-wrap gap-x-2 mt-0.5 [&>span]:whitespace-nowrap">
            <span className="font-portal-mono text-[10px]" style={{ color: LABEL }}>
              {relative(session.date)}
            </span>
            <span className="font-portal-mono text-[10px]" style={{ color: TEXT_MUTED }}>
              · {filledSets.length} {filledSets.length === 1 ? "serie" : "series"}
            </span>
            {session.top_weight !== null && (
              <span className="font-portal-mono text-[10px] font-bold" style={{ color: TEXT }}>
                · top {trimNum(session.top_weight)}kg
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isPR && (
            <span
              className="font-portal-mono text-[9px] font-bold uppercase px-1.5 py-0.5 rounded"
              style={{ backgroundColor: "#FBEFC9", color: "#9A6A14", letterSpacing: "0.07em" }}
              title="Récord personal"
            >
              <Trophy className="h-2.5 w-2.5 inline -mt-0.5 mr-0.5" /> PR
            </span>
          )}
          {delta !== null && delta !== 0 && (
            <span
              className="font-portal-mono text-[10px] font-bold inline-flex items-center gap-0.5"
              style={{ color: delta > 0 ? UP : DOWN }}
            >
              {delta > 0 ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
              {delta > 0 ? "+" : ""}
              {trimNum(delta)}kg
            </span>
          )}
          {delta === 0 && (
            <span className="font-portal-mono text-[10px] inline-flex items-center gap-0.5" style={{ color: LABEL }}>
              <Minus className="h-3 w-3" />
            </span>
          )}
          <ChevronDown
            className="h-4 w-4 transition-transform"
            style={{ color: ACCENT, transform: isOpen ? "rotate(180deg)" : "none" }}
          />
        </div>
      </button>

      {isOpen && (
        <div className="px-3 pb-3 pt-1" style={{ backgroundColor: "#FAF6F7" }}>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
            {session.sets.map((s) => (
              <div
                key={s.set_number}
                className="rounded-md px-2.5 py-2 flex items-center gap-2.5"
                style={{ backgroundColor: "#FFFFFF", border: `1px solid ${BORDER}` }}
              >
                <span
                  className="font-portal-mono text-[10px] font-bold uppercase px-1.5 py-0.5 rounded"
                  style={{ backgroundColor: ACCENT_SOFT, color: ACCENT, letterSpacing: "0.05em" }}
                >
                  Set {s.set_number}
                </span>
                <span className="font-portal-mono text-[13px] font-bold" style={{ color: TEXT }}>
                  {s.weight_kg !== null ? `${trimNum(s.weight_kg)} kg` : "—"}
                </span>
                {s.reps !== null && (
                  <span className="font-portal-mono text-[12px]" style={{ color: TEXT_MUTED }}>
                    × {s.reps}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
