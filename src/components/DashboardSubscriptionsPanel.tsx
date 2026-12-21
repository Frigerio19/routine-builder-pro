import { useCoachRefresh } from "@/hooks/useCoachRefresh";
import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import {
  AlertCircle,
  Clock,
  CheckCircle2,
  CreditCard,
  Check,
  Loader2,
  Search,
  ArrowUpDown,
  ArrowUp,
  ArrowDown,
  Ban,
  RotateCcw,
} from "lucide-react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Client, WorkoutProgram } from "@/types";
import { hasCurrentRoutine, membershipBucket, isPendingRenewal } from '@/lib/coach-control';
import {
  ClientPayment,
  ClientSubscription,
  computeStatus,
  computeNextPeriod,
  getAllPayments,
  getAllSubscriptions,
  confirmPayment,
  toISODate,
  reactivateClient,
  reactivationBlockedDays,
  suspendClient,
} from "@/lib/subscriptions";
import { getPendingPaymentNotifications } from "@/lib/membership";
import { supabase } from "@/integrations/supabase/client";

interface Props {
  clients: Client[];
  programs: Pick<WorkoutProgram, "client_id" | "is_latest">[];
  onClientsChanged?: () => void | Promise<void>;
}

type SortKey = "name" | "status" | "due" | "amount" | "cycle";
type SortDir = "asc" | "desc";

interface Row {
  client: Client;
  sub: ClientSubscription | null;
  payments: ClientPayment[];
  status: ReturnType<typeof computeStatus>;
}

