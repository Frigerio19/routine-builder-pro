import { useEffect, useMemo, useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  Calendar as CalendarIcon, CheckCircle2, Loader2, Trash2, Pencil, AlertCircle, Clock,
  CreditCard, Ban, RotateCcw, CalendarClock, History,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from '@/components/ui/switch';
import { toast } from "sonner";
import { cn } from "@/lib/utils";
import ClientPendingNotificationBanner from "@/components/ClientPendingNotificationBanner";
import {
  ClientPayment, ClientSubscription, CycleUnit, SubscriptionChange,
  computeNextPeriod, computeStatus, confirmPayment, cycleLabel, deletePayment, updatePayment,
  getPayments, getSubscription, getSubscriptionChanges, logSubscriptionChange, parseISODate,
  paymentCoverageCycle, toISODate, findOverlaps, amountWarning, upsertSubscription, reactivateClient, reactivationBlockedDays, suspendClient,
} from "@/lib/subscriptions";
import { getClient } from "@/lib/store";
import { useBrand } from "@/contexts/BrandContext";

interface Props {
  clientId: string;
  clientName: string;
}

const CYCLE_PRESETS: { key: string; label: string; unit: CycleUnit; count: number }[] = [
  { key: "m1", label: "Mensual", unit: "month", count: 1 },
  { key: "m2", label: "Bimestral", unit: "month", count: 2 },
  { key: "m3", label: "Trimestral", unit: "month", count: 3 },
  { key: "m6", label: "Semestral", unit: "month", count: 6 },
  { key: "m12", label: "Anual", unit: "month", count: 12 },
  { key: "custom", label: "Personalizado (días)", unit: "day", count: 30 },
];

const METHODS = [
  { value: "transfer", label: "Transferencia" },
  { value: "cash", label: "Efectivo" },
  { value: "other", label: "Otro" },
];
const methodLabel = (m: string) => METHODS.find((x) => x.value === m)?.label ?? "Otro";

const FIELD_LABELS: Record<string, string> = {
  start_date: "Fecha de inicio",
  cycle: "Ciclo",
  plan: "Plan",
  amount: "Monto sugerido",
  notes: "Notas",
  due_override: "Vencimiento ajustado",
  payment_added: "Pago registrado",
  payment_edited: "Pago editado",
  payment_deleted: "Pago eliminado",
  status: "Estado",
};

const fmt = (d: Date | string, f = "d 'de' MMMM yyyy") =>
  format(typeof d === "string" ? parseISODate(d) : d, f, { locale: es });

function DateField({ value, onChange }: { value: Date; onChange: (d: Date) => void }) {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" className="w-full justify-start rounded-xl">
          <CalendarIcon className="h-4 w-4 mr-2" />
          {fmt(value)}
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-auto p-0" align="start">
        <Calendar mode="single" selected={value} onSelect={(d) => d && onChange(d)} />
      </PopoverContent>
    </Popover>
  );
}

