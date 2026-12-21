import { useEffect, useMemo, useState } from "react";
import {
  Dumbbell,
  LineChart,
  ChevronRight,
  Sparkles,
  CalendarCheck,
  AlertCircle,
  Lock,
  PartyPopper,
  Clock,
} from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { PortalProgramData } from "./ClientPortalView";
import { getTimeGreeting, formatLongDate, getQuoteOfDay } from "@/lib/greetings";
import { computeNextCheck } from "@/lib/checkSchedule";
import { format, formatDistanceToNow, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import MembershipCard from "./MembershipCard";
import WeeklyStrip from "./WeeklyStrip";
import { useParams } from "react-router-dom";
import { SessionsData } from "@/lib/sessions";
import RefreshAppButton from "./RefreshAppButton";

interface Props {
  data: PortalProgramData;
  sessionsData: SessionsData | null;
  onOpenRoutine: () => void;
  onOpenProgress: () => void;
}

const fadeUp: any = {
  hidden: { opacity: 0, y: 14 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: 0.05 + i * 0.06, duration: 0.45, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] },
  }),
};

// Module-level flag: welcome splash shows once per full page load (resets on refresh)
let welcomeShownOnce = false;

export default function ClientDashboard({ data, sessionsData, onOpenRoutine, onOpenProgress }: Props) {
  const { client, brand, program } = data;
  const greeting = useMemo(() => getTimeGreeting(), []);
  const date = useMemo(() => formatLongDate(), []);
  const quote = useMemo(() => getQuoteOfDay(), []);
  const firstName = client.name.split(" ")[0];

  // Day blocks of the program in order
  const dayBlocks = useMemo(() => {
    if (!program) return [];
    return program.blocks
      .filter((b) => b.block_type === "day")
      .sort((a, b) => a.order_index - b.order_index);
  }, [program]);

  // Next pending day: first day block not completed this week
  const completedSet = useMemo(
    () => new Set(sessionsData?.completed_block_ids_this_week ?? []),
    [sessionsData]
  );
  const nextDay = useMemo(() => {
    if (dayBlocks.length === 0) return null;
    return dayBlocks.find((b) => !completedSet.has(b.id)) ?? null;
  }, [dayBlocks, completedSet]);

  const exerciseCountForNext = useMemo(() => {
    if (!nextDay || !program) return 0;
    // Day-grouped: count exercises in regular blocks that follow this day block until the next day block
    const sorted = [...program.blocks].sort((a, b) => a.order_index - b.order_index);
    const dayIdx = sorted.findIndex((b) => b.id === nextDay.id);
    if (dayIdx === -1) return 0;
    let count = 0;
    for (let i = dayIdx + 1; i < sorted.length; i++) {
      if (sorted[i].block_type === "day") break;
      for (const it of sorted[i].items) if (it.item_type === "exercise") count++;
    }
    return count;
  }, [nextDay, program]);

  const dayIndex = nextDay ? dayBlocks.findIndex((b) => b.id === nextDay.id) : -1;
  const weekProgress = dayBlocks.length > 0 ? completedSet.size / dayBlocks.length : 0;
  const weekFullyDone = dayBlocks.length > 0 && completedSet.size >= dayBlocks.length;

  // Welcome splash — shown only on first load / refresh of the page
  const [showWelcome, setShowWelcome] = useState(() => !welcomeShownOnce);
  useEffect(() => {
    if (!showWelcome) return;
    welcomeShownOnce = true;
    const t = setTimeout(() => setShowWelcome(false), 2200);
    return () => clearTimeout(t);
  }, [showWelcome]);


  return (
    <div
      className="min-h-screen bg-background"
      style={{ paddingBottom: "calc(8rem + env(safe-area-inset-bottom))" }}
    >
      {/* Welcome popup */}
      <AnimatePresence>
        {showWelcome && (
          <motion.button
            type="button"
            onClick={() => setShowWelcome(false)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-background/70 backdrop-blur-sm px-6 pt-[18vh]"
            aria-label="Cerrar bienvenida"
          >
            <motion.div
              initial={{ scale: 0.92, opacity: 0, y: 10 }}
              animate={{ scale: 1, opacity: 1, y: 0 }}
              exit={{ scale: 0.95, opacity: 0 }}
              transition={{ duration: 0.4, ease: [0.16, 1, 0.3, 1] }}
              className="relative max-w-xs w-full rounded-3xl bg-card border border-border shadow-studio-elevated p-7 text-center overflow-hidden"
            >
              <div className="absolute -top-16 -right-16 w-40 h-40 rounded-full bg-primary/20 blur-3xl" />
              <div className="absolute -bottom-16 -left-16 w-40 h-40 rounded-full bg-accent/40 blur-3xl" />
              <div className="relative">
                <div className="text-4xl mb-2">{greeting.emoji}</div>
                <p className="text-xs uppercase tracking-[0.2em] text-muted-foreground font-medium">
                  {greeting.text}
                </p>
                <h2 className="font-display text-3xl font-semibold text-foreground mt-1">
                  {firstName}
                </h2>
                <p className="text-sm text-muted-foreground mt-3 leading-relaxed">
                  Tu rutina te está esperando ✨
                </p>
              </div>
            </motion.div>
          </motion.button>
        )}
      </AnimatePresence>

      {/* Compact unified header */}
      <motion.header
        custom={0}
        initial="hidden"
        animate="visible"
        variants={fadeUp}
        className="px-5 pt-6 pb-5 max-w-2xl mx-auto"
      >
        <div className="flex items-center gap-3 mb-5">
          {brand?.logo_url ? (
            <img
              src={brand.logo_url}
              alt={brand.brand_name}
              className="h-11 w-11 rounded-full object-cover ring-1 ring-border"
            />
          ) : (
            <div
              className="h-11 w-11 rounded-full flex items-center justify-center font-display text-base font-semibold"
              style={{
                background: "linear-gradient(135deg, rgba(181,131,141,0.18), rgba(181,131,141,0.32))",
                color: "#B5838D",
              }}
            >
              {(brand?.brand_name || "C")
                .split(/\s+/)
                .filter(Boolean)
                .slice(0, 2)
                .map((w) => w[0])
                .join("")
                .toUpperCase()}
            </div>
          )}
          <div className="flex-1 min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-semibold truncate">
              {brand?.brand_name || "Coaching"}
            </p>
            <p className="text-[11px] text-muted-foreground capitalize truncate">{date}</p>
          </div>
          <RefreshAppButton />
        </div>

        <p className="text-base text-muted-foreground">
          {greeting.text} {greeting.emoji}
        </p>
        <h1 className="font-display text-4xl sm:text-5xl font-semibold tracking-tight text-foreground mt-0.5 leading-[1.05]">
          {firstName}
        </h1>
      </motion.header>

      {/* Frase motivacional (después del saludo) */}
      <motion.section
        custom={1}
        initial="hidden"
        animate="visible"
        variants={fadeUp}
        className="px-5 mt-1 mb-4 max-w-2xl mx-auto"
      >
        <div className="flex items-start gap-2.5 px-1">
          <Sparkles className="h-3.5 w-3.5 text-primary/70 mt-0.5 shrink-0" />
          <p className="font-display italic text-[13px] text-muted-foreground leading-relaxed">
            {quote}
          </p>
        </div>
      </motion.section>

      {/* Tira semanal (antes del plan) */}
      {program && !data.suspended && (
        <motion.div custom={2} initial="hidden" animate="visible" variants={fadeUp}>
          <WeeklyStrip sessions={sessionsData?.sessions ?? []} />
        </motion.div>
      )}

      {/* Hero card: routine */}
      <motion.section
        custom={3}
        initial="hidden"
        animate="visible"
        variants={fadeUp}
        className="px-5 mt-4 max-w-2xl mx-auto"
      >
        {data.suspended ? (
          <SuspendedCard brandName={brand?.brand_name} />
        ) : program ? (
          <RoutineHero
            program={program}
            nextDay={nextDay}
            dayIndex={dayIndex}
            dayCount={dayBlocks.length}
            exerciseCount={exerciseCountForNext}
            weekProgress={weekProgress}
            weekFullyDone={weekFullyDone}
            currentWeek={sessionsData?.current_week ?? 1}
            lastSessionAt={sessionsData?.last_session?.completed_at ?? null}
            onOpen={onOpenRoutine}
          />
        ) : (
          <EmptyPlanCard brandName={brand?.brand_name} />
        )}
      </motion.section>

      {/* Membresía */}
      <motion.div custom={4} initial="hidden" animate="visible" variants={fadeUp}>
        <MembershipSection clientId={client.id} />
      </motion.div>

      {/* Próximo check + Mi progreso */}
      <motion.div custom={5} initial="hidden" animate="visible" variants={fadeUp}>
        <ProgressSection
          startDate={client.check_start_date ?? null}
          onOpenProgress={onOpenProgress}
        />
      </motion.div>

      {/* Goal */}
      {client.goal && (
        <motion.section
          custom={6}
          initial="hidden"
          animate="visible"
          variants={fadeUp}
          className="px-5 mt-5 max-w-2xl mx-auto"
        >
          <div className="rounded-2xl bg-card border border-border/60 p-4">
            <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium">
              Tu objetivo
            </p>
            <p className="text-sm text-foreground mt-1.5 leading-relaxed">{client.goal}</p>
          </div>
        </motion.section>
      )}

      {brand?.footer_text && (
        <footer className="text-center text-xs text-muted-foreground py-8 px-5">
          {brand.footer_text}
        </footer>
      )}
    </div>
  );
}

// ─── Hero ───
function RoutineHero({
  program,
  nextDay,
  dayIndex,
  dayCount,
  exerciseCount,
  weekProgress,
  weekFullyDone,
  currentWeek,
  lastSessionAt,
  onOpen,
}: {
  program: NonNullable<PortalProgramData["program"]>;
  nextDay: { id: string; name: string } | null;
  dayIndex: number;
  dayCount: number;
  exerciseCount: number;
  weekProgress: number;
  weekFullyDone: boolean;
  currentWeek: number;
  lastSessionAt: string | null;
  onOpen: () => void;
}) {
  // Week completed: celebration card
  if (weekFullyDone) {
    return (
      <button
        onClick={onOpen}
        className="group w-full text-left rounded-3xl overflow-hidden relative shadow-studio-elevated border border-emerald-500/30 transition-all duration-500 active:scale-[0.99]"
      >
        <div className="absolute inset-0 bg-gradient-to-br from-emerald-500/90 via-emerald-600 to-teal-700" />
        <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-emerald-300/30 blur-3xl" />
        <div className="relative p-6 sm:p-7 text-white">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
              <PartyPopper className="h-5 w-5" />
            </div>
            <p className="text-[11px] uppercase tracking-[0.18em] opacity-90 font-semibold">
              Semana {currentWeek} completada
            </p>
          </div>
          <h2 className="font-display text-3xl font-semibold mt-4 leading-tight">
            ¡Sos una bestia! 💪
          </h2>
          <p className="text-sm opacity-90 mt-2">
            Completaste los {dayCount} entrenamientos de esta semana. Próxima semana empieza cuando vos quieras.
          </p>
          <div className="mt-5 inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-emerald-700 font-semibold text-sm shadow-md">
            Empezar semana {currentWeek + 1}
            <ChevronRight className="h-4 w-4" />
          </div>
        </div>
      </button>
    );
  }

  return (
    <button
      onClick={onOpen}
      className="group w-full text-left rounded-3xl overflow-hidden relative shadow-studio-elevated border border-border/60 transition-all duration-500 hover:shadow-studio-elevated active:scale-[0.99]"
    >
      <div className="absolute inset-0 bg-gradient-to-br from-primary/90 via-primary to-primary/70" />
      <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-primary-foreground/10 blur-2xl" />
      <div className="absolute -bottom-16 -left-12 w-56 h-56 rounded-full bg-accent/30 blur-3xl" />

      <div className="relative p-6 sm:p-7 text-primary-foreground">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] opacity-80 font-semibold">
              {nextDay ? `Hoy te toca · Semana ${currentWeek}` : "Tu rutina activa"}
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold mt-1 leading-tight">
              {nextDay ? nextDay.name : program.name}
            </h2>
            {nextDay && dayCount > 1 && (
              <p className="text-sm opacity-90 mt-1.5">
                Día {dayIndex + 1} de {dayCount} · {program.name}
              </p>
            )}
            {!nextDay && program.objective && (
              <p className="text-sm opacity-90 mt-1.5 line-clamp-2">{program.objective}</p>
            )}
          </div>
          {dayCount > 0 && (
            <span className="shrink-0 px-2.5 py-1 rounded-full bg-primary-foreground/20 backdrop-blur-sm text-[10px] font-mono-data font-bold uppercase tracking-wide">
              Sem {currentWeek}
            </span>
          )}
        </div>

        <div className="mt-5 flex items-center gap-5 text-sm">
          {exerciseCount > 0 && (
            <div className="flex items-center gap-1.5">
              <Dumbbell className="h-4 w-4 opacity-80" />
              <span className="font-mono-data font-semibold">{exerciseCount}</span>
              <span className="opacity-80">ejercicios</span>
            </div>
          )}
          {lastSessionAt && (
            <div className="flex items-center gap-1.5 min-w-0">
              <Clock className="h-4 w-4 opacity-80 shrink-0" />
              <span className="opacity-80 truncate">
                Último hace {formatDistanceToNow(parseISO(lastSessionAt), { locale: es })}
              </span>
            </div>
          )}
        </div>

        {/* Week progress bar */}
        {dayCount > 1 && (
          <div className="mt-5">
            <div className="flex items-center justify-between text-[11px] opacity-90 mb-1.5">
              <span className="font-semibold uppercase tracking-wider">Progreso semana</span>
              <span className="font-mono-data">
                {Math.round(weekProgress * dayCount)}/{dayCount}
              </span>
            </div>
            <div className="h-1.5 rounded-full bg-primary-foreground/20 overflow-hidden">
              <div
                className="h-full bg-primary-foreground/90 rounded-full transition-all duration-700"
                style={{ width: `${Math.max(4, weekProgress * 100)}%` }}
              />
            </div>
          </div>
        )}

        <div className="mt-6 inline-flex items-center gap-2 px-5 py-3 rounded-full bg-primary-foreground text-primary font-semibold text-sm shadow-md group-hover:gap-3 transition-all">
          {weekProgress === 0 ? "Empezar entrenamiento" : "Continuar entrenamiento"}
          <ChevronRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
        </div>
      </div>
    </button>
  );
}