export default function DashboardSubscriptionsPanel({ clients, programs, onClientsChanged }: Props) {
  const [subs, setSubs] = useState<ClientSubscription[]>([]);
  const [payments, setPayments] = useState<ClientPayment[]>([]);
  const [pendingClientIds, setPendingClientIds] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [confirming, setConfirming] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("due");
  const [sortDir, setSortDir] = useState<SortDir>("asc");
  const [statusFilter, setStatusFilter] = useState<"active" | "due_soon" | "overdue" | "suspended" | null>("active");
  const [pendingOnly, setPendingOnly] = useState(false);
  const navigate = useNavigate();

  const reload = async () => {
    const [s, p, pn] = await Promise.all([getAllSubscriptions(), getAllPayments(), getPendingPaymentNotifications()]);
    setSubs(s);
    setPayments(p);
    setPendingClientIds(new Set(pn.map(n => n.client_id)));
    setLoading(false);
  };

  useEffect(() => {
    const channel = supabase
      .channel("subs-panel-notifications")
      .on("postgres_changes", { event: "*", schema: "public", table: "payment_notifications" }, () => reload())
      .subscribe();
    return () => { supabase.removeChannel(channel); };
  }, []);
  useCoachRefresh(reload);

  const { rows, counts } = useMemo(() => {
    const all: Row[] = clients.map((c) => {
      const sub = subs.find((s) => s.client_id === c.id) ?? null;
      const cliPayments = payments.filter((p) => p.client_id === c.id);
      const status = computeStatus(sub, cliPayments);
      return { client: c, sub, payments: cliPayments, status };
    });
    const withSub = all.filter((r) => r.status.status !== "no_subscription" && r.client.status !== 'inactive');
    return {
      rows: withSub,
      counts: {
        suspended: withSub.filter((r) => r.client.status === "suspended").length,
        overdue: withSub.filter((r) => r.client.status !== "suspended" && r.status.status === "overdue").length,
        due_soon: withSub.filter((r) => r.client.status !== "suspended" && r.status.status === "due_soon").length,
        active: withSub.filter((r) => r.client.status === "active" && r.status.status === "active").length,
        pending: withSub.filter(r => isPendingRenewal(r.sub, r.status, r.client)).length,
      },
    };
  }, [clients, subs, payments]);

  const filteredSorted = useMemo(() => {
    const q = search.trim().toLowerCase();
    let data = rows;
    if (pendingOnly) data = data.filter(r => isPendingRenewal(r.sub, r.status, r.client));
    if (statusFilter) {
      data = data.filter((r) => {
        const suspended = r.client.status === "suspended";
        if (statusFilter === "suspended") return suspended;
        if (suspended) return false;
        if (statusFilter === "overdue") return r.status.status === "overdue";
        if (statusFilter === "due_soon") return r.status.status === "due_soon";
        if (statusFilter === "active") return r.status.status === "active";
        return true;
      });
    }
    if (q) data = data.filter((r) => r.client.name.toLowerCase().includes(q));

    // Status priority for sorting (overdue < pending < due_soon < active)
    const statusRank = (r: Row) => {
      if (r.status.status === "overdue") return 0;
      if (!r.status.hasPayments) return 1;
      if (r.status.status === "due_soon") return 2;
      return 3;
    };

    const sorted = [...data].sort((a, b) => {
      let cmp = 0;
      switch (sortKey) {
        case "name":
          cmp = a.client.name.localeCompare(b.client.name);
          break;
        case "status":
          cmp = statusRank(a) - statusRank(b);
          break;
        case "due":
          cmp = (a.status.daysUntilDue ?? 9999) - (b.status.daysUntilDue ?? 9999);
          break;
        case "amount":
          cmp = (a.sub?.amount ?? -1) - (b.sub?.amount ?? -1);
          break;
        case "cycle":
          cmp = (a.payments[0]?.payment_date ?? "").localeCompare(b.payments[0]?.payment_date ?? "");
          break;
      }
      return sortDir === "asc" ? cmp : -cmp;
    });
    return sorted;
  }, [rows, search, sortKey, sortDir, statusFilter, pendingOnly]);

  const handleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  };

  const handleConfirmPayment = async (e: React.MouseEvent, row: Row) => {
    e.stopPropagation();
    if (!row.sub) return;
    setConfirming(row.client.id);
    try {
      const today = new Date();
      const period = computeNextPeriod(row.sub, row.payments, 1);
      const fd = (d: string) => format(new Date(d + "T12:00:00"), "d MMM yyyy", { locale: es });
      const advance = row.status.status === "active" && row.status.hasPayments && row.status.lastPaidUntil;
      const msg = advance
        ? `${row.client.name} ya está al día hasta ${row.status.lastPaidUntil ? format(row.status.lastPaidUntil, "d MMM yyyy", { locale: es }) : ''}. Este pago cubrirá el período siguiente: ${fd(period.period_start)} → ${fd(period.period_end)}. ¿Confirmar pago adelantado?`
        : `Registrar pago de ${row.client.name}: cubre ${fd(period.period_start)} → ${fd(period.period_end)}. ¿Confirmar?`;
      if (!confirm(msg)) return;
      const result = await confirmPayment({
        client_id: row.client.id,
        payment_date: toISODate(today),
        period_start: period.period_start,
        period_end: period.period_end,
        amount: row.sub.amount ?? null,
        currency: row.sub.currency || "ARS",
      });
      if (result.ok) {
        toast.success(
          result.reactivated
            ? `Renovada · ${row.client.name} volvió a tener acceso`
            : `Renovada · ${row.client.name}`,
        );
        await reload();
        await onClientsChanged?.();
      } else if (("error" in result && result.error === "duplicate_period")) {
        toast.error("Ese período ya está pagado");
      } else {
        toast.error("No se pudo confirmar el pago");
      }
    } finally {
      setConfirming(null);
    }
  };

  const handleSuspend = async (e: React.MouseEvent, row: Row) => {
    e.stopPropagation();
    if (!confirm(`¿Suspender la asesoría de ${row.client.name}? Dejará de ver su rutina hasta reactivarla.`)) return;
    setConfirming(row.client.id);
    const ok = await suspendClient(row.client.id);
    setConfirming(null);
    if (ok) { toast.success("Asesoría suspendida"); await onClientsChanged?.(); }
    else toast.error("No se pudo suspender");
  };

  const handleReactivate = async (e: React.MouseEvent, row: Row) => {
    e.stopPropagation();
    const overdue = reactivationBlockedDays(row.status);
    if (overdue !== null) {
      toast.info(`${row.client.name} tiene el pago vencido hace ${overdue} días: abrí su ficha para reiniciar el ciclo o registrar el pago.`);
      return;
    }
    setConfirming(row.client.id);
    const ok = await reactivateClient(row.client.id);
    setConfirming(null);
    if (ok) { toast.success("Asesoría reactivada"); await onClientsChanged?.(); }
    else toast.error("No se pudo reactivar");
  };

  if (loading) return null;

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.2 }} className="mb-10">
      {/* Stat cards (clickable filters) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-5">
        <StatCard label="Al día" value={counts.active} tone="success" icon={<CheckCircle2 className="h-4 w-4" />} selected={statusFilter === "active"} onClick={() => { setPendingOnly(false); setStatusFilter(statusFilter === "active" ? null : "active"); }} />
        <StatCard label="Por vencer" value={counts.due_soon} tone="warning" icon={<Clock className="h-4 w-4" />} selected={statusFilter === "due_soon"} onClick={() => { setPendingOnly(false); setStatusFilter(statusFilter === "due_soon" ? null : "due_soon"); }} />
        <StatCard label="Vencidas" value={counts.overdue} tone="danger" icon={<AlertCircle className="h-4 w-4" />} selected={statusFilter === "overdue"} onClick={() => { setPendingOnly(false); setStatusFilter(statusFilter === "overdue" ? null : "overdue"); }} />
        <StatCard label="Suspendidas" value={counts.suspended} tone="neutral" icon={<Ban className="h-4 w-4" />} selected={statusFilter === "suspended"} onClick={() => { setPendingOnly(false); setStatusFilter(statusFilter === "suspended" ? null : "suspended"); }} />
      </div>

      {/* Header + search */}
      <div className="flex items-center justify-between gap-3 mb-3 flex-wrap">
        <Button variant={pendingOnly ? 'secondary' : 'outline'} size="sm" onClick={() => { setPendingOnly(!pendingOnly); setStatusFilter(null); }}>Renovaciones pendientes · {counts.pending}</Button>
        <h2 className="font-display text-lg font-medium text-foreground/80">Clientes con asesoría</h2>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-muted-foreground/60" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar cliente..."
              className="h-9 pl-8 w-56 rounded-lg text-sm"
            />
          </div>
          <button onClick={() => { setStatusFilter(null); setSearch(""); }} className="text-xs text-primary hover:underline whitespace-nowrap">
            Ver todos
          </button>
        </div>
      </div>

      {rows.length === 0 ? (
        <EmptyState onGoToClients={() => navigate("/clients")} />
      ) : (
        <div className="bg-card rounded-2xl border border-border/40 overflow-hidden shadow-studio">
          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30 border-b border-border/40 text-[11px] uppercase tracking-wider text-muted-foreground">
                  <Th label="Cliente" sortKey="name" current={sortKey} dir={sortDir} onSort={handleSort} />
                  <Th label="Estado" sortKey="status" current={sortKey} dir={sortDir} onSort={handleSort} />
                  <th className="px-4 py-2.5 text-left font-medium">Rutina</th>
                  <Th label="Vencimiento" sortKey="due" current={sortKey} dir={sortDir} onSort={handleSort} />
                  <Th label="Faltan" sortKey="due" current={sortKey} dir={sortDir} onSort={handleSort} align="right" />
                  <Th label="Último pago" sortKey="cycle" current={sortKey} dir={sortDir} onSort={handleSort} align="right" className="hidden md:table-cell" />
                  <Th label="Monto" sortKey="amount" current={sortKey} dir={sortDir} onSort={handleSort} align="right" className="hidden md:table-cell" />
                  <th className="px-4 py-2.5 text-right font-medium">Acción</th>
                </tr>
              </thead>
              <tbody>
                {filteredSorted.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-sm text-muted-foreground">
                      {search.trim()
                        ? "No se encontraron clientes con ese nombre."
                        : statusFilter === "active"
                        ? "No hay clientes al día."
                        : statusFilter === "due_soon"
                        ? "No hay clientes por vencer."
                        : statusFilter === "overdue"
                        ? "No hay clientes vencidos."
                        : statusFilter === "suspended"
                        ? "No hay clientes suspendidos."
                        : "Sin resultados."}
                      {!search.trim() && statusFilter && (
                        <button onClick={() => setStatusFilter(null)} className="ml-2 text-primary hover:underline">
                          Ver todos
                        </button>
                      )}
                    </td>
                  </tr>
                ) : (
                  filteredSorted.map((r) => {
                    const s = r.status;
                    const isSuspended = r.client.status === "suspended";
                    const awaitingFirst = !s.hasPayments;
                    const effective = membershipBucket(r.client, s);
                    const showConfirm = !isSuspended;
                    const palette =
                      effective === "suspended"
                        ? { dot: "bg-zinc-500", badge: "bg-zinc-500/10 text-zinc-600 border-zinc-500/30" }
                        : effective === "overdue"
                        ? { dot: "bg-destructive", badge: "bg-destructive/10 text-destructive border-destructive/20" }
                        : effective === "due_soon"
                        ? { dot: "bg-amber-500", badge: "bg-amber-500/10 text-amber-600 border-amber-500/20" }
                        : { dot: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-600 border-emerald-500/20" };

                    const statusLabel = isSuspended
                      ? "Suspendida"
                      : effective === "overdue"
                      ? `Vencida hace ${Math.abs(s.daysUntilDue ?? 0)}d`
                      : effective === "due_soon"
                      ? s.daysUntilDue === 0
                        ? "Vence hoy"
                        : `Vence en ${s.daysUntilDue}d`
                      : "Al día";

                    return (
                      <tr
                        key={r.client.id}
                        onClick={() => navigate(`/studio/clients/${r.client.id}?tab=subscription`)}
                        className={`border-b border-border/20 last:border-0 cursor-pointer hover:bg-primary/5 transition-colors ${isSuspended ? "opacity-70" : ""}`}
                      >
                        {/* Cliente */}
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div className="relative shrink-0">
                              <div className="h-8 w-8 rounded-full bg-primary/10 flex items-center justify-center text-primary text-xs font-medium">
                                {r.client.name.charAt(0).toUpperCase()}
                              </div>
                              {pendingClientIds.has(r.client.id) && (
                                <span
                                  title="Pago notificado, pendiente de confirmar"
                                  className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-sky-500 ring-2 ring-card"
                                />
                              )}
                            </div>
                            <span className="font-medium truncate">{r.client.name}</span>
                            {pendingClientIds.has(r.client.id) && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-md bg-sky-500/10 text-sky-600 border border-sky-500/20 whitespace-nowrap">
                                pago notificado
                              </span>
                            )}
                          </div>
                        </td>
                        {/* Estado */}
                        <td className="px-4 py-3">
                          <span className={`inline-flex items-center gap-1 text-[10px] px-1.5 py-0.5 rounded-md border ${palette.badge}`}>
                            <span className={`h-1.5 w-1.5 rounded-full ${palette.dot}`} />
                            {statusLabel}
                          </span>
                        </td>
                        {/* Vencimiento */}
                        <td className="px-4 py-3 text-xs"><span className={hasCurrentRoutine(r.client.id, programs) ? 'text-primary' : 'text-destructive'}>{hasCurrentRoutine(r.client.id, programs) ? 'Asignada' : 'Sin rutina'}</span>{isPendingRenewal(r.sub,s,r.client) && <p className="text-muted-foreground mt-1">Cobro pendiente</p>}</td>
                        <td className="px-4 py-3 text-muted-foreground font-mono-data text-xs">
                          {s.nextDueDate ? format(s.nextDueDate, "d MMM yyyy", { locale: es }) : "—"}
                        </td>
                        {/* Faltan (countdown) */}
                        <td className="px-4 py-3 text-right">
                          {s.daysUntilDue === null ? (
                            <span className="text-muted-foreground/50 text-xs">—</span>
                          ) : (
                            <span
                              className={`inline-flex items-center justify-center min-w-[52px] px-2 py-0.5 rounded-md font-mono-data text-xs font-semibold border ${palette.badge}`}
                            >
                              {s.daysUntilDue < 0
                                ? `−${Math.abs(s.daysUntilDue)}d`
                                : s.daysUntilDue === 0
                                ? "hoy"
                                : `${s.daysUntilDue}d`}
                            </span>
                          )}
                        </td>
                        {/* Último pago */}
                        <td className="hidden md:table-cell px-4 py-3 text-right font-mono-data text-xs text-muted-foreground">
                          {r.payments[0] ? format(new Date(r.payments[0].payment_date + "T12:00:00"), "d MMM", { locale: es }) : "—"}
                        </td>
                        {/* Monto */}
                        <td className="hidden md:table-cell px-4 py-3 text-right font-mono-data text-xs">
                          {r.payments[0]?.amount ?? r.sub?.amount ? `$${(r.payments[0]?.amount ?? r.sub?.amount ?? 0).toLocaleString("es-AR")}` : <span className="text-muted-foreground/50">—</span>}
                        </td>
                        {/* Acción */}
                        <td className="px-4 py-3 text-right">
                          <div className="flex items-center justify-end gap-1.5">
                            {isSuspended ? (
                              <Button
                                size="sm"
                                variant="outline"
                                onClick={(e) => handleConfirmPayment(e, r)}
                                disabled={confirming === r.client.id}
                                className="h-7 rounded-lg text-xs px-2.5"
                              >
                                {confirming === r.client.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><RotateCcw className="h-3 w-3 mr-1" /> Reactivar</>}
                              </Button>
                            ) : (
                              <>
                                {effective === "overdue" && (
                                  <Button
                                    size="sm"
                                    variant="ghost"
                                    onClick={(e) => handleSuspend(e, r)}
                                    disabled={confirming === r.client.id}
                                    title="Suspender asesoría"
                                    className="h-7 w-7 p-0 rounded-lg text-muted-foreground hover:text-destructive"
                                  >
                                    <Ban className="h-3.5 w-3.5" />
                                  </Button>
                                )}
                                {showConfirm && effective === "active" && s.hasPayments ? (
                                  <DropdownMenu>
                                    <DropdownMenuTrigger asChild onClick={(e) => e.stopPropagation()}>
                                      <Button size="sm" variant="ghost" className="h-7 w-7 p-0 rounded-lg text-muted-foreground" title="Más acciones">⋯</Button>
                                    </DropdownMenuTrigger>
                                    <DropdownMenuContent align="end" onClick={(e) => e.stopPropagation()}>
                                      <DropdownMenuItem onClick={(e) => handleConfirmPayment(e as any, r)}>Registrar pago adelantado</DropdownMenuItem>
                                    </DropdownMenuContent>
                                  </DropdownMenu>
                                ) : showConfirm ? (
                                  <Button
                                    size="sm"
                                    onClick={(e) => handleConfirmPayment(e, r)}
                                    disabled={confirming === r.client.id}
                                    className={`h-7 rounded-lg text-xs px-2.5 ${effective === "overdue" ? "bg-destructive hover:bg-destructive/90 text-destructive-foreground" : "bg-amber-600 hover:bg-amber-700 text-primary-foreground"}`}
                                  >
                                    {confirming === r.client.id ? <Loader2 className="h-3 w-3 animate-spin" /> : <><Check className="h-3 w-3 mr-1" /> Pago</>}
                                  </Button>
                                ) : (
                                  <span className="text-[10px] text-muted-foreground/50">—</span>
                                )}
                              </>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </motion.div>
  );
}

function Th({
  label,
  sortKey,
  current,
  dir,
  onSort,
  align = "left",
  className = "",
}: {
  className?: string;
  label: string;
  sortKey: SortKey;
  current: SortKey;
  dir: SortDir;
  onSort: (k: SortKey) => void;
  align?: "left" | "right";
}) {
  const active = current === sortKey;
  const Icon = !active ? ArrowUpDown : dir === "asc" ? ArrowUp : ArrowDown;
  return (
    <th className={`${className} px-4 py-2.5 font-medium ${align === "right" ? "text-right" : "text-left"}`}>
      <button
        onClick={() => onSort(sortKey)}
        className={`inline-flex items-center gap-1 hover:text-foreground transition-colors ${active ? "text-foreground" : ""}`}
      >
        {label}
        <Icon className="h-3 w-3 opacity-60" />
      </button>
    </th>
  );
}

type Tone = "success" | "warning" | "danger" | "neutral";

function StatCard({ label, value, tone, icon, selected, onClick }: { label: string; value: number; tone: Tone; icon: React.ReactNode; selected?: boolean; onClick?: () => void }) {
  const styles: Record<Tone, { bg: string; text: string; iconBg: string; ring: string }> = {
    success: { bg: "bg-emerald-500/8 border-emerald-500/20", text: "text-emerald-600", iconBg: "bg-emerald-500/15", ring: "ring-emerald-500/50 bg-emerald-500/15" },
    warning: { bg: "bg-amber-500/8 border-amber-500/20", text: "text-amber-600", iconBg: "bg-amber-500/15", ring: "ring-amber-500/50 bg-amber-500/15" },
    danger: { bg: "bg-destructive/8 border-destructive/20", text: "text-destructive", iconBg: "bg-destructive/15", ring: "ring-destructive/50 bg-destructive/15" },
    neutral: { bg: "bg-zinc-500/8 border-zinc-500/20", text: "text-zinc-600", iconBg: "bg-zinc-500/15", ring: "ring-zinc-500/50 bg-zinc-500/15" },
  };
  const s = styles[tone];
  return (
    <button
      type="button"
      onClick={onClick}
      className={`text-left rounded-2xl border p-4 transition-all ${s.bg} ${selected ? `ring-2 ${s.ring} shadow-sm` : "hover:brightness-[1.02] hover:shadow-sm"}`}
    >
      <div className="flex items-center justify-between mb-2">
        <div className={`h-8 w-8 rounded-xl flex items-center justify-center ${s.iconBg} ${s.text}`}>{icon}</div>
      </div>
      <p className={`font-display text-2xl font-semibold font-mono-data leading-none ${s.text}`}>{value}</p>
      <p className="text-xs text-muted-foreground mt-1.5">{label}</p>
    </button>
  );
}

function EmptyState({ onGoToClients }: { onGoToClients: () => void }) {
  return (
    <div className="bg-card rounded-2xl border border-dashed border-border p-8 text-center">
      <div className="h-12 w-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3">
        <CreditCard className="h-5 w-5 text-primary" />
      </div>
      <p className="font-display font-semibold">Aún no hay asesorías iniciadas</p>
      <p className="text-sm text-muted-foreground mt-1 max-w-md mx-auto">
        Entrá al perfil de un cliente y abrí la pestaña Asesoría para definir fecha de inicio y ciclo de pago.
      </p>
      <button onClick={onGoToClients} className="mt-4 text-sm text-primary hover:underline font-medium">
        Ir a Clientes →
      </button>
    </div>
  );
}
