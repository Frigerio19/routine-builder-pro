import { useEffect, useMemo, useState } from "react";
import CoachAlertsPanel from '@/components/CoachAlertsPanel';
import { useAuth } from "@/contexts/AuthContext";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Badge } from "@/components/ui/badge";
import { Switch } from "@/components/ui/switch";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import {
  Send, Loader2, Search, Calendar as CalendarIcon, Clock, Megaphone, Users,
  CheckCircle2, XCircle, AlertCircle, History, Sparkles, Plus, Trash2,
  RefreshCw, BellOff, ChevronDown, ChevronUp, Bot, Zap,
} from "lucide-react";
import {
  sendPushNow, scheduleNotification, listScheduled, cancelScheduled,
  listNotificationLogs, resendToFailed, getClientsWithPush,
  listAutoRules, upsertAutoRule, deleteAutoRule,
  type NotificationLog, type ScheduledNotification, type AutoNotificationRule,
} from "@/lib/notifications";
import { motion, AnimatePresence } from "framer-motion";
import { formatDistanceToNow, format } from "date-fns";
import { es } from "date-fns/locale";

type ClientRow = { id: string; name: string };
type TabKey = "alerts" | "send" | "history" | "auto";

export default function NotificationsSettings() {
  const { user } = useAuth();
  const [tab, setTab] = useState<TabKey>("alerts");
  const [clients, setClients] = useState<ClientRow[]>([]);
  const [pushSet, setPushSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (!user) return;
    supabase.from("clients").select("id, name")
      .eq("user_id", user.id).eq("status", "active").order("name")
      .then(({ data }) => setClients((data as ClientRow[]) || []));
    getClientsWithPush().then(setPushSet);
  }, [user]);

  const refreshPush = () => getClientsWithPush().then(setPushSet);

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-3">
        <div>
          <h1 className="font-display text-2xl font-semibold">Notificaciones</h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Enviá, programá y automatizá avisos push a tus clientes.
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap bg-secondary/40 rounded-2xl p-1 border border-border/40">
        {([
          { k: "alerts" as TabKey, l: "Alertas", i: AlertCircle },
          { k: "send" as TabKey, l: "Enviar", i: Send },
          { k: "history" as TabKey, l: "Historial", i: History },
          { k: "auto" as TabKey, l: "Automáticas", i: Bot },
        ]).map(({ k, l, i: Icon }) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={`flex items-center gap-1.5 px-4 h-9 rounded-xl text-sm font-medium transition-all ${
              tab === k ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {l}
          </button>
        ))}
      </div>

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18 }}
        >
          {tab === "alerts" && <CoachAlertsPanel />}
          {tab === "send" && (
            <SendTab clients={clients} pushSet={pushSet} onSent={refreshPush} />
          )}
          {tab === "history" && (
            <HistoryTab onResend={refreshPush} />
          )}
          {tab === "auto" && (
            <AutoTab />
          )}
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ─────────────── SEND TAB ─────────────── */
function SendTab({ clients, pushSet, onSent }:
  { clients: ClientRow[]; pushSet: Set<string>; onSent: () => void }) {
  const { user } = useAuth();
  const [mode, setMode] = useState<"all" | "select">("all");
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [scheduleOn, setScheduleOn] = useState(false);
  const [schedDate, setSchedDate] = useState("");
  const [schedTime, setSchedTime] = useState("10:00");
  const [scheduledList, setScheduledList] = useState<ScheduledNotification[]>([]);

  useEffect(() => { listScheduled().then(setScheduledList); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return q ? clients.filter(c => c.name.toLowerCase().includes(q)) : clients;
  }, [clients, search]);

  const toggle = (id: string) => {
    setSelected(s => {
      const n = new Set(s);
      n.has(id) ? n.delete(id) : n.add(id);
      return n;
    });
  };
  const toggleAll = () => {
    if (selected.size === filtered.length) setSelected(new Set());
    else setSelected(new Set(filtered.map(f => f.id)));
  };

  // Detect if any selected client has no push device
  const selectedNoPush = useMemo(
    () => [...selected].filter(id => !pushSet.has(id)),
    [selected, pushSet],
  );
  const selectedWithPush = selected.size - selectedNoPush.length;

  const targetClientIds = mode === "all" ? [] : [...selected];
  const allPushable = clients.filter(c => pushSet.has(c.id)).length;

  const canSend = (() => {
    if (!title.trim() || !body.trim()) return false;
    if (mode === "select" && selected.size === 0) return false;
    if (mode === "all" && allPushable === 0) return false;
    if (mode === "select" && selectedWithPush === 0) return false;
    if (scheduleOn && !schedDate) return false;
    return true;
  })();

  const handleSend = async () => {
    if (!user || !canSend) return;
    setBusy(true);
    try {
      if (scheduleOn) {
        const dt = new Date(`${schedDate}T${schedTime}:00`);
        const res = await scheduleNotification({
          userId: user.id,
          title: title.trim(),
          body: body.trim(),
          targetType: mode === "all" ? "all" : (targetClientIds.length === 1 ? "client" : "clients"),
          clientIds: targetClientIds,
          scheduledAt: dt,
        });
        if (res) {
          toast.success(`Programada para ${format(dt, "d MMM HH:mm", { locale: es })}`);
          setTitle(""); setBody(""); setSelected(new Set()); setSchedDate(""); setScheduleOn(false);
          listScheduled().then(setScheduledList);
        }
      } else {
        const res = await sendPushNow({
          userId: user.id,
          title: title.trim(),
          body: body.trim(),
          targetType: mode === "all" ? "all" : (targetClientIds.length === 1 ? "client" : "clients"),
          clientIds: targetClientIds,
        });
        if ((res?.sent ?? 0) > 0) {
          toast.success(`Enviada · ${res.sent} ${res.sent === 1 ? "dispositivo" : "dispositivos"}`);
        } else {
          toast.warning("No se entregó a ningún dispositivo");
        }
        setTitle(""); setBody(""); setSelected(new Set());
        onSent();
      }
    } catch (e: any) {
      toast.error("Error al enviar");
    } finally {
      setBusy(false);
    }
  };

  // Quick templates
  const templates = [
    { label: "Recordatorio pago", t: "Recordatorio 💸", b: "Hola {{nombre}}, te recuerdo que se acerca tu próximo pago. ¡Gracias por la confianza!" },
    { label: "Nueva rutina", t: "Nueva rutina lista 💪", b: "Hola {{nombre}}, ya tenés tu nueva rutina cargada. Entrá al portal para verla." },
    { label: "Motivación", t: "¡A entrenar! ✨", b: "Hoy también cuenta. Vamos con todo." },
    { label: "Check-in", t: "Check-in semanal 📊", b: "Contame cómo venís esta semana 💬" },
  ];

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
      {/* Composer */}
      <div className="lg:col-span-2 space-y-5">
        <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
          <div className="flex items-center gap-2.5 mb-4">
            <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
              <Megaphone className="h-4 w-4 text-primary" />
            </div>
            <h2 className="font-display text-lg font-medium">Nuevo aviso</h2>
          </div>

          {/* Plantillas */}
          <div className="flex flex-wrap gap-1.5 mb-4">
            {templates.map(tp => (
              <button key={tp.label} onClick={() => { setTitle(tp.t); setBody(tp.b); }}
                className="text-[11px] px-2.5 h-7 rounded-full border border-border/40 bg-secondary/30 hover:bg-secondary/60 transition">
                <Sparkles className="h-3 w-3 inline mr-1 text-primary" />{tp.label}
              </button>
            ))}
          </div>

          {/* Modo */}
          <div className="flex gap-2 mb-4">
            <button onClick={() => setMode("all")}
              className={`flex-1 h-10 rounded-xl text-sm font-medium border transition ${
                mode === "all" ? "bg-primary/10 border-primary/40 text-primary" : "border-border/40 hover:bg-secondary/40"
              }`}>
              <Users className="h-3.5 w-3.5 inline mr-1.5" /> Todos los clientes
              <span className="ml-2 text-[11px] opacity-70">({allPushable} con push)</span>
            </button>
            <button onClick={() => setMode("select")}
              className={`flex-1 h-10 rounded-xl text-sm font-medium border transition ${
                mode === "select" ? "bg-primary/10 border-primary/40 text-primary" : "border-border/40 hover:bg-secondary/40"
              }`}>
              Seleccionar clientes
              {selected.size > 0 && <span className="ml-2 text-[11px] opacity-70">({selected.size})</span>}
            </button>
          </div>

          {mode === "select" && (
            <div className="mb-4 border border-border/40 rounded-xl overflow-hidden">
              <div className="flex items-center gap-2 px-3 py-2 border-b border-border/40 bg-secondary/20">
                <Search className="h-3.5 w-3.5 text-muted-foreground" />
                <Input value={search} onChange={e => setSearch(e.target.value)}
                  placeholder="Buscar cliente..." className="h-7 border-0 bg-transparent text-sm focus-visible:ring-0" />
                <button onClick={toggleAll} className="text-[11px] text-primary hover:underline whitespace-nowrap">
                  {selected.size === filtered.length && filtered.length > 0 ? "Quitar todos" : "Seleccionar todos"}
                </button>
              </div>
              <div className="max-h-56 overflow-y-auto">
                {filtered.length === 0 ? (
                  <p className="text-xs text-muted-foreground text-center py-6">Sin resultados</p>
                ) : filtered.map(c => {
                  const hasPush = pushSet.has(c.id);
                  return (
                    <label key={c.id} className="flex items-center gap-2.5 px-3 py-2 hover:bg-secondary/20 cursor-pointer text-sm">
                      <Checkbox checked={selected.has(c.id)} onCheckedChange={() => toggle(c.id)} />
                      <span className="flex-1">{c.name}</span>
                      {hasPush ? (
                        <Badge variant="secondary" className="text-[10px] h-5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-0">
                          push ON
                        </Badge>
                      ) : (
                        <Badge variant="secondary" className="text-[10px] h-5 bg-muted text-muted-foreground border-0">
                          <BellOff className="h-2.5 w-2.5 mr-0.5" /> sin app
                        </Badge>
                      )}
                    </label>
                  );
                })}
              </div>
            </div>
          )}

          {/* Aviso clientes sin push */}
          {mode === "select" && selectedNoPush.length > 0 && (
            <div className="mb-4 p-2.5 rounded-xl border border-amber-500/30 bg-amber-500/5 flex items-start gap-2 text-xs">
              <AlertCircle className="h-3.5 w-3.5 text-amber-600 mt-0.5 shrink-0" />
              <span className="text-amber-700 dark:text-amber-400">
                {selectedNoPush.length} cliente{selectedNoPush.length === 1 ? "" : "s"} no instaló la app o no activó notificaciones.
                Sólo {selectedWithPush} recibirán el aviso.
              </span>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Título</label>
              <Input value={title} onChange={e => setTitle(e.target.value)}
                placeholder="Ej: ¡Buen día! ☀️" maxLength={65}
                className="h-10 rounded-xl bg-secondary/30 border-border/40" />
              <p className="text-[11px] text-muted-foreground mt-1">{title.length}/65</p>
            </div>
            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Mensaje</label>
              <Textarea value={body} onChange={e => setBody(e.target.value)}
                placeholder="Escribí el cuerpo del aviso..." rows={3} maxLength={200}
                className="rounded-xl bg-secondary/30 border-border/40" />
              <div className="flex items-center justify-between mt-1">
                <p className="text-[11px] text-muted-foreground">{body.length}/200</p>
                <p className="text-[11px] text-muted-foreground">Variables: <code className="font-mono">{`{{nombre}}`}</code></p>
              </div>
            </div>

            {/* Schedule */}
            <div className="rounded-xl border border-border/40 p-3 bg-secondary/10">
              <div className="flex items-center justify-between mb-2">
                <label className="flex items-center gap-2 text-sm font-medium text-foreground/70">
                  <Clock className="h-3.5 w-3.5" /> Programar envío
                </label>
                <Switch checked={scheduleOn} onCheckedChange={setScheduleOn} />
              </div>
              {scheduleOn && (
                <div className="grid grid-cols-2 gap-2">
                  <Input type="date" value={schedDate} onChange={e => setSchedDate(e.target.value)}
                    min={new Date().toISOString().slice(0, 10)}
                    className="h-9 rounded-lg bg-card border-border/40 text-sm" />
                  <Input type="time" value={schedTime} onChange={e => setSchedTime(e.target.value)}
                    className="h-9 rounded-lg bg-card border-border/40 text-sm" />
                </div>
              )}
            </div>

            <Button onClick={handleSend} disabled={!canSend || busy}
              className="rounded-xl h-10 px-5 w-full sm:w-auto">
              {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> :
                scheduleOn ? <CalendarIcon className="h-4 w-4 mr-2" /> : <Send className="h-4 w-4 mr-2" />}
              {scheduleOn ? "Programar" : "Enviar ahora"}
            </Button>
          </div>
        </section>
      </div>

      {/* Preview + Scheduled */}
      <div className="space-y-5">
        <section className="bg-card rounded-2xl border border-border/40 p-5 shadow-studio">
          <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-3">Vista previa</p>
          <div className="rounded-2xl bg-foreground/[0.04] border border-border/40 p-3.5">
            <div className="flex items-start gap-2.5">
              <div className="h-9 w-9 rounded-lg bg-primary/15 flex items-center justify-center shrink-0">
                <Megaphone className="h-4 w-4 text-primary" />
              </div>
              <div className="flex-1 min-w-0">
                <div className="flex items-center justify-between gap-2 mb-0.5">
                  <p className="font-medium text-sm truncate">{title || "Título del aviso"}</p>
                  <span className="text-[10px] text-muted-foreground">ahora</span>
                </div>
                <p className="text-[12px] text-muted-foreground line-clamp-3">
                  {body || "Acá se va a ver tu mensaje cuando lo escribas."}
                </p>
              </div>
            </div>
          </div>
        </section>

        {scheduledList.filter(s => s.status === "pending").length > 0 && (
          <section className="bg-card rounded-2xl border border-border/40 p-5 shadow-studio">
            <p className="text-[10px] uppercase tracking-wider text-muted-foreground/60 mb-3">Programadas</p>
            <div className="space-y-2">
              {scheduledList.filter(s => s.status === "pending").map(s => (
                <div key={s.id} className="rounded-xl border border-border/40 p-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium truncate">{s.title}</p>
                      <p className="text-muted-foreground text-[11px] flex items-center gap-1 mt-0.5">
                        <Clock className="h-3 w-3" />
                        {format(new Date(s.scheduled_at), "d MMM HH:mm", { locale: es })}
                      </p>
                    </div>
                    <button onClick={async () => { await cancelScheduled(s.id); listScheduled().then(setScheduledList); toast.success("Cancelada"); }}
                      className="p-1 text-muted-foreground hover:text-destructive">
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}

/* ─────────────── HISTORY TAB ─────────────── */
function HistoryTab({ onResend }: { onResend: () => void }) {
  const { user } = useAuth();
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [resending, setResending] = useState<string | null>(null);

  const load = () => { setLoading(true); listNotificationLogs().then(l => { setLogs(l); setLoading(false); }); };
  useEffect(load, []);

  const handleResend = async (log: NotificationLog) => {
    if (!user) return;
    setResending(log.id);
    try {
      const r = await resendToFailed(log, user.id);
      toast.success(`Reenvío · ${(r as any)?.sent ?? 0} dispositivos`);
      load(); onResend();
    } catch {
      toast.error("No se pudo reenviar");
    } finally { setResending(null); }
  };

  if (loading) return <div className="flex justify-center py-16"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>;

  if (logs.length === 0) {
    return (
      <section className="bg-card rounded-2xl border border-border/40 p-12 shadow-studio text-center">
        <History className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
        <p className="text-sm text-muted-foreground">Todavía no enviaste notificaciones.</p>
      </section>
    );
  }

  return (
    <section className="bg-card rounded-2xl border border-border/40 shadow-studio overflow-hidden">
      <div className="p-4 border-b border-border/40 flex items-center justify-between">
        <h2 className="font-display text-lg font-medium">Últimos envíos</h2>
        <span className="text-xs text-muted-foreground">{logs.length} registros</span>
      </div>
      <div className="divide-y divide-border/40">
        {logs.map(log => {
          const isOpen = open === log.id;
          const failedCount = (log.recipients || []).filter(r => r.status !== "delivered").length;
          return (
            <div key={log.id}>
              <button onClick={() => setOpen(isOpen ? null : log.id)}
                className="w-full p-4 hover:bg-secondary/20 flex items-start gap-3 text-left">
                <div className="h-9 w-9 rounded-lg bg-primary/8 flex items-center justify-center shrink-0">
                  {log.source === "auto" ? <Bot className="h-4 w-4 text-primary" /> :
                   log.source === "scheduled" ? <Clock className="h-4 w-4 text-primary" /> :
                   <Megaphone className="h-4 w-4 text-primary" />}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-sm">{log.title}</p>
                    {log.source === "auto" && <Badge variant="secondary" className="text-[10px] h-4 px-1.5">auto</Badge>}
                    {log.source === "scheduled" && <Badge variant="secondary" className="text-[10px] h-4 px-1.5">programada</Badge>}
                  </div>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{log.body}</p>
                  <div className="flex items-center gap-3 mt-1.5 text-[11px] text-muted-foreground">
                    <span>{formatDistanceToNow(new Date(log.sent_at), { addSuffix: true, locale: es })}</span>
                    <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400">
                      <CheckCircle2 className="h-3 w-3" /> {log.delivered}
                    </span>
                    {log.failed > 0 && (
                      <span className="flex items-center gap-1 text-destructive">
                        <XCircle className="h-3 w-3" /> {log.failed}
                      </span>
                    )}
                    <span>· {log.total_subs} dispositivos</span>
                  </div>
                </div>
                {isOpen ? <ChevronUp className="h-4 w-4 text-muted-foreground mt-1" /> :
                  <ChevronDown className="h-4 w-4 text-muted-foreground mt-1" />}
              </button>

              {isOpen && (
                <div className="px-4 pb-4 bg-secondary/10">
                  {(log.recipients || []).length > 0 ? (
                    <div className="rounded-xl border border-border/40 bg-card divide-y divide-border/40">
                      {log.recipients.map(r => (
                        <div key={r.client_id} className="flex items-center justify-between px-3 py-2 text-xs">
                          <span className="font-medium">{r.client_name}</span>
                          <div className="flex items-center gap-2">
                            <span className="text-muted-foreground">{r.devices} disp.</span>
                            {r.status === "delivered" ? (
                              <Badge variant="secondary" className="text-[10px] h-5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 border-0">
                                <CheckCircle2 className="h-2.5 w-2.5 mr-0.5" /> entregada
                              </Badge>
                            ) : r.status === "no_device" ? (
                              <Badge variant="secondary" className="text-[10px] h-5 bg-muted text-muted-foreground border-0">
                                <BellOff className="h-2.5 w-2.5 mr-0.5" /> sin app
                              </Badge>
                            ) : (
                              <Badge variant="secondary" className="text-[10px] h-5 bg-destructive/10 text-destructive border-0">
                                <XCircle className="h-2.5 w-2.5 mr-0.5" /> falló
                              </Badge>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground py-2">Envío masivo a todos (sin desglose por cliente)</p>
                  )}
                  {failedCount > 0 && (
                    <div className="mt-3 flex justify-end">
                      <Button size="sm" variant="outline" onClick={() => handleResend(log)} disabled={resending === log.id}
                        className="rounded-xl h-8 text-xs">
                        {resending === log.id ? <Loader2 className="h-3 w-3 mr-1.5 animate-spin" /> : <RefreshCw className="h-3 w-3 mr-1.5" />}
                        Reenviar a {failedCount} que no recibieron
                      </Button>
                    </div>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}

/* ─────────────── AUTO TAB ─────────────── */
function AutoTab() {
  const { user } = useAuth();
  const [rules, setRules] = useState<AutoNotificationRule[]>([]);
  const [editing, setEditing] = useState<Partial<AutoNotificationRule> | null>(null);
  const [loading, setLoading] = useState(true);

  const load = () => { setLoading(true); listAutoRules().then(r => { setRules(r); setLoading(false); }); };
  useEffect(load, []);

  const save = async () => {
    if (!user || !editing) return;
    if (!editing.name?.trim() || !editing.title?.trim() || !editing.body?.trim()) {
      toast.error("Completá nombre, título y mensaje");
      return;
    }
    const r = await upsertAutoRule({
      ...editing,
      user_id: user.id,
      name: editing.name!,
      title: editing.title!,
      body: editing.body!,
      trigger_type: editing.trigger_type || "days_before_due",
      days_offset: editing.days_offset ?? 2,
      send_hour: editing.send_hour ?? 10,
      enabled: editing.enabled ?? true,
    });
    if (r) { toast.success(editing.id ? "Regla actualizada" : "Regla creada"); setEditing(null); load(); }
  };

  const remove = async (id: string) => {
    if (!confirm("¿Eliminar esta regla?")) return;
    await deleteAutoRule(id); load(); toast.success("Eliminada");
  };

  const toggle = async (r: AutoNotificationRule) => {
    await upsertAutoRule({ id: r.id, user_id: r.user_id, enabled: !r.enabled });
    load();
  };

  const triggerLabel = (r: AutoNotificationRule) => {
    if (r.trigger_type === "days_before_due") return `${r.days_offset} día${r.days_offset === 1 ? "" : "s"} antes del vencimiento`;
    if (r.trigger_type === "on_due_date") return "El día del vencimiento";
    return `${Math.abs(r.days_offset)} día${Math.abs(r.days_offset) === 1 ? "" : "s"} después del vencimiento`;
  };

  return (
    <div className="space-y-5">
      <section className="bg-card rounded-2xl border border-border/40 p-5 shadow-studio">
        <div className="flex items-start gap-3">
          <div className="h-9 w-9 rounded-lg bg-primary/8 flex items-center justify-center shrink-0">
            <Zap className="h-4 w-4 text-primary" />
          </div>
          <div className="flex-1">
            <h2 className="font-display text-lg font-medium">Notificaciones automáticas</h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Dispará avisos según el vencimiento de pago de cada cliente. Variables: <code className="font-mono text-xs">{`{{nombre}}`}</code>, <code className="font-mono text-xs">{`{{dias}}`}</code>, <code className="font-mono text-xs">{`{{fecha}}`}</code>.
            </p>
          </div>
          <Button onClick={() => setEditing({ trigger_type: "days_before_due", days_offset: 2, send_hour: 10, enabled: true })}
            size="sm" className="rounded-xl h-9">
            <Plus className="h-3.5 w-3.5 mr-1.5" /> Nueva regla
          </Button>
        </div>
      </section>

      {loading ? (
        <div className="flex justify-center py-10"><Loader2 className="h-5 w-5 animate-spin text-muted-foreground" /></div>
      ) : rules.length === 0 && !editing ? (
        <section className="bg-card rounded-2xl border border-border/40 p-10 shadow-studio text-center">
          <Bot className="h-10 w-10 mx-auto text-muted-foreground/40 mb-3" />
          <p className="text-sm text-muted-foreground mb-4">No tenés reglas configuradas todavía.</p>
          <Button onClick={() => setEditing({
            name: "Aviso de vencimiento",
            trigger_type: "days_before_due", days_offset: 2, send_hour: 10,
            title: "Tu plan vence pronto 💸",
            body: "Hola {{nombre}}, tu plan vence en {{dias}} días. ¡Avisame cuando hagas el pago!",
            enabled: true,
          })} className="rounded-xl">
            <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Crear regla sugerida
          </Button>
        </section>
      ) : (
        <div className="grid grid-cols-1 gap-3">
          {rules.map(r => (
            <div key={r.id} className="bg-card rounded-2xl border border-border/40 p-4 shadow-studio">
              <div className="flex items-start gap-3">
                <div className={`h-9 w-9 rounded-lg flex items-center justify-center shrink-0 ${
                  r.enabled ? "bg-primary/10" : "bg-muted"
                }`}>
                  <Zap className={`h-4 w-4 ${r.enabled ? "text-primary" : "text-muted-foreground"}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap mb-1">
                    <p className="font-medium text-sm">{r.name}</p>
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5">{triggerLabel(r)}</Badge>
                    <Badge variant="secondary" className="text-[10px] h-4 px-1.5">{String(r.send_hour).padStart(2,'0')}:00</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">{r.title} · {r.body}</p>
                </div>
                <div className="flex items-center gap-1">
                  <Switch checked={r.enabled} onCheckedChange={() => toggle(r)} />
                  <Button variant="ghost" size="sm" onClick={() => setEditing(r)} className="h-8 px-2 text-xs">Editar</Button>
                  <button onClick={() => remove(r.id)} className="p-1.5 text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {editing && (
        <section className="bg-card rounded-2xl border border-primary/30 p-5 shadow-studio">
          <h3 className="font-display text-base font-medium mb-4">{editing.id ? "Editar regla" : "Nueva regla automática"}</h3>
          <div className="space-y-3">
            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Nombre interno</label>
              <Input value={editing.name || ""} onChange={e => setEditing({ ...editing, name: e.target.value })}
                placeholder="Ej: Aviso 2 días antes" className="h-10 rounded-xl bg-secondary/30 border-border/40" />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div className="col-span-2">
                <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Disparador</label>
                <Select value={editing.trigger_type || "days_before_due"} onValueChange={(v: any) => setEditing({ ...editing, trigger_type: v })}>
                  <SelectTrigger className="h-10 rounded-xl bg-secondary/30 border-border/40"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="days_before_due">N días antes del vencimiento</SelectItem>
                    <SelectItem value="on_due_date">El día del vencimiento</SelectItem>
                    <SelectItem value="days_after_due">N días después del vencimiento</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Días</label>
                <Input type="number" min={0} max={30} value={editing.days_offset ?? 2}
                  disabled={editing.trigger_type === "on_due_date"}
                  onChange={e => setEditing({ ...editing, days_offset: parseInt(e.target.value) || 0 })}
                  className="h-10 rounded-xl bg-secondary/30 border-border/40" />
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Hora de envío</label>
              <Input type="number" min={0} max={23} value={editing.send_hour ?? 10}
                onChange={e => setEditing({ ...editing, send_hour: Math.max(0, Math.min(23, parseInt(e.target.value) || 10)) })}
                className="h-10 rounded-xl bg-secondary/30 border-border/40 w-28" />
              <p className="text-[11px] text-muted-foreground mt-1">Se ejecuta dentro de esa franja horaria (UTC).</p>
            </div>

            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Título</label>
              <Input value={editing.title || ""} onChange={e => setEditing({ ...editing, title: e.target.value })}
                maxLength={65} className="h-10 rounded-xl bg-secondary/30 border-border/40" />
            </div>

            <div>
              <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Mensaje</label>
              <Textarea value={editing.body || ""} onChange={e => setEditing({ ...editing, body: e.target.value })}
                rows={3} maxLength={200} className="rounded-xl bg-secondary/30 border-border/40" />
              <p className="text-[11px] text-muted-foreground mt-1">
                Variables: <code className="font-mono">{`{{nombre}}`}</code>, <code className="font-mono">{`{{dias}}`}</code>, <code className="font-mono">{`{{fecha}}`}</code>
              </p>
            </div>

            <div className="flex items-center gap-2 pt-2">
              <Button onClick={save} className="rounded-xl">Guardar regla</Button>
              <Button variant="ghost" onClick={() => setEditing(null)} className="rounded-xl">Cancelar</Button>
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
