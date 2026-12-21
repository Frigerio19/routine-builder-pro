import { useEffect, useMemo, useState } from "react";
import { format, differenceInCalendarDays, parseISO, addDays } from "date-fns";
import { es } from "date-fns/locale";
import {
  CreditCard,
  ShieldCheck,
  AlertTriangle,
  Hourglass,
  Send,
  Loader2,
  ArrowLeft,
  Calendar,
  Repeat,
  DollarSign,
} from "lucide-react";
import { toast } from "sonner";
import {
  MembershipData,
  getMembershipByToken,
  notifyPaymentByToken,
} from "@/lib/membership";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";

interface Props {
  token: string;
  clientId: string;
  brandName?: string | null;
  onBack: () => void;
}

type FacingState =
  | { kind: "active"; daysLeft: number; nextDue: Date }
  | { kind: "warn3"; daysLeft: number; nextDue: Date }
  | { kind: "warn1"; daysLeft: number; nextDue: Date }
  | { kind: "today"; nextDue: Date }
  | { kind: "overdue"; daysLate: number; nextDue: Date }
  | { kind: "review" }
  | { kind: "none" };

function computeNextDue(sub: MembershipData["subscription"], payments: MembershipData["payments"]): Date | null {
  if (!sub) return null;
  if (payments && payments.length > 0) {
    const sorted = [...payments].sort((a, b) => b.period_end.localeCompare(a.period_end));
    return addDays(parseISO(sorted[0].period_end), 1);
  }
  return addDays(parseISO(sub.start_date), sub.cycle_days);
}

function deriveState(data: MembershipData): FacingState {
  if (data.pending_notification?.status === "pending") return { kind: "review" };
  if (!data.subscription) return { kind: "none" };
  const nextDue = data.next_due ? parseISO(data.next_due) : computeNextDue(data.subscription, data.payments);
  if (!nextDue) return { kind: "none" };
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const days = differenceInCalendarDays(nextDue, today);
  if (days < 0) return { kind: "overdue", daysLate: Math.abs(days), nextDue };
  if (days === 0) return { kind: "today", nextDue };
  if (days === 1) return { kind: "warn1", daysLeft: 1, nextDue };
  if (days <= (data.due_soon_days ?? 7)) return { kind: "warn3", daysLeft: days, nextDue };
  return { kind: "active", daysLeft: days, nextDue };
}

function visualFor(state: FacingState) {
  switch (state.kind) {
    case "active":
      return {
        gradient: "from-emerald-500/90 via-emerald-500 to-emerald-600",
        icon: <ShieldCheck className="h-6 w-6" />,
        title: "Plan activo",
        subtitle: `Próximo vencimiento en ${state.daysLeft} días`,
        dateLabel: format(state.nextDue, "d 'de' MMMM", { locale: es }),
      };
    case "warn3":
      return {
        gradient: "from-amber-500/90 via-amber-500 to-amber-600",
        icon: <Hourglass className="h-6 w-6" />,
        title: `Vence en ${state.daysLeft} días`,
        subtitle: "Recordá hacer el pago para no interrumpir tu plan",
        dateLabel: format(state.nextDue, "d 'de' MMMM", { locale: es }),
      };
    case "warn1":
      return {
        gradient: "from-amber-600 via-amber-500 to-orange-500",
        icon: <AlertTriangle className="h-6 w-6" />,
        title: "Vence mañana",
        subtitle: "Hacé el pago para seguir sin interrupciones",
        dateLabel: format(state.nextDue, "d 'de' MMMM", { locale: es }),
      };
    case "today":
      return {
        gradient: "from-orange-500 via-orange-500 to-red-500",
        icon: <AlertTriangle className="h-6 w-6" />,
        title: "Vence hoy",
        subtitle: "Es momento de renovar — notificá tu pago",
        dateLabel: format(state.nextDue, "d 'de' MMMM", { locale: es }),
      };
    case "overdue":
      return {
        gradient: "from-red-500 via-red-500 to-red-700",
        icon: <AlertTriangle className="h-6 w-6" />,
        title: "Plan vencido",
        subtitle: `Hace ${state.daysLate} día${state.daysLate === 1 ? "" : "s"}. Renová para continuar`,
        dateLabel: format(state.nextDue, "d 'de' MMMM", { locale: es }),
      };
    case "review":
      return {
        gradient: "from-sky-500 via-sky-500 to-blue-600",
        icon: <Hourglass className="h-6 w-6" />,
        title: "Pago en revisión",
        subtitle: "Te avisamos apenas se acredite",
        dateLabel: "",
      };
    default:
      return {
        gradient: "from-zinc-400 to-zinc-500",
        icon: <CreditCard className="h-6 w-6" />,
        title: "Membresía",
        subtitle: "—",
        dateLabel: "",
      };
  }
}

