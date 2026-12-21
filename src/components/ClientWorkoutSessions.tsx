import { useQuery } from "@tanstack/react-query";
import { Dumbbell, Loader2 } from "lucide-react";
import { getSessionsForCoach } from "@/lib/sessions";
import { formatDuration } from "@/lib/workout";

/** Coach view: the client's finished workouts with total time and her comment. */
export default function ClientWorkoutSessions({ clientId }: { clientId: string }) {
  const { data, isLoading, isError } = useQuery({
    queryKey: ["client-workout-sessions", clientId],
    queryFn: () => getSessionsForCoach(clientId),
  });

  return (
    <section className="rounded-2xl bg-card border border-border p-5">
      <h3 className="font-display text-lg flex items-center gap-2 mb-1">
        <Dumbbell className="h-4 w-4 text-primary" /> Entrenamientos
      </h3>
      <p className="text-xs text-muted-foreground mb-4">
        Cada día que termina: cuánto tardó y qué contó al finalizar.
      </p>
      {isLoading ? (
        <Loader2 className="h-5 w-5 animate-spin text-primary" />
      ) : isError ? (
        <p className="text-sm text-destructive">No se pudieron cargar los entrenamientos.</p>
      ) : !data?.length ? (
        <p className="text-sm text-muted-foreground">Todavía no terminó ningún entrenamiento.</p>
      ) : (
        <ul className="divide-y divide-border">
          {data.map((s) => (
            <li key={s.id} className="py-3">
              <div className="flex items-baseline justify-between gap-3 flex-wrap">
                <p className="text-sm font-medium">
                  {s.day_name || "Entrenamiento"}
                  <span className="text-muted-foreground font-normal"> · semana {s.week_number}</span>
                </p>
                <p className="text-xs text-muted-foreground">
                  {new Date(s.completed_at).toLocaleDateString("es-AR", { weekday: "short", day: "numeric", month: "short" })}
                  {s.duration_seconds ? <span className="ml-2 font-semibold text-foreground">{formatDuration(s.duration_seconds)}</span> : null}
                </p>
              </div>
              {s.feedback && <p className="text-sm text-muted-foreground mt-1 italic break-words">«{s.feedback}»</p>}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
