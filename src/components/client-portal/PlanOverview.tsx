import { Check, Play, Timer } from "lucide-react";
import { getItemNumbering, WorkoutItem } from "@/types";
import { PortalItem } from "./ExerciseCard";

export interface OverviewBlock {
  id: string;
  name: string;
  items: PortalItem[];
}

export interface OverviewDay {
  day: { id: string; name: string; notes?: string } | null;
  blocks: OverviewBlock[];
}

interface Props {
  days: OverviewDay[];
  completedDayIds: Set<string>;
  /** Day with a workout already running, if any. */
  inProgressIndex: number | null;
  /** First day still to do this week: its button is the highlighted one. */
  nextIndex: number;
  onStart: (dayIndex: number) => void;
  onPlay: (url: string, title: string) => void;
}

const ACCENT = "#B5838D";
const TEXT = "#1A1410";
const MUTED = "#7A6E68";
const LABEL = "#A89E98";
const DONE = "#4CAF6E";

/** Quick look at the whole plan: every day with its exercises, sets and reps. */
export default function PlanOverview({ days, completedDayIds, inProgressIndex, nextIndex, onStart, onPlay }: Props) {
  return (
    <div className="space-y-4">
      {days.map((d, di) => {
        const name = d.day?.name || (days.length > 1 ? `Día ${di + 1}` : "Entrenamiento");
        const completed = d.day ? completedDayIds.has(d.day.id) : false;
        const inProgress = inProgressIndex === di;
        const exerciseCount = d.blocks.reduce(
          (n, b) => n + b.items.filter((i) => i.item_type === "exercise").length,
          0,
        );
        const highlighted = inProgress || (inProgressIndex === null && di === nextIndex);
        const label = inProgress
          ? "Continuar entrenamiento"
          : completed
            ? "Repetir entrenamiento"
            : "Empezar entrenamiento";
        return (
          <section
            key={d.day?.id ?? di}
            aria-label={name}
            className="rounded-2xl overflow-hidden shadow-portal-card"
            style={{ backgroundColor: "#FFFFFF", border: `1px solid ${highlighted ? "#E3CBD0" : "#EDE8E3"}` }}
          >
            <div className="px-4 pt-4 pb-3 flex items-start gap-3" style={{ backgroundColor: highlighted ? "#FBF4F5" : "#FAF7F4" }}>
              <div className="flex-1 min-w-0">
                <h2 className="font-portal-display text-[22px] font-extrabold leading-tight" style={{ color: TEXT }}>
                  {name}
                </h2>
                <p className="font-portal-sans text-[12px] mt-0.5" style={{ color: MUTED }}>
                  {exerciseCount} {exerciseCount === 1 ? "ejercicio" : "ejercicios"}
                </p>
                {d.day?.notes && (
                  <p className="font-portal-sans text-[12px] mt-1.5 leading-snug" style={{ color: MUTED }}>
                    {d.day.notes}
                  </p>
                )}
              </div>
              {inProgress ? (
                <span
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full font-portal-mono text-[10px] font-bold uppercase"
                  style={{ backgroundColor: ACCENT, color: "#FFFFFF", letterSpacing: "0.06em" }}
                >
                  <Timer className="h-3 w-3" /> En curso
                </span>
              ) : completed ? (
                <span
                  className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-full font-portal-mono text-[10px] font-bold uppercase"
                  style={{ backgroundColor: "#E9F4EC", color: "#2F7D4A", letterSpacing: "0.06em" }}
                >
                  <Check className="h-3 w-3" strokeWidth={3} /> Hecho
                </span>
              ) : null}
            </div>

            <div className="px-4 py-3 space-y-3">
              {d.blocks.map((block) => {
                const numbering = getItemNumbering(block.items as any as WorkoutItem[]);
                return (
                  <div key={block.id}>
                    <p
                      className="font-portal-mono text-[10px] uppercase font-semibold mb-1"
                      style={{ color: ACCENT, letterSpacing: "0.16em" }}
                    >
                      {block.name}
                    </p>
                    <ul>
                      {block.items.map((it) => {
                        if (it.item_type === "text") {
                          return it.text_content ? (
                            <li
                              key={it.id}
                              className="py-1.5 font-portal-sans text-[12px] italic leading-snug whitespace-pre-line"
                              style={{ color: MUTED }}
                            >
                              {it.text_content}
                            </li>
                          ) : null;
                        }
                        const url = it.resolved_youtube_url || it.youtube_url || "";
                        const dose = [it.sets?.trim(), it.reps?.trim()].filter(Boolean).join(" × ");
                        return (
                          <li
                            key={it.id}
                            className="flex items-center gap-2 py-1.5"
                            style={{ borderTop: "1px solid #F3EEE9" }}
                          >
                            <span
                              className="shrink-0 w-6 font-portal-mono text-[11px] font-medium"
                              style={{ color: LABEL }}
                            >
                              {numbering.get(it.id)}
                            </span>
                            <span
                              className="flex-1 min-w-0 font-portal-sans text-[14px] font-medium leading-snug"
                              style={{ color: TEXT }}
                            >
                              {it.exercise_name || "Ejercicio"}
                            </span>
                            {dose && (
                              <span
                                className="shrink-0 max-w-[40%] text-right font-portal-mono text-[12px] font-semibold"
                                style={{ color: TEXT, overflowWrap: "anywhere" }}
                              >
                                {dose}
                              </span>
                            )}
                            {url && (
                              <button
                                type="button"
                                onClick={() => onPlay(url, it.exercise_name || "")}
                                aria-label={`Ver video de ${it.exercise_name || "ejercicio"}`}
                                className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center active:scale-95 transition"
                                style={{ backgroundColor: "#F3ECEE", color: ACCENT }}
                              >
                                <Play className="h-3 w-3 ml-0.5" fill="currentColor" />
                              </button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
              {d.blocks.length === 0 && (
                <p className="font-portal-sans text-sm py-4 text-center" style={{ color: MUTED }}>
                  Sin ejercicios cargados.
                </p>
              )}
            </div>

            {exerciseCount > 0 && (
              <div className="px-4 pb-4">
                <button
                  type="button"
                  onClick={() => onStart(di)}
                  className="w-full h-12 rounded-xl font-portal-sans text-[14px] font-semibold inline-flex items-center justify-center gap-2 active:scale-[0.98] transition"
                  style={
                    highlighted
                      ? { backgroundColor: ACCENT, color: "#FFFFFF" }
                      : { backgroundColor: "#FFFFFF", color: completed ? DONE : ACCENT, border: `1.5px solid ${completed ? "#CFE5D5" : "#E3CBD0"}` }
                  }
                >
                  <Play className="h-4 w-4" fill="currentColor" />
                  {label}
                </button>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}