export default function MembershipView({ token, clientId, brandName, onBack }: Props) {
  const [data, setData] = useState<MembershipData | null>(null);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    const res = await getMembershipByToken(token);
    setData(res);
    setLoading(false);
  };

  useEffect(() => {
    reload();
  }, [token]);

  useEffect(() => {
    if (!clientId) return;
    const channel = supabase
      .channel(`membership-view-${clientId}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_notifications", filter: `client_id=eq.${clientId}` }, () => reload())
      .on("postgres_changes", { event: "*", schema: "public", table: "client_payments", filter: `client_id=eq.${clientId}` }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId]);

  const state = useMemo<FacingState>(() => (data ? deriveState(data) : { kind: "none" }), [data]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!data || !data.enabled_for_client) {
    return (
      <div
        className="min-h-screen bg-background"
        style={{ paddingBottom: "calc(8rem + env(safe-area-inset-bottom))" }}
      >
        <Header onBack={onBack} />
        <div className="px-5 mt-10 max-w-md mx-auto text-center">
          <div className="w-14 h-14 mx-auto rounded-full bg-muted flex items-center justify-center mb-3">
            <CreditCard className="h-6 w-6 text-muted-foreground" />
          </div>
          <h2 className="font-display text-xl font-semibold">Tu membresía</h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            Tu coach todavía no activó la gestión de membresía digital. Para consultas sobre tu plan, contactá a {brandName?.split(" ")[0] || "tu coach"}.
          </p>
        </div>
      </div>
    );
  }

  const sub = data.subscription;
  const payments = data.payments ?? [];
  const v = visualFor(state);
  const showNotifyButton =
    state.kind === "warn3" || state.kind === "warn1" || state.kind === "today" || state.kind === "overdue";

  const nextDue = computeNextDue(sub, payments);

  return (
    <div
      className="min-h-screen bg-background"
      style={{ paddingBottom: "calc(8rem + env(safe-area-inset-bottom))" }}
    >
      <Header onBack={onBack} />

      {/* Hero status card */}
      <section className="px-5 max-w-2xl mx-auto">
        <div className={`relative overflow-hidden rounded-3xl shadow-studio-elevated bg-gradient-to-br ${v.gradient} text-white p-6`}>
          <div className="absolute -top-12 -right-12 w-40 h-40 rounded-full bg-white/10 blur-2xl" />
          <div className="absolute -bottom-16 -left-12 w-48 h-48 rounded-full bg-white/5 blur-3xl" />
          <div className="relative">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-sm flex items-center justify-center">
                {v.icon}
              </div>
              <p className="text-[11px] uppercase tracking-[0.18em] opacity-90 font-medium">
                Estado de tu plan
              </p>
            </div>
            <h1 className="font-display text-3xl font-semibold mt-4 leading-tight">{v.title}</h1>
            <p className="text-sm opacity-90 mt-1.5">{v.subtitle}</p>
            {v.dateLabel && (
              <p className="text-xs opacity-80 mt-3 font-mono-data">{v.dateLabel}</p>
            )}
          </div>
        </div>
      </section>

      {/* Datos del plan */}
      {sub && (
        <section className="px-5 mt-5 max-w-2xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-2">
            Datos del plan
          </p>
          <div className="rounded-2xl bg-card border border-border/60 divide-y divide-border/40 overflow-hidden">
            <InfoRow
              icon={<Calendar className="h-4 w-4" />}
              label="Fecha de alta"
              value={format(parseISO(sub.start_date), "d MMM yyyy", { locale: es })}
            />
            {nextDue && (
              <InfoRow
                icon={<Calendar className="h-4 w-4" />}
                label="Próximo vencimiento"
                value={format(nextDue, "d MMM yyyy", { locale: es })}
              />
            )}
            <InfoRow
              icon={<Repeat className="h-4 w-4" />}
              label="Ciclo"
              value={sub.cycle_label ?? `${sub.cycle_days} días`}
            />
            {sub.amount != null && (
              <InfoRow
                icon={<DollarSign className="h-4 w-4" />}
                label="Valor"
                value={`${sub.currency || "ARS"} ${Number(sub.amount).toLocaleString("es-AR")}`}
              />
            )}
          </div>
        </section>
      )}

      {/* Datos de transferencia */}
      {data.payment_instructions && (
        <section className="px-5 mt-5 max-w-2xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-2">
            Datos de transferencia
          </p>
          <div className="rounded-2xl bg-accent/20 border border-accent/30 p-4">
            <p className="text-sm text-foreground/90 whitespace-pre-wrap font-mono-data">
              {data.payment_instructions}
            </p>
          </div>
        </section>
      )}

      {/* Historial */}
      {payments.length > 0 && (
        <section className="px-5 mt-5 max-w-2xl mx-auto">
          <p className="text-[11px] uppercase tracking-[0.15em] text-muted-foreground font-medium mb-2">
            Historial de pagos
          </p>
          <div className="rounded-2xl bg-card border border-border/60 divide-y divide-border/40 overflow-hidden">
            {payments.map((p) => (
              <div key={p.id} className="flex items-center justify-between px-4 py-3 text-sm">
                <div className="min-w-0">
                  <p className="font-medium text-foreground">
                    {format(parseISO(p.payment_date), "d MMM yyyy", { locale: es })}
                  </p>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    Cubre {format(parseISO(p.period_start), "d MMM", { locale: es })} –{" "}
                    {format(parseISO(p.period_end), "d MMM", { locale: es })}
                  </p>
                </div>
                {p.amount != null && (
                  <span className="font-mono-data text-xs text-muted-foreground shrink-0 ml-3">
                    ${Number(p.amount).toLocaleString("es-AR")}
                  </span>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pago en revisión */}
      {state.kind === "review" && data.pending_notification && (
        <section className="px-5 mt-5 max-w-2xl mx-auto">
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-4">
            <p className="text-sm font-semibold text-sky-700 dark:text-sky-400">Pago en revisión</p>
            <p className="text-xs text-muted-foreground mt-1">
              Notificado el {format(parseISO(data.pending_notification.notified_at), "d MMM yyyy", { locale: es })} ·{" "}
              {methodLabel(data.pending_notification.method)}
            </p>
            {data.pending_notification.reference && (
              <p className="text-xs text-muted-foreground mt-1">Ref: {data.pending_notification.reference}</p>
            )}
          </div>
        </section>
      )}

      {/* Notificar pago */}
      {showNotifyButton && (
        <NotifyPaymentSection token={token} clientId={clientId} onAfterNotify={reload} />
      )}
    </div>
  );
}

function Header({ onBack }: { onBack: () => void }) {
  return (
    <div className="px-5 pt-6 pb-4 flex items-center gap-3 max-w-2xl mx-auto">
      <button
        onClick={onBack}
        className="w-10 h-10 rounded-full bg-card border border-border/60 flex items-center justify-center active:scale-95 transition-transform"
        aria-label="Volver"
      >
        <ArrowLeft className="h-5 w-5 text-foreground" />
      </button>
      <div>
        <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-medium">
          Tu membresía
        </p>
        <h2 className="font-display text-xl font-semibold leading-tight">Plan y renovación</h2>
      </div>
    </div>
  );
}

function InfoRow({ icon, label, value }: { icon: React.ReactNode; label: string; value: string }) {
  return (
    <div className="flex items-center gap-3 px-4 py-3">
      <div className="w-8 h-8 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
        {icon}
      </div>
      <span className="text-sm text-muted-foreground flex-1">{label}</span>
      <span className="text-sm font-medium text-foreground">{value}</span>
    </div>
  );
}

function methodLabel(m: string): string {
  if (m === "transfer") return "Transferencia";
  if (m === "cash") return "Efectivo";
  return "Otro";
}

function NotifyPaymentSection({ token, clientId, onAfterNotify }: { token: string; clientId: string; onAfterNotify: () => void }) {
  const [showForm, setShowForm] = useState(false);
  const [paymentDate, setPaymentDate] = useState<string>(format(new Date(), "yyyy-MM-dd"));
  const [method, setMethod] = useState<string>("transfer");
  const [reference, setReference] = useState<string>("");
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      const res = await notifyPaymentByToken(token, paymentDate || null, method, reference || null);
      if (res.error === "already_pending") {
        toast.info("Ya tenés un pago en revisión");
      } else if (res.error) {
        toast.error("No pudimos registrar tu notificación");
      } else {
        toast.success("¡Pago notificado! Te avisamos cuando se confirme ✨");
        // Notify coach via push
        const { sendPushToCoachOfClient } = await import("@/lib/push");
        sendPushToCoachOfClient(clientId, "Nuevo pago notificado 💸", "Un cliente reportó un pago — revisalo", "/clients");
        setShowForm(false);
        onAfterNotify();
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <section className="px-5 mt-5 max-w-2xl mx-auto">
      {!showForm ? (
        <Button
          onClick={() => setShowForm(true)}
          className="w-full rounded-2xl h-12 text-sm font-semibold shadow-studio"
        >
          <CreditCard className="h-4 w-4 mr-2" />
          Notificar pago realizado
        </Button>
      ) : (
        <div className="rounded-2xl border border-border/60 bg-card p-4 space-y-3">
          <p className="font-display text-base font-semibold">Notificar pago</p>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Fecha de pago</label>
            <Input
              type="date"
              value={paymentDate}
              onChange={(e) => setPaymentDate(e.target.value)}
              className="h-10 mt-1 rounded-xl"
            />
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Método</label>
            <select
              value={method}
              onChange={(e) => setMethod(e.target.value)}
              className="w-full h-10 mt-1 rounded-xl border border-input bg-background px-3 text-sm"
            >
              <option value="transfer">Transferencia</option>
              <option value="cash">Efectivo</option>
              <option value="other">Otro</option>
            </select>
          </div>
          <div>
            <label className="text-xs font-medium text-muted-foreground">Referencia (opcional)</label>
            <Textarea
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="Ej: transferí desde Mercado Pago"
              rows={2}
              className="mt-1 rounded-xl text-sm"
            />
          </div>
          <div className="flex gap-2 pt-1">
            <Button
              variant="outline"
              onClick={() => setShowForm(false)}
              className="flex-1 rounded-xl"
              disabled={submitting}
            >
              Cancelar
            </Button>
            <Button onClick={handleSubmit} disabled={submitting} className="flex-1 rounded-xl">
              {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
              Enviar
            </Button>
          </div>
        </div>
      )}
    </section>
  );
}
