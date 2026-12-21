import { useMemo, useState } from "react";
import { format, startOfWeek, addDays, addWeeks, isSameDay, isToday, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Check, Sparkles, ChevronLeft, ChevronRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { SessionRow } from "@/lib/sessions";

interface Props {
  sessions: SessionRow[];
}

const DAY_INITIALS = ["L", "M", "M", "J", "V", "S", "D"];

export default function WeeklyStrip({ sessions }: Props) {
  const baseMonday = useMemo(() => startOfWeek(new Date(), { weekStartsOn: 1 }), []);
  const [weekOffset, setWeekOffset] = useState(0);
  const monday = useMemo(() => addWeeks(baseMonday, weekOffset), [baseMonday, weekOffset]);
  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => addDays(monday, i)), [monday]);
  const [selected, setSelected] = useState<Date | null>(null);

  const sessionsByDay = useMemo(() => {
    const map = new Map<string, SessionRow[]>();
    sessions.forEach((s) => {
      const d = parseISO(s.completed_at);
      const key = format(d, "yyyy-MM-dd");
      const arr = map.get(key) || [];
      arr.push(s);
      map.set(key, arr);
    });
    return map;
  }, [sessions]);

  const selectedSessions = selected
    ? sessionsByDay.get(format(selected, "yyyy-MM-dd")) || []
    : [];

  const goPrev = () => { setSelected(null); setWeekOffset((w) => w - 1); };
  const goNext = () => { setSelected(null); setWeekOffset((w) => w + 1); };

  const weekLabel =
    weekOffset === 0 ? "Esta semana" : weekOffset === -1 ? "Semana pasada" : weekOffset === 1 ? "Próxima semana" : "Tu semana";

  return (
    <section className="px-5 mt-5 max-w-2xl mx-auto">
      <div className="flex items-center justify-between mb-2.5">
        <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium">
          {weekLabel}
        </p>
        <p className="text-[11px] text-muted-foreground capitalize font-mono-data">
          {format(monday, "d MMM", { locale: es })} – {format(addDays(monday, 6), "d MMM", { locale: es })}
        </p>
      </div>

      <div className="rounded-2xl bg-card border border-border/60 p-3">
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={goPrev}
            aria-label="Semana anterior"
            className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-primary/10 active:scale-95 transition"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>

          <motion.div
            key={weekOffset}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.2}
            onDragEnd={(_, info) => {
              if (info.offset.x < -60) goNext();
              else if (info.offset.x > 60) goPrev();
            }}
            initial={{ opacity: 0, x: 12 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ duration: 0.25 }}
            className="grid grid-cols-7 gap-1.5 flex-1 cursor-grab active:cursor-grabbing touch-pan-y"
          >
            {days.map((day, i) => {
              const dayKey = format(day, "yyyy-MM-dd");
              const completed = sessionsByDay.has(dayKey);
              const today = isToday(day);
              const isSelected = selected && isSameDay(selected, day);
              const isFuture = day > new Date();

              return (
                <button
                  key={dayKey}
                  type="button"
                  onClick={() => setSelected(isSelected ? null : day)}
                  className="flex flex-col items-center gap-1 py-1.5 rounded-xl transition-all active:scale-95"
                  style={{
                    backgroundColor: isSelected
                      ? "rgba(181,131,141,0.12)"
                      : today
                      ? "rgba(181,131,141,0.06)"
                      : "transparent",
                  }}
                >
                  <span
                    className="text-[10px] font-medium uppercase tracking-wider"
                    style={{ color: today ? "#B5838D" : "#A89E98" }}
                  >
                    {DAY_INITIALS[i]}
                  </span>
                  <span
                    className="text-sm font-display font-semibold"
                    style={{
                      color: today ? "#B5838D" : isFuture ? "#C5BAB3" : "#2D2D2D",
                    }}
                  >
                    {format(day, "d")}
                  </span>
                  <span
                    className="w-6 h-6 rounded-full flex items-center justify-center transition-all"
                    style={{
                      backgroundColor: completed
                        ? "#B5838D"
                        : today
                        ? "rgba(181,131,141,0.18)"
                        : "rgba(214,207,200,0.5)",
                    }}
                  >
                    {completed ? (
                      <Check className="h-3.5 w-3.5 text-white" strokeWidth={3} />
                    ) : (
                      <span
                        className="w-1.5 h-1.5 rounded-full"
                        style={{ backgroundColor: today ? "#B5838D" : "#D6CFC8" }}
                      />
                    )}
                  </span>
                </button>
              );
            })}
          </motion.div>

          <button
            type="button"
            onClick={goNext}
            aria-label="Semana siguiente"
            className="shrink-0 w-7 h-7 rounded-full flex items-center justify-center text-muted-foreground hover:bg-primary/10 active:scale-95 transition"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>

        {weekOffset !== 0 && (
          <button
            type="button"
            onClick={() => { setSelected(null); setWeekOffset(0); }}
            className="mt-2 mx-auto block text-[10px] uppercase tracking-wider text-primary font-medium hover:underline"
          >
            Volver a esta semana
          </button>
        )}

        <AnimatePresence initial={false}>
          {selected && (
            <motion.div
              initial={{ opacity: 0, height: 0, marginTop: 0 }}
              animate={{ opacity: 1, height: "auto", marginTop: 10 }}
              exit={{ opacity: 0, height: 0, marginTop: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden"
            >
              <div className="pt-2.5 border-t border-border/40">
                {selectedSessions.length > 0 ? (
                  <div className="space-y-1.5">
                    <p className="text-[11px] uppercase tracking-wider text-muted-foreground capitalize">
                      {format(selected, "EEEE d 'de' MMMM", { locale: es })}
                    </p>
                    {selectedSessions.map((s) => (
                      <div
                        key={s.id}
                        className="flex items-center gap-2.5 px-3 py-2 rounded-xl"
                        style={{ backgroundColor: "rgba(181,131,141,0.08)" }}
                      >
                        <Sparkles className="h-3.5 w-3.5" style={{ color: "#B5838D" }} />
                        <span className="text-sm font-medium text-foreground flex-1 truncate">
                          {s.day_name || "Entrenamiento completado"}
                        </span>
                        <span className="text-[10px] font-mono-data text-muted-foreground">
                          {format(parseISO(s.completed_at), "HH:mm")}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-muted-foreground capitalize text-center py-1">
                    {format(selected, "EEEE d 'de' MMMM", { locale: es })} — Sin entrenamiento
                  </p>
                )}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </section>
  );
}
