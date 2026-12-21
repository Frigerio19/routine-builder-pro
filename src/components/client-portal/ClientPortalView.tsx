import { useCallback, useEffect, useMemo, useState } from "react";
import { useParams } from "react-router-dom";
import { Download, ArrowLeft } from "lucide-react";
import { ColumnKey, DEFAULT_VISIBLE_COLUMNS, getItemNumbering, WorkoutItem } from "@/types";
import { PortalItem } from "./ExerciseCard";
import ExerciseCardPremium from "./ExerciseCardPremium";
import PlanOverview from "./PlanOverview";
import WorkoutPlayer from "./WorkoutPlayer";
import WorkoutSummary from "./WorkoutSummary";
import YoutubeModal from "./YoutubeModal";
import { Button } from "@/components/ui/button";
import { exportRoutinePDF } from "@/lib/pdf";
import { toast } from "sonner";
import { finishWorkoutByToken } from "@/lib/sessions";
import { haptic } from "@/lib/haptics";
import { isPersonalRecord, isSetLoggingEnabledFor, useSetLogs } from "@/lib/setLogs";
import { buildWorkoutSteps, elapsedSeconds, formatDuration } from "@/lib/workout";

interface PortalBlock {
  id: string;
  name: string;
  block_type?: "regular" | "day";
  notes?: string;
  order_index: number;
  items: PortalItem[];
}

export interface PortalProgramData {
  client: { id: string; name: string; goal?: string; notes?: string; check_start_date?: string | null; status?: string };
  brand: any;
  suspended?: boolean;
  program: {
    id: string;
    name: string;
    objective?: string;
    notes?: string;
    cover_text?: string;
    date: string;
    version: number;
    visible_columns?: ColumnKey[];
    blocks: PortalBlock[];
  } | null;
}

interface Props {
  data: PortalProgramData;
  showDownloadPdf?: boolean;
  onBack?: () => void;
  onDayCompleted?: () => void;
  completedDayBlockIds?: string[];
  /** Tells the host when the guided workout fills the screen, so it can hide its navigation. */
  onWorkoutActiveChange?: (active: boolean) => void;
}

interface DayGroup {
  day: PortalBlock | null;
  blocks: PortalBlock[];
}

function groupByDay(blocks: PortalBlock[]): DayGroup[] {
  const sorted = [...blocks].sort((a, b) => a.order_index - b.order_index);
  const hasDays = sorted.some((b) => b.block_type === "day");
  if (!hasDays) return [{ day: null, blocks: sorted }];
  const groups: DayGroup[] = [];
  let current: DayGroup | null = null;
  for (const b of sorted) {
    if (b.block_type === "day") {
      current = { day: b, blocks: [] };
      groups.push(current);
    } else {
      if (!current) {
        current = { day: null, blocks: [] };
        groups.push(current);
      }
      current.blocks.push(b);
    }
  }
  return groups;
}

/** A workout the client started and has not finished yet; survives closing the app. */
interface ActiveWorkout {
  dayIndex: number;
  startedAt: number;
  step: number;
  doneIds: string[];
}

const WORKOUT_MAX_AGE_MS = 12 * 60 * 60 * 1000;

function readActiveWorkout(key: string, dayCount: number): ActiveWorkout | null {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;
    const w = JSON.parse(raw) as ActiveWorkout;
    if (
      typeof w?.startedAt !== "number" ||
      typeof w?.dayIndex !== "number" ||
      w.dayIndex < 0 ||
      w.dayIndex >= dayCount ||
      Date.now() - w.startedAt > WORKOUT_MAX_AGE_MS
    ) {
      localStorage.removeItem(key);
      return null;
    }
    return { ...w, step: w.step || 0, doneIds: Array.isArray(w.doneIds) ? w.doneIds : [] };
  } catch {
    return null;
  }
}

