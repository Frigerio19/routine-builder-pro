import { useState } from "react";
import { Loader2, Trophy } from "lucide-react";
import { formatDuration } from "@/lib/workout";

interface Props {
  dayName: string;
  durationSeconds: number;
  exercisesDone: number;
  exercisesTotal: number;
  setsLogged: number;
  records: number;
  saving: boolean;
  onSave: (feedback: string) => void;
  onBack: () => void;
}

const ACCENT = "#B5838D";
const TEXT = "#1A1410";
const MUTED = "#7A6E68";
const LABEL = "#A89E98";

const QUICK = ["Me sentí muy bien 💪", "Normal, como siempre", "Me costó más de lo habitual", "Terminé muy cansada"];

/** End of the guided workout: total time and the single closing question. */
export default function WorkoutSummary({
  dayName, durationSeconds, exercisesDone, exercisesTotal, setsLogged, records, saving, onSave, onBack,
}: Props) {
  const [feedback, setFeedback] = useState("");
  const stats = [
    { label: "Ejercicios", value: `${exercisesDone}/${exercisesTotal}` },
    ...(setsLogged > 0 ? [{ label: "Series anotadas", value: String(setsLogged) }] : []),
    ...(records > 0 ? [{ label: records === 1 ? "Récord" : "Récords", value: `${records} 🏆` }] : []),
  ];
  return (
    <div className="min-h-screen" style={{ backgroundColor: "#F5F0EC" }}>
      <div className="max-w-[420px] mx-auto px-5 pt-10 pb-10 animate-fade-in">
        <div className="text-center">
          <div
            className="mx-auto w-16 h-16 rounded-full flex items-center justify-center mb-4"
            style={{ backgroundColor: "#F3E4E7", color: ACCENT }}
          >
            <Trophy className="h-8 w-8" />
          </div>
          <p className="font-portal-mono text-[10px] uppercase font-semibold" style={{ color: ACCENT, letterSpacing: "0.2em" }}>
            ¡Entrenamiento terminado!
          </p>
          <h1 className="font-portal-display text-[26px] font-extrabold leading-tight mt-1" style={{ color: TEXT }}>
            {dayName}
          </h1>
        </div>

        <div
          className="mt-6 rounded-2xl px-5 py-5 text-center shadow-portal-card"
          style={{ backgroundColor: "#FFFFFF", border: "1px solid #EDE8E3" }}
        >
          <p className="font-portal-mono text-[10px] uppercase font-semibold" style={{ color: LABEL, letterSpacing: "0.16em" }}>
            Tiempo total
          </p>
          <p className="font-portal-display text-[40px] font-extrabold leading-none mt-2" style={{ color: TEXT }}>
            {formatDuration(durationSeconds)}
          </p>
          <div className="mt-5 flex justify-center gap-6">
            {stats.map((s) => (
              <div key={s.label}>
                <p className="font-portal-mono text-[16px] font-bold" style={{ color: TEXT }}>{s.value}</p>
                <p className="font-portal-sans text-[11px] mt-0.5" style={{ color: MUTED }}>{s.label}</p>
              </div>
            ))}
          </div>
          {exercisesDone < exercisesTotal && (
            <p className="font-portal-sans text-[12px] mt-4" style={{ color: MUTED }}>
              Te quedaron {exercisesTotal - exercisesDone} sin marcar. Podés volver y completarlos.
            </p>
          )}
        </div>

        <div className="mt-6">
          <label htmlFor="workout-feedback" className="font-portal-display text-[17px] font-bold leading-snug block" style={{ color: TEXT }}>
            ¿Cómo te sentiste o qué te costó más?
          </label>
          <div className="mt-3 flex flex-wrap gap-2">
            {QUICK.map((q) => (
              <button
                key={q}
                type="button"
                onClick={() => setFeedback((f) => (f.trim() ? `${f.trim()} ${q}` : q))}
                className="px-3 py-1.5 rounded-full font-portal-sans text-[12px] font-medium active:scale-95 transition"
                style={{ backgroundColor: "#FFFFFF", border: "1px solid #E3CBD0", color: TEXT }}
              >
                {q}
              </button>
            ))}
          </div>
          <textarea
            id="workout-feedback"
            value={feedback}
            onChange={(e) => setFeedback(e.target.value)}
            maxLength={600}
            rows={3}
            placeholder="Ej.: con energía, pero me costó la sentadilla búlgara"
            className="mt-3 w-full rounded-xl px-3.5 py-3 font-portal-sans outline-none focus:ring-2 focus:ring-[#E3CBD0]"
            style={{ backgroundColor: "#FFFFFF", border: "1px solid #E0D9D2", color: TEXT, fontSize: 16 }}
          />
        </div>

        <button
          type="button"
          onClick={() => onSave(feedback)}
          disabled={saving}
          className="mt-5 w-full h-12 rounded-xl font-portal-sans text-[15px] font-bold inline-flex items-center justify-center gap-2 disabled:opacity-70 active:scale-[0.98] transition"
          style={{ backgroundColor: ACCENT, color: "#FFFFFF" }}
        >
          {saving && <Loader2 className="h-4 w-4 animate-spin" />}
          Guardar y terminar
        </button>
        <button
          type="button"
          onClick={onBack}
          disabled={saving}
          className="mt-2 w-full h-11 rounded-xl font-portal-sans text-[13px] font-semibold"
          style={{ color: MUTED }}
        >
          Seguir entrenando
        </button>
      </div>
    </div>
  );
}