// ─── States ───
function SuspendedCard({ brandName }: { brandName?: string }) {
  return (
    <div className="rounded-3xl bg-card border border-zinc-500/30 p-6 text-center">
      <div className="w-12 h-12 mx-auto rounded-full bg-zinc-500/15 text-zinc-600 flex items-center justify-center mb-3">
        <Lock className="h-6 w-6" />
      </div>
      <p className="text-foreground font-display text-lg font-semibold">Tu plan está pausado</p>
      <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
        Tu asesoría está suspendida por falta de pago. Notificá tu pago desde la tarjeta de membresía o contactá a {brandName?.split(" ")[0] || "tu coach"} para reactivarla.
      </p>
    </div>
  );
}

function EmptyPlanCard({ brandName }: { brandName?: string }) {
  return (
    <div className="relative overflow-hidden rounded-3xl bg-card border border-border/60 p-8 text-center">
      {/* Illustrated decoration */}
      <div className="absolute -top-10 -right-10 w-32 h-32 rounded-full bg-primary/8 blur-2xl" />
      <div className="absolute -bottom-12 -left-8 w-40 h-40 rounded-full bg-accent/30 blur-3xl" />
      <div className="relative">
        <div className="mx-auto w-20 h-20 mb-4 relative">
          <div className="absolute inset-0 rounded-full bg-primary/10 animate-pulse" />
          <div className="absolute inset-1 rounded-full bg-primary/15 flex items-center justify-center">
            <Dumbbell className="h-8 w-8 text-primary" strokeWidth={1.5} />
          </div>
        </div>
        <p className="text-foreground font-display text-xl font-semibold">
          Tu plan está en camino
        </p>
        <p className="text-sm text-muted-foreground mt-2 leading-relaxed max-w-xs mx-auto">
          {brandName?.split(" ")[0] || "Tu coach"} está preparando tu próxima rutina ✨. Te avisamos en cuanto esté lista.
        </p>
      </div>
    </div>
  );
}