export default function ClientPortalView(props: Props) {
  const { client, brand, program } = props.data;
  if (!program) {
    const brandName = brand?.brand_name || "tu coach";
    return (
      <div className="min-h-screen bg-background flex items-center justify-center px-6">
        <div className="max-w-md w-full text-center">
          {brand?.logo_url && (
            <img src={brand.logo_url} alt={brandName} className="h-16 mx-auto mb-6 opacity-90" />
          )}
          <div className="bg-card rounded-2xl shadow-studio-card p-8 border border-border">
            <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <svg className="w-7 h-7 text-primary" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M12 8v4m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
              </svg>
            </div>
            <h1 className="font-display text-xl font-semibold mb-2">Hola {client.name}</h1>
            <p className="text-base font-medium text-foreground mb-3">
              No tenés un plan activo en este momento
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed">
              Para volver a acceder a tus rutinas, por favor ponete en contacto con {brandName} y regularizá tu situación.
            </p>
          </div>
          <p className="text-xs text-muted-foreground mt-6">
            {brand?.footer_text || ""}
          </p>
        </div>
      </div>
    );
  }
  return <RoutineScreen {...props} program={program} />;
}

function RoutineScreen({
  data,
  program,
  showDownloadPdf = true,
  onBack,
  onDayCompleted,
  completedDayBlockIds,
  onWorkoutActiveChange,
}: Props & { program: NonNullable<PortalProgramData["program"]> }) {
  const { client, brand } = data;
  const { token } = useParams<{ token: string }>();
  const groups = useMemo(() => groupByDay(program.blocks), [program]);
  const completedSet = useMemo(() => new Set(completedDayBlockIds ?? []), [completedDayBlockIds]);
  const nextIndex = useMemo(() => {
    const idx = groups.findIndex((g) => !g.day || !completedSet.has(g.day.id));
    return idx === -1 ? 0 : idx;
  }, [groups, completedSet]);

  const storageKey = `jv-workout:${program.id}`;
  const [workout, setWorkout] = useState<ActiveWorkout | null>(() => readActiveWorkout(storageKey, groups.length));
  // The player opens straight away when a workout was left running.
  const [playing, setPlaying] = useState(() => workout !== null);
  const [finishedAt, setFinishedAt] = useState<number | null>(null);
  const [saving, setSaving] = useState(false);
  const [video, setVideo] = useState<{ url: string; title: string } | null>(null);

  useEffect(() => {
    try {
      if (workout) localStorage.setItem(storageKey, JSON.stringify(workout));
      else localStorage.removeItem(storageKey);
    } catch {
      /* private mode: the workout just won't survive a reload */
    }
  }, [workout, storageKey]);

  const inWorkout = playing && workout !== null;
  useEffect(() => {
    onWorkoutActiveChange?.(inWorkout);
    return () => onWorkoutActiveChange?.(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inWorkout]);

  const visibleCols = (program.visible_columns?.length ? program.visible_columns : DEFAULT_VISIBLE_COLUMNS) as ColumnKey[];
  const activeGroup = workout ? groups[workout.dayIndex] : undefined;
  const steps = useMemo(() => (activeGroup ? buildWorkoutSteps(activeGroup.blocks) : []), [activeGroup]);
  const activeItemIds = useMemo(() => steps.flatMap((s) => s.items.map((i) => i.id)), [steps]);
  const doneIds = useMemo(() => new Set(workout?.doneIds ?? []), [workout]);
  const numbering = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of activeGroup?.blocks ?? []) {
      getItemNumbering(b.items as any as WorkoutItem[]).forEach((v, k) => map.set(k, v));
    }
    return map;
  }, [activeGroup]);

  const setLoggingEnabled = useMemo(() => isSetLoggingEnabledFor(brand, client.name), [brand, client.name]);
  const setLogs = useSetLogs(token, activeItemIds, setLoggingEnabled);
  const handleSetLogged = (itemId: string, setNumber: number, weight: number | null, reps: number | null) => {
    setLogs.setLocal(itemId, setNumber, { weight_kg: weight, reps });
  };

  const dayName = (i: number) => groups[i]?.day?.name || (groups.length > 1 ? `Día ${i + 1}` : "Entrenamiento");

  const startDay = (dayIndex: number) => {
    if (workout && workout.dayIndex === dayIndex) {
      setPlaying(true);
      return;
    }
    if (
      workout &&
      !window.confirm(`Tenés ${dayName(workout.dayIndex)} en curso. ¿Empezar ${dayName(dayIndex)} y descartar el tiempo del otro?`)
    ) {
      return;
    }
    setWorkout({ dayIndex, startedAt: Date.now(), step: 0, doneIds: [] });
    setFinishedAt(null);
    setPlaying(true);
    haptic("medium");
    window.scrollTo({ top: 0 });
  };

  const toggleDone = useCallback((id: string) => {
    setWorkout((w) => {
      if (!w) return w;
      const has = w.doneIds.includes(id);
      if (!has) {
        toast.success("¡Ejercicio completado!", { duration: 1500 });
        haptic("light");
      }
      return { ...w, doneIds: has ? w.doneIds.filter((x) => x !== id) : [...w.doneIds, id] };
    });
  }, []);

  const handleSave = async (feedback: string) => {
    if (!workout || finishedAt === null) return;
    const duration = elapsedSeconds(workout.startedAt, finishedAt);
    const dayBlockId = groups[workout.dayIndex]?.day?.id;
    if (token && dayBlockId) {
      setSaving(true);
      const res = await finishWorkoutByToken(token, dayBlockId, duration, feedback.trim() || null);
      setSaving(false);
      if (!res?.ok) {
        toast.error("No se pudo guardar el entrenamiento. Revisá tu conexión e intentá de nuevo.");
        return;
      }
      onDayCompleted?.();
      toast.success(`¡Entrenamiento guardado! ${formatDuration(duration)}`);
    } else {
      toast.message("Vista previa: este entrenamiento no se guarda.");
    }
    haptic("success");
    setWorkout(null);
    setFinishedAt(null);
    setPlaying(false);
    window.scrollTo({ top: 0 });
  };

  const handleDownload = async () => {
    const program2 = {
      ...program,
      client_id: client.id,
      is_latest: true,
      created_at: new Date().toISOString(),
      blocks: program.blocks.map((b) => ({
        ...b,
        program_id: program.id,
        items: b.items.map((i) => ({
          ...i,
          block_id: b.id,
          exercise_id: (i as any).exercise_id || "",
          sets: i.sets || "",
          reps: i.reps || "",
          rest: i.rest || "",
          rpe: i.rpe || "",
          notes: i.notes || "",
          text_content: i.text_content || "",
          order_index: (i as any).order_index ?? 0,
          superset_group_id: i.superset_group_id,
          youtube_url: i.resolved_youtube_url || i.youtube_url || "",
        })) as WorkoutItem[],
      })),
    } as any;
    await exportRoutinePDF(program2, { ...client, status: "active", goal: client.goal || "", created_at: new Date().toISOString() } as any);
  };

  const videoModal = (
    <YoutubeModal url={video?.url ?? null} title={video?.title} onClose={() => setVideo(null)} />
  );

  // ── Guided workout ──────────────────────────────────────────────
  if (playing && workout && activeGroup) {
    if (finishedAt !== null) {
      let setsLogged = 0;
      let records = 0;
      for (const id of activeItemIds) {
        const today = setLogs.today.get(id);
        if (!today) continue;
        let top: number | null = null;
        today.forEach((s) => {
          if (s.weight_kg !== null || s.reps !== null) setsLogged++;
          if (s.weight_kg !== null) top = top === null ? s.weight_kg : Math.max(top, s.weight_kg);
        });
        if (isPersonalRecord(top, setLogs.best.get(id))) records++;
      }
      return (
        <WorkoutSummary
          dayName={dayName(workout.dayIndex)}
          durationSeconds={elapsedSeconds(workout.startedAt, finishedAt)}
          exercisesDone={activeItemIds.filter((id) => doneIds.has(id)).length}
          exercisesTotal={activeItemIds.length}
          setsLogged={setsLogged}
          records={records}
          saving={saving}
          onSave={handleSave}
          onBack={() => setFinishedAt(null)}
        />
      );
    }
    return (
      <>
        <WorkoutPlayer
          dayName={dayName(workout.dayIndex)}
          steps={steps}
          stepIndex={workout.step}
          startedAt={workout.startedAt}
          doneIds={doneIds}
          onStepChange={(step) => setWorkout((w) => (w ? { ...w, step } : w))}
          onExit={() => setPlaying(false)}
          onFinish={() => setFinishedAt(Date.now())}
          renderItem={(item, hideRest) => (
            <ExerciseCardPremium
              item={hideRest ? { ...item, rest: undefined } : item}
              numberLabel={numbering.get(item.id)}
              visibleCols={visibleCols}
              onPlay={(u, t) => setVideo({ url: u, title: t })}
              done={doneIds.has(item.id)}
              onToggleDone={() => toggleDone(item.id)}
              setLoggingEnabled={setLoggingEnabled}
              portalToken={token}
              todayLogs={setLogs.today.get(item.id)}
              lastLogs={setLogs.last.get(item.id)}
              bestLog={setLogs.best.get(item.id)}
              onSetLogged={handleSetLogged}
            />
          )}
        />
        {videoModal}
      </>
    );
  }

  // ── Whole plan at a glance ──────────────────────────────────────
  const totalExercises = groups.reduce(
    (n, g) => n + g.blocks.reduce((m, b) => m + b.items.filter((i) => i.item_type === "exercise").length, 0),
    0,
  );
  const accent = "#B5838D";

  return (
    <div className="min-h-screen pb-28" style={{ backgroundColor: "#F5F0EC" }}>
      <header
        className="sticky top-0 z-30 backdrop-blur-xl"
        style={{ backgroundColor: "rgba(245,240,236,0.92)", borderBottom: "1px solid #EDE8E3" }}
      >
        <div className="max-w-[420px] mx-auto px-4 py-3 flex items-center gap-2">
          {onBack && (
            <button
              onClick={onBack}
              aria-label="Volver"
              className="p-2 -ml-2 rounded-full transition active:scale-95"
              style={{ color: "#1A1410" }}
            >
              <ArrowLeft className="h-5 w-5" />
            </button>
          )}
          <div className="flex-1 min-w-0">
            <p className="font-portal-mono text-[10px] uppercase font-medium" style={{ color: "#A89E98", letterSpacing: "0.18em" }}>
              Plan completo
            </p>
            <h1 className="font-portal-display text-[16px] font-bold truncate leading-tight" style={{ color: "#1A1410" }}>
              {program.name}
            </h1>
          </div>
          {showDownloadPdf && (
            <Button size="sm" variant="ghost" onClick={handleDownload} className="rounded-full h-9 w-9 p-0" aria-label="Descargar PDF">
              <Download className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      <div className="max-w-[420px] mx-auto px-4 pt-5 pb-3 animate-fade-in">
        {program.objective && (
          <p className="font-portal-mono text-[10px] uppercase font-semibold" style={{ color: accent, letterSpacing: "0.18em" }}>
            {program.objective}
          </p>
        )}
        <p className="font-portal-sans text-[13px] mt-1" style={{ color: "#7A6E68" }}>
          {groups.length > 1 ? `${groups.length} días · ` : ""}{totalExercises} ejercicios en total. Mirá qué te toca y tocá «Empezar entrenamiento» cuando estés lista.
        </p>
      </div>

      <div className="max-w-[420px] mx-auto px-4">
        <PlanOverview
          days={groups}
          completedDayIds={completedSet}
          inProgressIndex={workout ? workout.dayIndex : null}
          nextIndex={nextIndex}
          onStart={startDay}
          onPlay={(u, t) => setVideo({ url: u, title: t })}
        />

        {program.notes && (
          <div className="mt-4 rounded-2xl p-4" style={{ backgroundColor: "#F4EFEA", border: "1px solid #E0D9D2" }}>
            <p className="font-portal-mono text-[10px] uppercase font-semibold mb-1.5" style={{ color: accent, letterSpacing: "0.18em" }}>
              Notas del coach
            </p>
            <p className="font-portal-display text-[14px] italic leading-relaxed" style={{ color: "#1A1410" }}>
              {program.notes}
            </p>
          </div>
        )}
      </div>

      {brand?.footer_text && (
        <footer className="text-center font-portal-sans text-xs py-6" style={{ color: "#A89E98" }}>
          {brand.footer_text}
        </footer>
      )}

      {videoModal}
    </div>
  );
}
