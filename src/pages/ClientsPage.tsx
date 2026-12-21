import { useState, useEffect, useMemo } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { getClients, getProgramSummaries, type ProgramSummary, saveClient, deleteClient } from "@/lib/store";
import { hasCurrentRoutine, membershipBucket } from '@/lib/coach-control';
import { supabase } from "@/integrations/supabase/client";
import {
  getAllSubscriptions, getAllPayments, computeStatus, reactivationBlockedDays,
  toISODate,
  type ClientSubscription, type ClientPayment, type PaymentStatus,
} from "@/lib/subscriptions";
import { Client } from "@/types";
import { v4 as uuid } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Search, Trash2, Edit, Eye, RefreshCw, Copy, MessageCircle, Check } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

type TabKey = "active" | "due_soon" | "overdue" | "no_subscription" | "suspended" | "inactive" | "all";

const emptyClient = (): Client => ({
  id: uuid(), name: "", email: "", phone: "", goal: "", notes: "",
  status: "active", created_at: new Date().toISOString().split("T")[0],
});

export default function ClientsPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [clients, setClients] = useState<Client[]>([]);
  const [subs, setSubs] = useState<ClientSubscription[]>([]);
  const [payments, setPayments] = useState<ClientPayment[]>([]);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [noRoutineOnly, setNoRoutineOnly] = useState(searchParams.get('filter') === 'no_routine');
  const [search, setSearch] = useState("");
  const [tab, setTab] = useState<TabKey>(searchParams.get('filter') === 'no_routine' ? 'all' : 'active');
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Client | null>(null);
  const [loading, setLoading] = useState(true);
  const [password, setPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [accessInfo, setAccessInfo] = useState<{ email: string; password: string; loginUrl: string; name: string } | null>(null);

  const getPublicBase = (): string => {
    return import.meta.env.VITE_APP_URL || window.location.origin;
  };

  const loadClients = async () => {
    const [data, s, p, routines] = await Promise.all([getClients(), getAllSubscriptions(), getAllPayments(), getProgramSummaries()]);
    setClients(data);
    setSubs(s);
    setPayments(p);
    setPrograms(routines);
    setLoading(false);
  };

  useEffect(() => {
    loadClients().then(() => {
      if (searchParams.get("new") === "true") openNew();
    });
  }, []);

  // Mapa de estado por cliente
  const statusByClient = useMemo(() => {
    const subById = new Map(subs.map((s) => [s.client_id, s]));
    const paysById = new Map<string, ClientPayment[]>();
    for (const p of payments) {
      const arr = paysById.get(p.client_id) || [];
      arr.push(p);
      paysById.set(p.client_id, arr);
    }
    const out = new Map<string, { tab: TabKey; payment: PaymentStatus; daysUntilDue: number | null; nextDue: string | null }>();
    for (const c of clients) {
      let key: TabKey;
      const ps = computeStatus(subById.get(c.id) || null, paysById.get(c.id) || []);
      const bucket = membershipBucket(c, ps);
      key = bucket === 'no_subscription' ? 'no_subscription' : bucket;
      out.set(c.id, { tab: key, payment: ps.status, daysUntilDue: ps.daysUntilDue, nextDue: ps.nextDueDate ? toISODate(ps.nextDueDate).split('-').reverse().join('/') : null });
    }
    return out;
  }, [clients, subs, payments]);

  /** "Activas" incluye a las que están al día y a las que están por vencer (siguen con acceso). */
  const inTab = (t: TabKey | undefined, target: TabKey) => {
    if (!t) return false;
    if (target === "active") return t === "active" || t === "due_soon";
    return t === target;
  };

  const counts = useMemo(() => {
    const c: Record<TabKey, number> = { active: 0, due_soon: 0, overdue: 0, no_subscription: 0, suspended: 0, inactive: 0, all: clients.length };
    statusByClient.forEach((v) => {
      c[v.tab]++;
      if (v.tab === "due_soon") c.active++;
    });
    return c;
  }, [statusByClient, clients.length]);

  const filtered = clients.filter((c) => {
    if (noRoutineOnly && (c.status === 'inactive' || hasCurrentRoutine(c.id, programs))) return false;
    const matchSearch =
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      c.goal.toLowerCase().includes(search.toLowerCase());
    if (!matchSearch) return false;
    if (tab === "all") return true;
    return inTab(statusByClient.get(c.id)?.tab, tab);
  });

  const badgeFor = (clientId: string) => {
    const info = statusByClient.get(clientId);
    if (!info) return { label: "—", cls: "bg-muted text-muted-foreground" };
    switch (info.tab) {
      case "active": return { label: "Al día", cls: "bg-emerald-500/15 text-emerald-700 dark:text-emerald-400" };
      case "due_soon": return { label: `Por vencer · ${info.daysUntilDue}d`, cls: "bg-amber-500/15 text-amber-700 dark:text-amber-400" };
      case "overdue": return { label: `Vencida · ${Math.abs(info.daysUntilDue ?? 0)}d`, cls: "bg-red-500/15 text-red-700 dark:text-red-400" };
      case "no_subscription": return { label: "Sin suscripción", cls: "bg-muted text-muted-foreground" };
      case "suspended": return { label: "Suspendida", cls: "bg-red-500/15 text-red-700 dark:text-red-400" };
      case "inactive": return { label: "Inactiva", cls: "bg-muted text-muted-foreground" };
      default: return { label: "—", cls: "bg-muted text-muted-foreground" };
    }
  };

  const openNew = () => { setEditing(emptyClient()); setPassword(""); setAccessInfo(null); setDialogOpen(true); };
  const openEdit = (c: Client) => { setEditing({ ...c }); setPassword(""); setAccessInfo(null); setDialogOpen(true); };

  const slugify = (s: string) =>
    s.toLowerCase()
      .normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .replace(/[^a-z0-9]+/g, "")
      .trim();

  const generatePassword = () => {
    const slug = slugify(editing?.name || "");
    if (!slug) { toast.error("Primero ingresá el nombre"); return; }
    const year = new Date().getFullYear();
    setPassword(`${slug}${year}`);
  };

  const handleSave = async () => {
    if (!editing?.name) { toast.error("El nombre es obligatorio"); return; }
    const isNew = !clients.find(c => c.id === editing.id);

    if (isNew) {
      const emailTrim = (editing.email || "").trim().toLowerCase();
      if (!emailTrim || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailTrim)) {
        toast.error("Ingresá un email válido"); return;
      }
      if (!password || password.length < 6) {
        toast.error("Generá o ingresá una contraseña (mín. 6 caracteres)"); return;
      }
    }

    // Turning a suspended client "Activo" here would be undone by the automatic pause when her payment is overdue.
    const before = clients.find((c) => c.id === editing.id);
    let status = editing.status;
    if (before?.status === "suspended" && status === "active") {
      const overdue = reactivationBlockedDays(
        computeStatus(subs.find((x) => x.client_id === editing.id) ?? null, payments.filter((x) => x.client_id === editing.id)),
      );
      if (overdue !== null) {
        status = "suspended";
        toast.info(`${editing.name} sigue pausada: tiene el pago vencido hace ${overdue} días. Reiniciá el ciclo o registrá su pago desde su ficha.`);
      }
    }

    setSaving(true);
    await saveClient({ ...editing, status, email: editing.email?.trim().toLowerCase() || "" });

    if (isNew) {
      const email = (editing.email || "").trim().toLowerCase();
      try {
        const { data, error } = await supabase.rpc("set_client_credentials", {
          _client_id: editing.id,
          _email: email,
          _password: password,
        });
        if (error) throw error;
        const res = data as { ok?: boolean; error?: string };
        if (res?.error === "email_taken") {
          toast.error("Ese email ya está en uso por otra clienta");
          setSaving(false);
          return;
        }
        if (res?.error) {
          toast.warning("Cliente creado, pero no se pudieron generar credenciales.");
        } else {
          setAccessInfo({
            email,
            password,
            loginUrl: `${getPublicBase()}/descargar`,
            name: editing.name,
          });
        }
      } catch {
        toast.warning("Cliente creado, pero no se pudieron generar credenciales.");
      }
      await loadClients();
      setSaving(false);
      // No cerramos el dialog: mostramos la pantalla de acceso
      return;
    }

    setSaving(false);
    toast.success("Cliente guardado");
    await loadClients();
    setDialogOpen(false);
  };

  const accessMessage = accessInfo
    ? `¡Hola ${accessInfo.name.trim().split(/\s+/)[0]}! Te paso el acceso a tu app de entrenamiento personalizada 💪✨\n\n📲 1. Instalá la app en tu celular desde este link:\n${accessInfo.loginUrl}\n\n🔐 2. Abrí la app desde el ícono e ingresá con tus datos:\n📧 Email: ${accessInfo.email}\n🔑 Contraseña: ${accessInfo.password}\n\nAhí vas a ver tu rutina siempre actualizada. ¡Cualquier duda me escribís!`
    : "";

  const copyAccess = () => {
    navigator.clipboard.writeText(accessMessage);
    toast.success("Acceso copiado");
  };

  const sendWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(accessMessage)}`, "_blank");
  };

  const handleDelete = async (id: string) => {
    await deleteClient(id);
    await loadClients();
    toast.success("Cliente eliminado");
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="max-w-4xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-semibold">Clientes</h1>
        <Button onClick={openNew} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-10 px-5">
          <Plus className="h-4 w-4 mr-2" /> Nuevo Cliente
        </Button>
      </div>

      <div className="relative mb-4">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input placeholder="Buscar clientes..." value={search} onChange={(e) => setSearch(e.target.value)}
          className="pl-10 h-11 rounded-xl bg-card border-border" />
      </div>

      <div className="flex gap-2 mb-5 overflow-x-auto pb-1">
        {([
          { key: "active", label: "Activas" },
          { key: "due_soon", label: "Por vencer" },
          { key: "overdue", label: "Vencidas" },
          { key: "no_subscription", label: "Sin sub" },
          { key: "suspended", label: "Suspendidas" },
          { key: "inactive", label: "Inactivas" },
          { key: "all", label: "Todas" },
        ] as { key: TabKey; label: string }[]).map((t) => {
          const active = tab === t.key;
          return (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`shrink-0 text-xs px-3 h-8 rounded-full border transition-colors ${
                active
                  ? "bg-primary text-primary-foreground border-primary"
                  : "bg-card border-border text-muted-foreground hover:text-foreground"
              }`}
            >
              {t.label} <span className={`ml-1 ${active ? "opacity-80" : "opacity-60"}`}>{counts[t.key]}</span>
            </button>
          );
        })}
      </div>

      <AnimatePresence>
        <div className="flex gap-2 mb-4">
          <Button variant={noRoutineOnly ? 'secondary' : 'outline'} size="sm" onClick={() => { setNoRoutineOnly(!noRoutineOnly); setTab('all'); }}>Sin rutina asignada · {clients.filter(c => c.status !== 'inactive' && !hasCurrentRoutine(c.id, programs)).length}</Button>
          {noRoutineOnly && <Button variant="ghost" size="sm" onClick={() => setNoRoutineOnly(false)}>Quitar filtro</Button>}
        </div>
        <div className="space-y-2">
          {filtered.map((c) => {
            const badge = badgeFor(c.id);
            return (
              <motion.div key={c.id}
                initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="flex items-center justify-between p-4 bg-card rounded-xl shadow-studio hover:shadow-studio-card transition-shadow"
              >
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-medium text-foreground truncate">{c.name}</p>
                    <span className={`text-xs px-2 py-0.5 rounded-full whitespace-nowrap ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  <p className="text-sm text-muted-foreground truncate">{c.goal || "Sin objetivo"}</p>
                  <p className="text-xs text-muted-foreground mt-1">Rutina de entrenamiento: <span className={hasCurrentRoutine(c.id, programs) ? 'text-primary font-medium' : 'text-destructive'}>{hasCurrentRoutine(c.id, programs) ? 'Asignada' : 'Sin rutina'}</span></p>
                  {statusByClient.get(c.id)?.nextDue && <p className="text-xs text-muted-foreground mt-1">Vencimiento de asesoría: {statusByClient.get(c.id)?.nextDue}</p>}
                </div>
                <div className="flex items-center gap-1 ml-4">
                  <Button variant="ghost" size="icon" onClick={() => navigate(`/clients/${c.id}`)} className="h-8 w-8 hover:bg-primary/10">
                    <Eye className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => openEdit(c)} className="h-8 w-8 hover:bg-primary/10">
                    <Edit className="h-4 w-4" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(c.id)} className="h-8 w-8 hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </motion.div>
            );
          })}
          {filtered.length === 0 && (
            <p className="text-center text-muted-foreground py-12">
              {clients.length === 0 ? "No hay clientes aún. ¡Crea el primero!" : "No hay clientes en esta categoría."}
            </p>
          )}
        </div>
      </AnimatePresence>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader>
            <DialogTitle className="font-display">
              {accessInfo
                ? "Acceso de la clienta"
                : (editing && clients.find(c => c.id === editing.id) ? "Editar Cliente" : "Nuevo Cliente")}
            </DialogTitle>
          </DialogHeader>

          {accessInfo ? (
            <div className="space-y-4 mt-2">
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-4 space-y-2">
                <div className="flex items-center gap-2 text-primary">
                  <Check className="h-4 w-4" />
                  <p className="text-sm font-medium">¡{accessInfo.name} ya tiene acceso!</p>
                </div>
                <div className="text-xs text-muted-foreground space-y-1 pt-1">
                  <p><span className="text-foreground/70">📲 Instalar app:</span> <span className="font-mono">{accessInfo.loginUrl}</span></p>
                  <p><span className="text-foreground/70">📧 Email:</span> <span className="font-mono">{accessInfo.email}</span></p>
                  <p><span className="text-foreground/70">🔑 Contraseña:</span> <span className="font-mono">{accessInfo.password}</span></p>
                </div>
              </div>
              <div className="rounded-lg bg-muted/40 p-3 text-xs whitespace-pre-wrap font-mono text-muted-foreground max-h-40 overflow-y-auto">
                {accessMessage}
              </div>
              <div className="flex gap-2">
                <Button onClick={copyAccess} variant="outline" className="flex-1 rounded-lg">
                  <Copy className="h-4 w-4 mr-2" /> Copiar acceso
                </Button>
                <Button onClick={sendWhatsApp} className="flex-1 rounded-lg bg-[#25D366] hover:bg-[#1ebe5a] text-white">
                  <MessageCircle className="h-4 w-4 mr-2" /> WhatsApp
                </Button>
              </div>
              <Button onClick={() => setDialogOpen(false)} className="w-full bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg">
                Listo
              </Button>
            </div>
          ) : editing && (
            <div className="space-y-3 mt-2">
              <Input placeholder="Nombre completo *" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-10 rounded-lg" />
              <Input
                type="email"
                placeholder={clients.find(c => c.id === editing.id) ? "Email (opcional)" : "Email *"}
                value={editing.email || ""}
                onChange={(e) => setEditing({ ...editing, email: e.target.value })}
                className="h-10 rounded-lg"
              />
              {!clients.find(c => c.id === editing.id) && (
                <div className="flex gap-2">
                  <Input
                    placeholder="Contraseña *"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="h-10 rounded-lg flex-1"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={generatePassword}
                    className="h-10 rounded-lg px-3"
                    title="Generar nombre + año"
                  >
                    <RefreshCw className="h-4 w-4 mr-1" /> Generar
                  </Button>
                </div>
              )}
              <Input placeholder="Teléfono (opcional)" value={editing.phone || ""} onChange={(e) => setEditing({ ...editing, phone: e.target.value })} className="h-10 rounded-lg" />
              <Input placeholder="Objetivo" value={editing.goal} onChange={(e) => setEditing({ ...editing, goal: e.target.value })} className="h-10 rounded-lg" />
              <Textarea placeholder="Notas" value={editing.notes || ""} onChange={(e) => setEditing({ ...editing, notes: e.target.value })} className="rounded-lg" rows={3} />
              <div className="flex gap-2">
                <Button variant={editing.status === 'active' ? 'default' : 'outline'} size="sm"
                  onClick={() => setEditing({ ...editing, status: 'active' })}
                  className={editing.status === 'active' ? 'bg-accent text-accent-foreground' : ''}>
                  Activo
                </Button>
                <Button variant={editing.status === 'inactive' ? 'default' : 'outline'} size="sm"
                  onClick={() => setEditing({ ...editing, status: 'inactive' })}
                  className={editing.status === 'inactive' ? 'bg-muted text-muted-foreground' : ''}>
                  Inactivo
                </Button>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-lg" disabled={saving}>Cancelar</Button>
                <Button onClick={handleSave} disabled={saving} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg">
                  {saving ? "Guardando..." : "Guardar"}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