function MembershipSection({ clientId }: { clientId: string }) {
  const { token } = useParams<{ token: string }>();
  if (!token) return null;
  return <MembershipCard token={token} clientId={clientId} />;
}

function SecondaryCard({
  icon,
  title,
  subtitle,
  onClick,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className="group relative overflow-hidden text-left rounded-2xl bg-card border border-border/60 p-4 shadow-studio hover:shadow-studio-card hover:border-primary/40 active:scale-[0.98] transition-all w-full"
    >
      <div className="w-9 h-9 rounded-full bg-primary/10 text-primary flex items-center justify-center group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
        {icon}
      </div>
      <p className="mt-3 font-display font-semibold text-foreground">{title}</p>
      <p className="text-xs text-muted-foreground mt-0.5">{subtitle}</p>
    </button>
  );
}

function ProgressSection({
  startDate,
  onOpenProgress,
}: {
  startDate: string | null;
  onOpenProgress: () => void;
}) {
  const info = useMemo(() => (startDate ? computeNextCheck(startDate) : null), [startDate]);

  if (info && (info.isToday || info.isOverdue)) {
    const dateLabel = format(info.nextDate, "EEEE d 'de' MMMM", { locale: es });
    const isToday = info.isToday;
    const days = Math.abs(info.daysUntil);
    const title = isToday
      ? "Hoy toca tu check 🎯"
      : `Tu check está atrasado ${days} día${days === 1 ? "" : "s"}`;
    const subtitle = isToday
      ? "Es el día oficial de tus 2 semanas. ¡Cargá tu progreso!"
      : `Te tocaba el ${dateLabel}. Cargalo cuando puedas 💪`;
    const toneClasses = isToday
      ? "bg-primary/10 border-primary/40"
      : "bg-amber-500/10 border-amber-500/30";
    const iconClasses = isToday
      ? "bg-primary/15 text-primary"
      : "bg-amber-500/20 text-amber-700 dark:text-amber-400";

    return (
      <section className="px-5 mt-5 max-w-2xl mx-auto">
        <button
          onClick={onOpenProgress}
          className={`group w-full text-left rounded-2xl border p-4 shadow-studio hover:shadow-studio-card active:scale-[0.99] transition-all ${toneClasses}`}
        >
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${iconClasses}`}>
              {isToday ? <CalendarCheck className="h-5 w-5" /> : <AlertCircle className="h-5 w-5" />}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-semibold text-foreground leading-tight">{title}</p>
              <p className="text-xs text-muted-foreground mt-1 capitalize">{subtitle}</p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      </section>
    );
  }

  let subtitle = "Cargá peso y fotos cuando quieras";
  if (info) {
    const dateLabel = format(info.nextDate, "EEEE d 'de' MMMM", { locale: es });
    subtitle =
      info.daysUntil === 1
        ? `Próximo check mañana · ${dateLabel} 📸`
        : `Próximo check en ${info.daysUntil} días · ${dateLabel} 📸`;
  }

  return (
    <section className="px-5 mt-5 max-w-2xl mx-auto">
      <SecondaryCard
        icon={<LineChart className="h-5 w-5" />}
        title="Mi Progreso"
        subtitle={subtitle}
        onClick={onOpenProgress}
      />
    </section>
  );
}