export default function ClientSubscriptionTab({ clientId, clientName }: Props) {
  const firstName = clientName.split(" ")[0];
  const [loading, setLoading] = useState(true);
  const [sub, setSub] = useState<ClientSubscription | null>(null);
  const [payments, setPayments] = useState<ClientPayment[]>([]);
  const [changes, setChanges] = useState<SubscriptionChange[]>([]);
  const [clientStatus, setClientStatus] = useState<string>("active");
  const [busy, setBusy] = useState(false);

  // Plan form
  const [startDate, setStartDate] = useState<Date>(new Date());
  const [cycleKey, setCycleKey] = useState("m1");
  const [customDays, setCustomDays] = useState("30");
  const [amount, setAmount] = useState("");
  const [notes, setNotes] = useState("");
  const [planName, setPlanName] = useState<string>("");
  const [autoRenewPending, setAutoRenewPending] = useState(true);
  const { brand } = useBrand();
  const plans = brand.service_plans ?? [];
  const [advanceOk, setAdvanceOk] = useState(false);

  // Pay dialog
  const [payOpen, setPayOpen] = useState(false);
  const [payDate, setPayDate] = useState<Date>(new Date());
  const [payAmount, setPayAmount] = useState("");
  const [payCycles, setPayCycles] = useState("1");
  const [payMethod, setPayMethod] = useState("transfer");
  const [payNotes, setPayNotes] = useState("");

  // Edit payment
  const [editing, setEditing] = useState<ClientPayment | null>(null);
  const [eDate, setEDate] = useState<Date>(new Date());
  const [eAmount, setEAmount] = useState("");
  const [eCycles, setECycles] = useState("1");
  const [eMethod, setEMethod] = useState("transfer");
  const [eNotes, setENotes] = useState("");
  const [eManual, setEManual] = useState(false);
  const [eStart, setEStart] = useState<Date>(new Date());
  const [eEnd, setEEnd] = useState<Date>(new Date());

  // Override
  const [ovOpen, setOvOpen] = useState(false);
  const [ovDate, setOvDate] = useState<Date>(new Date());
  const [ovReason, setOvReason] = useState("");

  // Reactivate
  const [reactOpen, setReactOpen] = useState(false);

  const load = async () => {
    const [s, p, cli, ch] = await Promise.all([
      getSubscription(clientId), getPayments(clientId), getClient(clientId), getSubscriptionChanges(clientId),
    ]);
    setSub(s);
    setPayments(p);
    setChanges(ch);
    setClientStatus(cli?.status ?? "active");
    if (s) {
      setStartDate(parseISODate(s.start_date));
      const preset = CYCLE_PRESETS.find((c) => c.unit === s.cycle_unit && c.count === s.cycle_count && c.key !== "custom");
      setCycleKey(preset ? preset.key : "custom");
      setCustomDays(String(s.cycle_unit === "day" ? s.cycle_count : 30));
      setAmount(s.amount !== null ? String(s.amount) : "");
      setNotes(s.notes ?? "");
      setPlanName(s.plan_name ?? "");
      setAutoRenewPending(s.auto_renew_pending !== false);
    }
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const status = useMemo(() => computeStatus(sub, payments), [sub, payments]);

  const draftCycle = (): { unit: CycleUnit; count: number } | null => {
    const p = CYCLE_PRESETS.find((c) => c.key === cycleKey);
    if (!p) return null;
    if (p.key !== "custom") return { unit: p.unit, count: p.count };
    const n = parseInt(customDays, 10);
    return n > 0 ? { unit: "day", count: n } : null;
  };

  // Vista previa del cambio de plan
  const draftPreview = useMemo(() => {
    if (!sub) return null;
    const c = draftCycle();
    if (!c) return null;
    const draft: ClientSubscription = { ...sub, start_date: toISODate(startDate), cycle_unit: c.unit, cycle_count: c.count };
    const before = status.nextDueDate;
    const after = computeStatus(draft, payments).nextDueDate;
    if (!before || !after || toISODate(before) === toISODate(after)) return null;
    return { before, after };
  }, [sub, startDate, cycleKey, customDays, payments, status]);

  const handleSaveConfig = async () => {
    const c = draftCycle();
    if (!c) { toast.error("Duración del ciclo inválida"); return; }
    setBusy(true);
    const result = await upsertSubscription({
      client_id: clientId,
      start_date: toISODate(startDate),
      cycle_days: c.unit === "day" ? c.count : 30 * c.count,
      cycle_unit: c.unit,
      cycle_count: c.count,
      amount: amount ? Number(amount) : null,
      notes: notes.trim() || null,
      plan_name: planName || null,
      auto_renew_pending: autoRenewPending,
      currency: sub?.currency ?? "ARS",
      due_override_date: sub?.due_override_date ?? null,
      due_override_reason: sub?.due_override_reason ?? null,
    });
    if (result) {
      if (sub) {
        await logSubscriptionChange(clientId, "start_date", sub.start_date, result.start_date);
        await logSubscriptionChange(clientId, "cycle", cycleLabel(sub), cycleLabel(result));
        await logSubscriptionChange(clientId, "amount", sub.amount, result.amount);
        await logSubscriptionChange(clientId, "plan", sub.plan_name, result.plan_name);
        await logSubscriptionChange(clientId, "notes", sub.notes, result.notes);
      }
      toast.success(sub ? "Asesoría actualizada" : "Asesoría iniciada");
      window.dispatchEvent(new Event('coach-data-changed'));
      await load();
    } else toast.error("No se pudo guardar");
    setBusy(false);
  };

  const openPay = () => {
    if (!sub) { toast.error("Configurá la asesoría primero"); return; }
    setPayDate(new Date());
    setPayAmount(sub.amount !== null ? String(sub.amount) : "");
    setPayCycles("1");
    setPayMethod("transfer");
    setPayNotes("");
    setAdvanceOk(false);
    setPayOpen(true);
  };

  const isAdvance = !!sub && clientStatus !== "suspended" && status.status === "active" && status.hasPayments;
  const payPreview = sub ? computeNextPeriod(sub, payments, Math.max(1, parseInt(payCycles, 10) || 1)) : null;

  const handleConfirmPayment = async () => {
    if (!sub || !payPreview) return;
    const cycles = parseInt(payCycles, 10);
    if (!cycles || cycles < 1 || cycles > 24) { toast.error("Ciclos inválidos"); return; }
    if (isAdvance && !advanceOk) { toast.error("Confirmá que es un pago adelantado"); return; }
    const w = amountWarning(payAmount ? Number(payAmount) : null, sub.amount, cycles);
    if (w && !confirm(`${w} ¿Guardar igual?`)) return;
    setBusy(true);
    const r = await confirmPayment({
      client_id: clientId,
      payment_date: toISODate(payDate),
      period_start: payPreview.period_start,
      period_end: payPreview.period_end,
      amount: payAmount ? Number(payAmount) : null,
      currency: sub.currency || "ARS",
      notes: payNotes.trim() || null,
      cycles,
      method: payMethod,
    });
    if (r.ok) {
      await logSubscriptionChange(clientId, "payment_added", null, `${fmt(payPreview.period_start, "d MMM")} → ${fmt(payPreview.period_end, "d MMM yyyy")}`);
      toast.success(r.reactivated ? "Pago registrado · asesoría reactivada" : "Pago registrado");
      setPayOpen(false);
      await load();
    } else if ("error" in r && r.error === "duplicate_period") toast.error("Ese período ya está pagado. Revisá el historial.");
    else toast.error("No se pudo registrar el pago");
    setBusy(false);
  };

  const openEdit = (p: ClientPayment) => {
    setEditing(p);
    setEDate(parseISODate(p.payment_date));
    setEAmount(p.amount !== null ? String(p.amount) : "");
    setECycles(String(p.cycles_covered || 1));
    setEMethod(p.method || "transfer");
    setENotes(p.notes ?? "");
    setEManual(p.manual_period);
    setEStart(parseISODate(p.period_start));
    setEEnd(parseISODate(p.period_end));
  };

  const handleSaveEdit = async () => {
    if (!editing || !sub) return;
    const cycles = parseInt(eCycles, 10);
    if (!cycles || cycles < 1) { toast.error("Ciclos inválidos"); return; }
    if (eManual && eEnd < eStart) { toast.error("El fin del período no puede ser anterior al inicio"); return; }
    if (eManual) {
      const s0 = toISODate(eStart), e0 = toISODate(eEnd);
      const clash = payments.find((p) => p.id !== editing.id && p.period_start <= e0 && p.period_end >= s0);
      if (clash) {
        const next = toISODate(new Date(parseISODate(clash.period_end).getTime() + 86400000));
        toast.error(`Se superpone con el pago del ${fmt(clash.payment_date, "d MMM yyyy")} (${fmt(clash.period_start, "d MMM")} → ${fmt(clash.period_end, "d MMM")}). Proponemos arrancar el ${fmt(next, "d MMM yyyy")}.`);
        setEStart(parseISODate(next));
        return;
      }
    }
    const w = amountWarning(eAmount ? Number(eAmount) : null, sub.amount, cycles);
    if (w && !confirm(`${w} ¿Guardar igual?`)) return;
    setBusy(true);
    const res = await updatePayment(editing.id, {
      payment_date: toISODate(eDate),
      amount: eAmount ? Number(eAmount) : null,
      notes: eNotes.trim() || null,
      cycles_covered: cycles,
      method: eMethod,
      manual_period: eManual,
      ...(eManual ? { period_start: toISODate(eStart), period_end: toISODate(eEnd) } : {}),
    });
    if (res) {
      await logSubscriptionChange(clientId, "payment_edited", fmt(editing.payment_date, "d MMM yyyy"), fmt(res.payment_date, "d MMM yyyy"));
      toast.success("Pago actualizado");
      setEditing(null);
      await load();
    } else toast.error("No se pudo actualizar (¿ese período ya existe?)");
    setBusy(false);
  };

  const handleDelete = async (p: ClientPayment) => {
    if (!sub || !confirm("¿Eliminar este pago? Se recalcula el vencimiento.")) return;
    setBusy(true);
    await deletePayment(p.id);
    await logSubscriptionChange(clientId, "payment_deleted", `${fmt(p.payment_date, "d MMM yyyy")}${p.amount ? ` · ${p.amount}` : ""}`, null);
    toast.success("Pago eliminado");
    await load();
    setBusy(false);
  };

  const saveOverride = async (clear: boolean) => {
    if (!sub) return;
    if (!clear && !ovReason.trim()) { toast.error("Indicá el motivo"); return; }
    setBusy(true);
    const res = await upsertSubscription({
      ...sub,
      due_override_date: clear ? null : toISODate(ovDate),
      due_override_reason: clear ? null : ovReason.trim(),
    });
    if (res) {
      await logSubscriptionChange(clientId, "due_override", sub.due_override_date ?? "automático", clear ? "automático" : res.due_override_date, clear ? null : ovReason.trim());
      toast.success(clear ? "Vencimiento vuelve a ser automático" : "Vencimiento ajustado");
      setOvOpen(false);
      await load();
    }
    setBusy(false);
  };

  const handleSuspend = async () => {
    if (!confirm(`¿Suspender la asesoría de ${firstName}? No podrá ver su rutina hasta reactivarla.`)) return;
    setBusy(true);
    if (await suspendClient(clientId)) {
      await logSubscriptionChange(clientId, "status", "activa", "suspendida");
      toast.success("Asesoría suspendida");
      await load();
    } else toast.error("No se pudo suspender");
    setBusy(false);
  };

  const handleReactivate = async (restart: boolean) => {
    setBusy(true);
    if (restart && sub) {
      const today = toISODate(new Date());
      const res = await upsertSubscription({ ...sub, start_date: today, due_override_date: null, due_override_reason: null });
      if (res) await logSubscriptionChange(clientId, "start_date", sub.start_date, today, "Reinicio al reactivar");
    }
    if (await reactivateClient(clientId)) {
      await logSubscriptionChange(clientId, "status", "suspendida", "activa");
      toast.success("Asesoría reactivada");
      setReactOpen(false);
      await load();
    } else toast.error("No se pudo reactivar");
    setBusy(false);
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  const isSuspended = clientStatus === "suspended";
  const awaitingFirst = sub !== null && !status.hasPayments;
  const days = status.daysUntilDue ?? 0;

  const tone = isSuspended
    ? "bg-muted text-muted-foreground border-border"
    : {
        active: "bg-emerald-500/10 text-emerald-700 border-emerald-500/30",
        due_soon: "bg-amber-500/10 text-amber-700 border-amber-500/30",
        overdue: "bg-destructive/10 text-destructive border-destructive/30",
        no_subscription: "bg-muted text-muted-foreground border-border",
      }[status.status];
  const label = isSuspended ? "Suspendida" : { active: "Al día", due_soon: "Por vencer", overdue: "Vencida", no_subscription: "Sin configurar" }[status.status];
  const Icon = isSuspended ? Ban : status.status === "overdue" ? AlertCircle : status.status === "due_soon" ? Clock : CheckCircle2;
  const daysText = days < 0
    ? `Vencida hace ${Math.abs(days)} día${Math.abs(days) === 1 ? "" : "s"}`
    : days === 0 ? "Vence hoy" : `Faltan ${days} día${days === 1 ? "" : "s"}`;
  const overlaps = findOverlaps(payments.filter((p) => !sub || p.period_start >= sub.start_date || p.manual_period));
  const overlapIds = new Set(overlaps.flat().map((p) => p.id));
  const btnTone = status.status === "overdue" ? "bg-destructive text-destructive-foreground hover:bg-destructive/90" : "bg-amber-600 text-primary-foreground hover:bg-amber-600/90";
  const servicioDe = (p: ClientPayment): string => {
    const { cycle_unit: unit, cycle_count: count } = paymentCoverageCycle(p);
    const byCycle = plans.find((pl) => pl.cycle_unit === unit && pl.cycle_count === count);
    if (byCycle) return byCycle.name;
    return `Plan ${cycleLabel({ cycle_unit: unit, cycle_count: count }).toLowerCase()}`;
  };
  const coverageText = (p: ClientPayment): string =>
    `${fmt(p.period_start, "d MMM")} → ${fmt(p.period_end, "d MMM yyyy")}`;
  // ¿El período es exactamente un mes calendario? (los pagos históricos se cargan así)
  const isCalendarMonth = (p: ClientPayment): boolean => {
    const s = parseISODate(p.period_start), e = parseISODate(p.period_end);
    return s.getDate() === 1 && e.getMonth() === s.getMonth() && e.getFullYear() === s.getFullYear()
      && e.getDate() === new Date(s.getFullYear(), s.getMonth() + 1, 0).getDate();
  };
  // Pago que llega más lejos: es el período que está cubriendo la asesoría hoy.
  const latestPaid = payments.length
    ? payments.reduce((a, b) => (b.period_end > a.period_end ? b : a))
    : null;
  const selectedPlanKey = plans.find((pl) => pl.name === planName)?.id ?? "custom";
  const applyPlan = (id: string) => {
    if (id === "custom") { setPlanName(""); return; }
    const pl = plans.find((x) => x.id === id);
    if (!pl) return;
    setPlanName(pl.name);
    const preset = CYCLE_PRESETS.find((c) => c.unit === pl.cycle_unit && c.count === pl.cycle_count && c.key !== "custom");
    setCycleKey(preset ? preset.key : "custom");
    if (pl.cycle_unit === "day") setCustomDays(String(pl.cycle_count));
    if (pl.amount != null) setAmount(String(pl.amount));
  };

  return (
    <div className="space-y-6">
      <ClientPendingNotificationBanner clientId={clientId} onChange={load} />

      {/* 1. Estado */}
      {sub && status.nextDueDate && (
        <div className={cn("rounded-2xl border p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4", tone)}>
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-background/50 flex items-center justify-center shrink-0">
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="text-[10px] uppercase tracking-wider font-semibold opacity-80">
                Estado · {label}{awaitingFirst && " · esperando primer pago"}
              </p>
              <p className="text-sm font-medium mt-1">
                {sub.plan_name || `Plan ${cycleLabel(sub).toLowerCase()}`}
                {sub.amount != null && ` · ${sub.currency || "ARS"} ${sub.amount.toLocaleString("es-AR")}`}
              </p>
              {latestPaid && (
                <p className="text-xs text-muted-foreground mt-0.5">
                  {parseISODate(latestPaid.period_end) >= new Date(new Date().toDateString()) ? "Cubre" : "Cubría"} {coverageText(latestPaid)}
                </p>
              )}
              <p className="font-display text-2xl font-semibold mt-0.5">Vence el {fmt(status.nextDueDate, "d 'de' MMMM")}</p>
              <p className="text-sm opacity-90 mt-0.5">{isSuspended ? "No puede ver su rutina" : daysText}</p>
              {!isSuspended && status.status === "active" && status.lastPaidUntil && (
                <p className="text-sm font-medium mt-1">Pagado hasta el {fmt(status.lastPaidUntil, "d 'de' MMMM")} · nada pendiente</p>
              )}
              {status.manualOverride && (
                <p className="text-[11px] mt-1 inline-flex items-center gap-1 rounded-full bg-background/60 px-2 py-0.5">
                  <CalendarClock className="h-3 w-3" /> Ajustado manualmente{sub.due_override_reason ? ` · ${sub.due_override_reason}` : ""}
                </p>
              )}
            </div>
          </div>
          {isSuspended ? (
            <Button onClick={openPay} className="rounded-xl shrink-0">
              <RotateCcw className="h-4 w-4 mr-2" /> Registrar pago y reactivar
            </Button>
          ) : status.status === "active" && status.hasPayments ? (
            <button onClick={openPay} className="text-xs underline underline-offset-2 opacity-80 hover:opacity-100 shrink-0 self-start sm:self-center">
              Registrar pago adelantado
            </button>
          ) : (
            <Button onClick={openPay} className={cn("rounded-xl shrink-0", btnTone)}>
              <CreditCard className="h-4 w-4 mr-2" /> Registrar pago
            </Button>
          )}
        </div>
      )}

      {/* 3. Historial */}
      {sub && (
        <div className="rounded-2xl bg-card border border-border p-5">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold mb-3">
            Historial de pagos · {payments.length}
          </p>
          {overlaps.length > 0 && (
            <div className="mb-3 rounded-xl border border-destructive/30 bg-destructive/10 p-3 text-sm text-destructive">
              <p className="font-semibold flex items-center gap-1.5"><AlertCircle className="h-4 w-4" /> Períodos superpuestos</p>
              {overlaps.map(([a, b]) => (
                <div key={a.id + b.id} className="flex flex-wrap items-center justify-between gap-2 mt-1.5 text-xs">
                  <span>Pago {fmt(a.payment_date, "d MMM")} ({fmt(a.period_start, "d MMM")}→{fmt(a.period_end, "d MMM")}) se pisa con pago {fmt(b.payment_date, "d MMM")} ({fmt(b.period_start, "d MMM")}→{fmt(b.period_end, "d MMM")})</span>
                  <Button size="sm" variant="outline" className="h-7 rounded-lg" onClick={() => openEdit(b)}>Resolver</Button>
                </div>
              ))}
            </div>
          )}
          {payments.length === 0 ? (
            <p className="text-sm text-muted-foreground py-6 text-center">Aún no hay pagos registrados para {firstName}.</p>
          ) : (
            <div className="space-y-2">
              {payments.map((p) => (
                <div key={p.id} className={cn("flex items-center justify-between gap-3 p-3 rounded-xl border", overlapIds.has(p.id) ? "bg-destructive/5 border-destructive/40" : p.period_start < sub.start_date && !p.manual_period ? "bg-muted/20 border-dashed border-border/60 opacity-80" : "bg-muted/40 border-border/40")}>
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {fmt(p.payment_date, "d MMM yyyy")}
                      {p.amount !== null ? (
                        <span className="ml-2 font-mono-data text-primary">{p.currency} {p.amount.toLocaleString("es-AR")}</span>
                      ) : (
                        <button onClick={() => openEdit(p)} className="ml-2 text-xs rounded-full bg-amber-500/15 text-amber-700 px-2 py-0.5">Sin monto · agregar</button>
                      )}
                      {p.period_start < sub.start_date && !p.manual_period && (
                        <span className="ml-2 text-[10px] uppercase tracking-wider rounded-full bg-muted px-2 py-0.5 text-muted-foreground">Histórico</span>
                      )}
                    </p>
                    <p className="text-xs font-semibold text-foreground mt-0.5">
                      {servicioDe(p)}
                      <span className="font-normal text-muted-foreground"> · cubre {coverageText(p)}</span>
                    </p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {isCalendarMonth(p) && `Mes de ${fmt(p.period_start, "MMMM yyyy")} · `}
                      {p.cycles_covered > 1 && `${p.cycles_covered} ciclos · `}
                      {methodLabel(p.method)}
                      {p.manual_period && " · período manual"}
                      {p.notes && <span className="italic"> · {p.notes}</span>}
                    </p>
                  </div>
                  <div className="flex items-center gap-1 shrink-0">
                    <Button variant="ghost" size="icon" title="Editar pago" onClick={() => openEdit(p)} className="h-8 w-8 text-muted-foreground hover:text-primary">
                      <Pencil className="h-4 w-4" />
                    </Button>
                    <Button variant="ghost" size="icon" title="Eliminar pago" onClick={() => handleDelete(p)} disabled={busy} className="h-8 w-8 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* 4. Datos del plan */}
      <div className="rounded-2xl bg-card border border-border p-5">
        <p className="text-[10px] uppercase tracking-wider text-muted-foreground font-semibold">Configuración de asesoría</p>
        <p className="font-display text-lg font-semibold mt-0.5 mb-4">Datos del plan</p>

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 flex items-center justify-between gap-4 border-b border-border pb-4">
            <Label htmlFor="auto-renew-pending" className="text-sm">Renovación automática pendiente de cobro</Label>
            <Switch id="auto-renew-pending" checked={autoRenewPending} onCheckedChange={setAutoRenewPending} />
          </div>
          {plans.length > 0 && (
            <div className="space-y-1.5 sm:col-span-2">
              <Label className="text-xs text-muted-foreground">Plan / servicio</Label>
              <Select value={selectedPlanKey} onValueChange={applyPlan}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>
                  {plans.map((pl) => (
                    <SelectItem key={pl.id} value={pl.id}>{pl.name}{pl.amount != null ? ` · $${pl.amount.toLocaleString("es-AR")}` : ""}</SelectItem>
                  ))}
                  <SelectItem value="custom">Personalizado</SelectItem>
                </SelectContent>
              </Select>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Fecha de inicio (define el día de vencimiento)</Label>
            <DateField value={startDate} onChange={setStartDate} />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Ciclo</Label>
            <Select value={cycleKey} onValueChange={setCycleKey}>
              <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
              <SelectContent>
                {CYCLE_PRESETS.map((c) => <SelectItem key={c.key} value={c.key}>{c.label}</SelectItem>)}
              </SelectContent>
            </Select>
            {cycleKey === "custom" && (
              <Input type="number" placeholder="Días" value={customDays} onChange={(e) => setCustomDays(e.target.value)} className="rounded-xl mt-2" />
            )}
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Monto sugerido {planName && "(podés ajustarlo para esta clienta)"}</Label>
            <Input type="number" placeholder="Ej: 50000" value={amount} onChange={(e) => setAmount(e.target.value)} className="rounded-xl" />
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs text-muted-foreground">Notas internas</Label>
            <Input placeholder="Ej: paga por transferencia" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl" />
          </div>
        </div>

        {draftPreview && (
          <p className="mt-4 text-sm rounded-xl bg-primary/10 text-foreground px-3 py-2">
            El vencimiento pasa de <b>{fmt(draftPreview.before, "d MMM yyyy")}</b> a <b>{fmt(draftPreview.after, "d MMM yyyy")}</b>
          </p>
        )}

        <div className="flex flex-col sm:flex-row sm:flex-wrap sm:justify-end gap-2 mt-4">
          {sub && (
            <div className="grid grid-cols-2 sm:flex gap-2">
              <Button variant="outline" className="rounded-xl" onClick={() => {
                setOvDate(status.nextDueDate ?? new Date());
                setOvReason(sub.due_override_reason ?? "");
                setOvOpen(true);
              }}>
                <CalendarClock className="h-4 w-4 mr-2" /> Ajustar vencimiento
              </Button>
              {isSuspended ? (
                <Button variant="outline" className="rounded-xl" onClick={() => setReactOpen(true)} disabled={busy}>
                  <RotateCcw className="h-4 w-4 mr-2" /> Reactivar
                </Button>
              ) : (
                <Button variant="outline" className="rounded-xl" onClick={handleSuspend} disabled={busy}>
                  <Ban className="h-4 w-4 mr-2" /> Suspender
                </Button>
              )}
            </div>
          )}
          <Button onClick={handleSaveConfig} disabled={busy} className="rounded-xl w-full sm:w-auto">
            {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />}
            {sub ? "Guardar cambios" : "Iniciar asesoría"}
          </Button>
        </div>

        {changes.length > 0 && (
          <details className="mt-5 border-t border-border/60 pt-4">
            <summary className="text-xs font-semibold text-muted-foreground cursor-pointer inline-flex items-center gap-1.5">
              <History className="h-3.5 w-3.5" /> Registro de cambios · {changes.length}
            </summary>
            <div className="mt-3 space-y-1.5">
              {changes.map((c) => (
                <p key={c.id} className="text-xs text-muted-foreground">
                  <span className="font-mono-data">{format(new Date(c.created_at), "d MMM HH:mm", { locale: es })}</span> ·{" "}
                  <b className="text-foreground">{FIELD_LABELS[c.field] ?? c.field}</b>
                  {c.old_value && ` · ${c.old_value}`}{c.new_value && ` → ${c.new_value}`}
                  {c.reason && <span className="italic"> · {c.reason}</span>}
                </p>
              ))}
            </div>
          </details>
        )}
      </div>

      {/* Registrar pago */}
      <Dialog open={payOpen} onOpenChange={setPayOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Registrar pago · {firstName}</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Fecha del pago</Label>
              <DateField value={payDate} onChange={setPayDate} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Monto</Label>
              <Input type="number" value={payAmount} onChange={(e) => setPayAmount(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Ciclos cubiertos</Label>
              <Input type="number" min={1} max={24} value={payCycles} onChange={(e) => setPayCycles(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Método</Label>
              <Select value={payMethod} onValueChange={setPayMethod}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Notas</Label>
              <Input value={payNotes} onChange={(e) => setPayNotes(e.target.value)} className="rounded-xl" />
            </div>
          </div>
          {isAdvance && payPreview && status.lastPaidUntil && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-sm space-y-2">
              <p>Esta clienta ya está al día hasta <b>{fmt(status.lastPaidUntil)}</b>. Este pago cubrirá el período siguiente: <b>{fmt(payPreview.period_start, "d MMM")}</b> → <b>{fmt(payPreview.period_end, "d MMM yyyy")}</b>.</p>
              <label className="flex items-center gap-2 text-xs font-medium">
                <Checkbox checked={advanceOk} onCheckedChange={(v) => setAdvanceOk(!!v)} /> Sí, es un pago adelantado
              </label>
            </div>
          )}
          {payPreview && (
            <div className="rounded-xl bg-primary/10 px-3 py-2 text-sm">
              {isSuspended && <p className="font-medium mb-1">Al confirmar el pago también se reactiva su acceso.</p>}
              <p>Cubre: <b>{fmt(payPreview.period_start, "d MMM")}</b> → <b>{fmt(payPreview.period_end, "d MMM yyyy")}</b></p>
              <p>Próximo vencimiento: <b>{fmt(payPreview.next_due)}</b></p>
            </div>
          )}
          <DialogFooter>
            <Button onClick={handleConfirmPayment} disabled={busy || (isAdvance && !advanceOk)} className="rounded-xl w-full">
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Confirmar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Editar pago */}
      <Dialog open={!!editing} onOpenChange={(o) => !o && setEditing(null)}>
        <DialogContent>
          <DialogHeader><DialogTitle>Editar pago</DialogTitle></DialogHeader>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Fecha del pago</Label>
              <DateField value={eDate} onChange={setEDate} />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Monto</Label>
              <Input type="number" value={eAmount} onChange={(e) => setEAmount(e.target.value)} className="rounded-xl" />
            </div>
            <div className="space-y-1.5">
              <Label className="text-xs">Ciclos cubiertos</Label>
              <Input type="number" min={1} value={eCycles} className="rounded-xl" disabled />
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Método</Label>
              <Select value={eMethod} onValueChange={setEMethod}>
                <SelectTrigger className="rounded-xl"><SelectValue /></SelectTrigger>
                <SelectContent>{METHODS.map((m) => <SelectItem key={m.value} value={m.value}>{m.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5 col-span-2">
              <Label className="text-xs">Notas</Label>
              <Input value={eNotes} onChange={(e) => setENotes(e.target.value)} className="rounded-xl" />
            </div>
            <label className="col-span-2 flex items-center gap-2 text-sm">
              <Checkbox checked={eManual} onCheckedChange={(v) => setEManual(Boolean(v))} />
              Ajustar el período cubierto a mano (caso especial)
            </label>
            {eManual && (
              <>
                <div className="space-y-1.5"><Label className="text-xs">Desde</Label><DateField value={eStart} onChange={setEStart} /></div>
                <div className="space-y-1.5"><Label className="text-xs">Hasta</Label><DateField value={eEnd} onChange={setEEnd} /></div>
              </>
            )}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditing(null)} className="rounded-xl">Cancelar</Button>
            <Button onClick={handleSaveEdit} disabled={busy} className="rounded-xl">
              {busy && <Loader2 className="h-4 w-4 mr-2 animate-spin" />} Guardar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ajustar vencimiento */}
      <Dialog open={ovOpen} onOpenChange={setOvOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Ajustar vencimiento</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5"><Label className="text-xs">Nueva fecha de vencimiento</Label><DateField value={ovDate} onChange={setOvDate} /></div>
            <div className="space-y-1.5">
              <Label className="text-xs">Motivo</Label>
              <Input placeholder="Ej: regalo de 5 días, pausa por viaje" value={ovReason} onChange={(e) => setOvReason(e.target.value)} className="rounded-xl" />
            </div>
          </div>
          <DialogFooter className="gap-2">
            {sub?.due_override_date && (
              <Button variant="outline" onClick={() => saveOverride(true)} disabled={busy} className="rounded-xl">Volver a automático</Button>
            )}
            <Button onClick={() => saveOverride(false)} disabled={busy} className="rounded-xl">Guardar ajuste</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reactivar */}
      <Dialog open={reactOpen} onOpenChange={setReactOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>Reactivar a {firstName}</DialogTitle></DialogHeader>
          {reactivationBlockedDays(status) !== null ? (
            <>
              <p className="text-sm text-muted-foreground">
                Tiene el pago vencido hace {reactivationBlockedDays(status)} días: si mantenés la fecha, se vuelve a pausar sola. Reiniciá el ciclo desde hoy o registrá primero su pago.
              </p>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => setReactOpen(false)} disabled={busy} className="rounded-xl">Cancelar</Button>
                <Button onClick={() => handleReactivate(true)} disabled={busy} className="rounded-xl">Reiniciar desde hoy</Button>
              </DialogFooter>
            </>
          ) : (
            <>
              <p className="text-sm text-muted-foreground">
                ¿Mantener la fecha de inicio actual ({sub ? fmt(sub.start_date, "d MMM yyyy") : ""}) o reiniciar el ciclo desde hoy?
              </p>
              <DialogFooter className="gap-2">
                <Button variant="outline" onClick={() => handleReactivate(true)} disabled={busy} className="rounded-xl">Reiniciar desde hoy</Button>
                <Button onClick={() => handleReactivate(false)} disabled={busy} className="rounded-xl">Mantener fecha</Button>
              </DialogFooter>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
