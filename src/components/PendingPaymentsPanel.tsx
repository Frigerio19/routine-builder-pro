import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Check, X, Loader2, BellRing, ArrowRight } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { Client } from "@/types";
import {
  PendingNotificationRow,
  getPendingPaymentNotifications,
  confirmPaymentNotification,
  rejectPaymentNotification,
} from "@/lib/membership";
import {
  getAllPayments,
  getAllSubscriptions,
  confirmPayment,
  computeNextPeriod,
  parseISODate,
  toISODate,
} from "@/lib/subscriptions";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  clients: Client[];
  onChange?: () => void;
}

function methodLabel(m: string): string {
  if (m === "transfer") return "Transferencia";
  if (m === "cash") return "Efectivo";
  return "Otro";
}

export default function PendingPaymentsPanel({ clients, onChange }: Props) {
  const navigate = useNavigate();
  const [items, setItems] = useState<PendingNotificationRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const [open, setOpen] = useState(false);

  const reload = async () => {
    const data = await getPendingPaymentNotifications();
    setItems(data);
    setLoading(false);
  };

  useEffect(() => {
    reload();
    const channel = supabase
      .channel("payment-notifications-coach")
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_notifications" }, () => reload())
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  const handleConfirm = async (n: PendingNotificationRow) => {
    setBusy(n.id);
    try {
      const [subs, payments] = await Promise.all([getAllSubscriptions(), getAllPayments()]);
      const sub = subs.find((s) => s.client_id === n.client_id);
      if (!sub) {
        toast.error("Este cliente no tiene asesoría iniciada");
        return;
      }
      const cliPayments = payments.filter((p) => p.client_id === n.client_id);
      const payDate = n.payment_date ? parseISODate(n.payment_date) : new Date();
      const period = computeNextPeriod(sub, cliPayments, 1);
      const result = await confirmPayment({
        client_id: n.client_id,
        payment_date: n.payment_date || toISODate(new Date()),
        period_start: period.period_start,
        period_end: period.period_end,
        amount: sub.amount ?? null,
        currency: sub.currency || "ARS",
        notes: n.reference ? `Notif: ${n.reference}` : null,
        method: n.method,
      });
      if (result.ok) {
        await confirmPaymentNotification(n.id, result.id);
        toast.success(result.reactivated ? "Pago confirmado · asesoría reactivada" : "Pago confirmado");
        await reload();
        onChange?.();
      } else if (("error" in result && result.error === "duplicate_period")) {
        toast.error("Ese período ya está pagado");
      } else {
        toast.error("No se pudo registrar el pago");
      }
    } finally {
      setBusy(null);
    }
  };

  const handleReject = async (n: PendingNotificationRow) => {
    const reason = window.prompt("Motivo del rechazo (opcional):") ?? undefined;
    setBusy(n.id);
    try {
      await rejectPaymentNotification(n.id, reason || undefined);
      toast.success("Notificación rechazada");
      await reload();
      onChange?.();
    } finally {
      setBusy(null);
    }
  };

  if (loading) return null;

  const count = items.length;
  const hasItems = count > 0;

  return (
    <>
      <motion.button
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        onClick={() => hasItems && setOpen(true)}
        disabled={!hasItems}
        className={`mb-6 w-full text-left rounded-2xl border p-5 transition-all group ${
          hasItems
            ? "border-sky-500/30 bg-sky-500/5 hover:bg-sky-500/10 hover:shadow-studio cursor-pointer"
            : "border-border/40 bg-card cursor-default opacity-70"
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`h-12 w-12 rounded-xl flex items-center justify-center shrink-0 ${
              hasItems ? "bg-sky-500/15 text-sky-600" : "bg-muted text-muted-foreground"
            }`}
          >
            <BellRing className="h-5 w-5" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display text-sm font-medium text-foreground/80">
              Clientes pendientes de pago
            </p>
            <p className="font-display text-3xl font-semibold font-mono-data leading-none mt-1">
              {count}
            </p>
            <p className="text-xs text-muted-foreground mt-1.5">
              {hasItems
                ? `${count === 1 ? "Notificación" : "Notificaciones"} esperando tu confirmación`
                : "No hay pagos por confirmar"}
            </p>
          </div>
          {hasItems && (
            <ArrowRight className="h-4 w-4 text-sky-600/60 group-hover:translate-x-0.5 transition-transform" />
          )}
        </div>
      </motion.button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 z-50 bg-background/70 backdrop-blur-sm flex items-center justify-center p-4"
            onClick={() => setOpen(false)}
          >
            <motion.div
              initial={{ y: 30, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={{ y: 20, opacity: 0 }}
              className="bg-card rounded-2xl shadow-studio-elevated max-w-2xl w-full max-h-[85vh] flex flex-col overflow-hidden"
              onClick={(e) => e.stopPropagation()}
            >
              <div className="flex items-center justify-between px-5 py-4 border-b border-border/50">
                <div>
                  <h2 className="font-display text-lg font-semibold">Clientes pendientes de pago</h2>
                  <p className="text-xs text-muted-foreground mt-0.5">
                    {count} {count === 1 ? "notificación" : "notificaciones"} por confirmar
                  </p>
                </div>
                <button
                  onClick={() => setOpen(false)}
                  className="p-1.5 rounded-full hover:bg-muted transition-colors"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-border/40">
                {items.map((n) => {
                  const client = clients.find((c) => c.id === n.client_id);
                  return (
                    <div
                      key={n.id}
                      className="px-5 py-4 flex items-center justify-between gap-3 flex-wrap hover:bg-muted/30 transition-colors"
                    >
                      <div
                        className="min-w-0 flex-1 cursor-pointer"
                        onClick={() => {
                          setOpen(false);
                          navigate(`/studio/clients/${n.client_id}?tab=subscription`);
                        }}
                      >
                        <p className="font-medium text-sm">{client?.name || "Cliente"}</p>
                        <p className="text-xs text-muted-foreground mt-0.5">
                          Notificó el {format(parseISO(n.notified_at), "d MMM HH:mm", { locale: es })} ·{" "}
                          {methodLabel(n.method)}
                          {n.payment_date &&
                            ` · pagó ${format(parseISO(n.payment_date), "d MMM", { locale: es })}`}
                        </p>
                        {n.reference && (
                          <p className="text-xs text-muted-foreground mt-0.5 italic">"{n.reference}"</p>
                        )}
                      </div>
                      <div className="flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleReject(n)}
                          disabled={busy === n.id}
                          className="h-8 rounded-lg text-xs"
                        >
                          <X className="h-3.5 w-3.5 mr-1" /> Rechazar
                        </Button>
                        <Button
                          size="sm"
                          onClick={() => handleConfirm(n)}
                          disabled={busy === n.id}
                          className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
                        >
                          {busy === n.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <>
                              <Check className="h-3.5 w-3.5 mr-1" /> Confirmar
                            </>
                          )}
                        </Button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
