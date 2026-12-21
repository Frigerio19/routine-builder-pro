import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { format, differenceInCalendarDays, parseISO, addDays } from "date-fns";
import { es } from "date-fns/locale";
import { CreditCard, ChevronRight, ShieldCheck, AlertTriangle, Hourglass, X, Send, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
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
  // Sin pagos confirmados: el cliente debe notificar el primer pago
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

export default function MembershipCard({ token, clientId }: Props) {
  const [data, setData] = useState<MembershipData | null>(null);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);

  const reload = async () => {
    const res = await getMembershipByToken(token);
    setData(res);
    setLoading(false);
  };

  useEffect(() => {
    reload();
  }, [token]);

  // Realtime: refresh when payments or notifications change for this client
  useEffect(() => {
    if (!clientId) return;
    const channel = supabase
      .channel(`membership-${clientId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_notifications", filter: `client_id=eq.${clientId}` },
        () => reload(),
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "client_payments", filter: `client_id=eq.${clientId}` },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId]);

  const state = useMemo<FacingState>(() => (data ? deriveState(data) : { kind: "none" }), [data]);

  if (loading) return null;
  if (!data || !data.enabled_for_client || state.kind === "none") return null;

  const visual = visualFor(state);

  return (
    <>
      <section className="px-5 mt-5 max-w-2xl mx-auto">
        <button
          onClick={() => setOpen(true)}
          className={`group w-full text-left rounded-2xl border p-4 shadow-studio hover:shadow-studio-card active:scale-[0.99] transition-all ${visual.bg}`}
        >
          <div className="flex items-start gap-3">
            <div className={`w-10 h-10 rounded-full flex items-center justify-center shrink-0 ${visual.icon}`}>
              {visual.iconNode}
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-display font-semibold text-foreground leading-tight">{visual.title}</p>
              <p className="text-xs text-muted-foreground mt-1">{visual.subtitle}</p>
            </div>
            <ChevronRight className="h-5 w-5 text-muted-foreground shrink-0 mt-1 group-hover:translate-x-0.5 transition-transform" />
          </div>
        </button>
      </section>

      {/* En body: dentro del portal la barra de navegación quedaba encima y tapaba el botón */}
      {createPortal(
        <AnimatePresence>
          {open && (
            <DetailsModal
              data={data}
              state={state}
              token={token}
              onClose={() => setOpen(false)}
              onAfterNotify={reload}
            />
          )}
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}

function visualFor(state: FacingState) {
  switch (state.kind) {
    case "active":
      return {
        bg: "bg-emerald-500/8 border-emerald-500/25",
        icon: "bg-emerald-500/15 text-emerald-600",
        iconNode: <ShieldCheck className="h-5 w-5" />,
        title: "Plan activo",
        subtitle: `Próximo vencimiento en ${state.daysLeft} días · ${format(state.nextDue, "d MMM", { locale: es })}`,
      };
    case "warn3":
      return {
        bg: "bg-amber-500/8 border-amber-500/25",
        icon: "bg-amber-500/15 text-amber-600",
        iconNode: <Hourglass className="h-5 w-5" />,
        title: `Tu plan vence en ${state.daysLeft} días`,
        subtitle: `Recordá hacer el pago para no interrumpir tu plan · ${format(state.nextDue, "d MMM", { locale: es })}`,
      };
    case "warn1":
      return {
        bg: "bg-amber-500/15 border-amber-500/40",
        icon: "bg-amber-500/25 text-amber-700 dark:text-amber-400",
        iconNode: <AlertTriangle className="h-5 w-5" />,
        title: "Tu plan vence mañana",
        subtitle: "Hacé el pago para seguir viendo tu rutina sin interrupciones",
      };
    case "today":
      return {
        bg: "bg-amber-500/15 border-amber-500/40",
        icon: "bg-amber-500/25 text-amber-700 dark:text-amber-400",
        iconNode: <AlertTriangle className="h-5 w-5" />,
        title: "Tu plan vence hoy",
        subtitle: "Es momento de renovar — notificá tu pago al coach",
      };
    case "overdue":
      return {
        bg: "bg-destructive/10 border-destructive/30",
        icon: "bg-destructive/20 text-destructive",
        iconNode: <AlertTriangle className="h-5 w-5" />,
        title: "Plan inactivo",
        subtitle: `Vencido hace ${state.daysLate} día${state.daysLate === 1 ? "" : "s"}. Renová para continuar`,
      };
    case "review":
      return {
        bg: "bg-sky-500/10 border-sky-500/30",
        icon: "bg-sky-500/20 text-sky-600",
        iconNode: <Hourglass className="h-5 w-5" />,
        title: "Pago en revisión",
        subtitle: "Estamos confirmando tu pago. Te avisamos apenas se acredite",
      };
    default:
      return {
        bg: "bg-card border-border",
        icon: "bg-muted text-muted-foreground",
        iconNode: <CreditCard className="h-5 w-5" />,
        title: "Membresía",
        subtitle: "—",
      };
  }
}

// ─────────────── Details modal ───────────────

function DetailsModal({
  data,
  state,
  token,
  onClose,
  onAfterNotify,
}: {
  data: MembershipData;
  state: FacingState;
  token: string;
  onClose: () => void;
  onAfterNotify: () => void;
}) {
  const sub = data.subscription;
  const payments = data.payments ?? [];
  const showNotifyButton =
    state.kind === "warn3" ||
    state.kind === "warn1" ||
    state.kind === "today" ||
    state.kind === "overdue";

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
        onAfterNotify();
        onClose();
      }
    } finally {
      setSubmitting(false);
    }
  };

  const nextDue = computeNextDue(sub, payments);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
      className="fixed inset-0 z-[70] bg-background/70 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-6"
      onClick={onClose}
    >
      <motion.div
        initial={{ y: 40, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        exit={{ y: 30, opacity: 0 }}
        transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
        className="w-full sm:max-w-md bg-card sm:rounded-3xl rounded-t-3xl shadow-studio-elevated overflow-hidden max-h-[90dvh] flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
          <h2 className="font-display text-lg font-semibold">Mi membresía</h2>
          <button onClick={onClose} className="p-1 rounded-full hover:bg-muted transition-colors">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Status */}
          <div className={`rounded-2xl border p-3 ${visualFor(state).bg}`}>
            <p className="font-display font-semibold text-sm">{visualFor(state).title}</p>
            <p className="text-xs text-muted-foreground mt-0.5">{visualFor(state).subtitle}</p>
          </div>

          {/* Datos de membresía */}
          {sub && (
            <div className="rounded-2xl border border-border/50 divide-y divide-border/40">
              <Row label="Fecha de alta" value={format(parseISO(sub.start_date), "d MMM yyyy", { locale: es })} />
              {nextDue && (
                <Row label="Próximo vencimiento" value={format(nextDue, "d MMM yyyy", { locale: es })} />
              )}
              <Row label="Ciclo" value={sub.cycle_label ?? `${sub.cycle_days} días`} />
              {sub.amount != null && (
                <Row
                  label="Valor"
                  value={`${sub.currency || "ARS"} ${Number(sub.amount).toLocaleString("es-AR")}`}
                />
              )}
            </div>
          )}

          {/* Datos de transferencia */}
          {data.payment_instructions && (
            <div className="rounded-2xl bg-accent/20 border border-accent/30 p-3">
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium mb-1">
                Datos de transferencia
              </p>
              <p className="text-sm text-foreground/90">
                <span className="font-medium">Alias: </span>
                <span className="font-mono-data whitespace-pre-wrap">{data.payment_instructions}</span>
              </p>
            </div>
          )}

          {/* Últimos pagos */}
          {payments.length > 0 && (
            <div>
              <p className="text-[11px] uppercase tracking-wider text-muted-foreground font-medium mb-2">
                Últimos pagos
              </p>
              <div className="rounded-2xl border border-border/50 divide-y divide-border/40">
                {payments.slice(0, 3).map((p) => (
                  <div key={p.id} className="flex items-center justify-between px-3 py-2.5 text-sm">
                    <div>
                      <p className="font-medium">{format(parseISO(p.payment_date), "d MMM yyyy", { locale: es })}</p>
                      <p className="text-[11px] text-muted-foreground">
                        Cubre {format(parseISO(p.period_start), "d MMM", { locale: es })} –{" "}
                        {format(parseISO(p.period_end), "d MMM", { locale: es })}
                      </p>
                    </div>
                    {p.amount != null && (
                      <span className="font-mono-data text-xs text-muted-foreground">
                        ${Number(p.amount).toLocaleString("es-AR")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Pago en revisión */}
          {state.kind === "review" && data.pending_notification && (
            <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3">
              <p className="text-sm font-medium text-sky-700 dark:text-sky-400">Pago en revisión</p>
              <p className="text-xs text-muted-foreground mt-1">
                Notificado el {format(parseISO(data.pending_notification.notified_at), "d MMM yyyy", { locale: es })} ·{" "}
                {methodLabel(data.pending_notification.method)}
              </p>
              {data.pending_notification.reference && (
                <p className="text-xs text-muted-foreground mt-1">Ref: {data.pending_notification.reference}</p>
              )}
            </div>
          )}

          {/* Form de notificación */}
          {showNotifyButton && showForm && (
            <div className="rounded-2xl border border-border/60 p-3 space-y-3 bg-muted/30">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Fecha de pago</label>
                <Input
                  type="date"
                  value={paymentDate}
                  onChange={(e) => setPaymentDate(e.target.value)}
                  className="h-9 mt-1 rounded-lg"
                />
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Método</label>
                <select
                  value={method}
                  onChange={(e) => setMethod(e.target.value)}
                  className="w-full h-9 mt-1 rounded-lg border border-input bg-background px-3 text-sm"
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
                  className="mt-1 rounded-lg text-sm"
                />
              </div>
              <Button onClick={handleSubmit} disabled={submitting} className="w-full rounded-xl">
                {submitting ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Enviar notificación
              </Button>
            </div>
          )}
        </div>

        {showNotifyButton && !showForm && (
          <div
            className="border-t border-border/50 p-4"
            style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}
          >
            <Button onClick={() => setShowForm(true)} className="w-full rounded-xl h-11">
              <CreditCard className="h-4 w-4 mr-2" />
              Notificar pago realizado
            </Button>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between px-3 py-2.5 text-sm">
      <span className="text-muted-foreground">{label}</span>
      <span className="font-medium text-foreground">{value}</span>
    </div>
  );
}

function methodLabel(m: string): string {
  if (m === "transfer") return "Transferencia";
  if (m === "cash") return "Efectivo";
  return "Otro";
}
