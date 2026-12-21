import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import { Check, X, Loader2, BellRing } from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  PendingNotificationRow,
  confirmPaymentNotification,
  rejectPaymentNotification,
} from "@/lib/membership";
import {
  getPayments,
  getSubscription,
  confirmPayment,
  computeNextPeriod,
  parseISODate,
  toISODate,
} from "@/lib/subscriptions";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  clientId: string;
  onChange?: () => void;
}

function methodLabel(m: string): string {
  if (m === "transfer") return "Transferencia";
  if (m === "cash") return "Efectivo";
  return "Otro";
}

export default function ClientPendingNotificationBanner({ clientId, onChange }: Props) {
  const [pending, setPending] = useState<PendingNotificationRow | null>(null);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);

  const reload = async () => {
    const { data } = await supabase
      .from("payment_notifications" as any)
      .select("*")
      .eq("client_id", clientId)
      .eq("status", "pending")
      .order("notified_at", { ascending: false })
      .limit(1);
    setPending(((data as any) ?? [])[0] ?? null);
    setLoading(false);
  };

  useEffect(() => {
    reload();
    const channel = supabase
      .channel(`pending-${clientId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "payment_notifications", filter: `client_id=eq.${clientId}` },
        () => reload(),
      )
      .subscribe();
    return () => {
      supabase.removeChannel(channel);
    };
  }, [clientId]);

  const handleConfirm = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      const [sub, cliPayments] = await Promise.all([getSubscription(clientId), getPayments(clientId)]);
      if (!sub) {
        toast.error("Este cliente no tiene asesoría iniciada");
        return;
      }
      const payDate = pending.payment_date ? parseISODate(pending.payment_date) : new Date();
      const period = computeNextPeriod(sub, cliPayments, 1);
      const result = await confirmPayment({
        client_id: clientId,
        payment_date: pending.payment_date || toISODate(new Date()),
        period_start: period.period_start,
        period_end: period.period_end,
        amount: sub.amount ?? null,
        currency: sub.currency || "ARS",
        notes: pending.reference ? `Notif: ${pending.reference}` : null,
        method: pending.method,
      });
      if (result.ok) {
        await confirmPaymentNotification(pending.id, result.id);
        toast.success(result.reactivated ? "Pago confirmado · asesoría reactivada" : "Pago confirmado");
        // Notify client via push
        import("@/lib/push").then(({ sendPushToClient }) =>
          sendPushToClient(clientId, "Pago confirmado ✅", "Tu coach confirmó la recepción de tu pago", "/c/")
        );
        await reload();
        onChange?.();
      } else if ("error" in result && result.error === "duplicate_period") {
        toast.error("Ese período ya está pagado");
      } else {
        toast.error("No se pudo registrar el pago");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleReject = async () => {
    if (!pending) return;
    const reason = window.prompt("Motivo del rechazo (opcional):") ?? undefined;
    setBusy(true);
    try {
      await rejectPaymentNotification(pending.id, reason || undefined);
      toast.success("Notificación rechazada");
      await reload();
      onChange?.();
    } finally {
      setBusy(false);
    }
  };

  if (loading || !pending) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-2xl border border-sky-500/30 bg-sky-500/5 p-4 flex items-center justify-between gap-3 flex-wrap"
    >
      <div className="flex items-start gap-3 min-w-0 flex-1">
        <div className="h-9 w-9 rounded-lg bg-sky-500/15 text-sky-600 flex items-center justify-center shrink-0">
          <BellRing className="h-4 w-4" />
        </div>
        <div className="min-w-0">
          <p className="font-display font-semibold text-sm">El cliente notificó un pago</p>
          <p className="text-xs text-muted-foreground mt-0.5">
            {format(parseISO(pending.notified_at), "d MMM HH:mm", { locale: es })} · {methodLabel(pending.method)}
            {pending.payment_date && ` · pagó ${format(parseISO(pending.payment_date), "d MMM", { locale: es })}`}
          </p>
          {pending.reference && (
            <p className="text-xs text-muted-foreground mt-0.5 italic">"{pending.reference}"</p>
          )}
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          onClick={handleReject}
          disabled={busy}
          className="h-8 rounded-lg text-xs"
        >
          <X className="h-3.5 w-3.5 mr-1" /> Rechazar
        </Button>
        <Button
          size="sm"
          onClick={handleConfirm}
          disabled={busy}
          className="h-8 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs"
        >
          {busy ? (
            <Loader2 className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <>
              <Check className="h-3.5 w-3.5 mr-1" /> Confirmar pago
            </>
          )}
        </Button>
      </div>
    </motion.div>
  );
}
