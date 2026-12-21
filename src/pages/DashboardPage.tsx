import { useState } from "react";
import { useCoachRefresh } from "@/hooks/useCoachRefresh";
import { useNavigate } from "react-router-dom";
import { getClients, getProgramSummaries, getActiveTemplateCount, type ProgramSummary } from "@/lib/store";
import { getAllSubscriptions, getAllPayments, computeStatus, runAutoSuspendForCoach } from "@/lib/subscriptions";
import { hasCurrentRoutine } from '@/lib/coach-control';
import { Client } from "@/types";
import { useBrand } from "@/contexts/BrandContext";
import { Users, ClipboardList, Layers, Plus, ArrowRight, Calendar, Dumbbell } from "lucide-react";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import NewRoutineDialog from "@/components/NewRoutineDialog";
import DashboardSubscriptionsPanel from "@/components/DashboardSubscriptionsPanel";
import PendingPaymentsPanel from "@/components/PendingPaymentsPanel";
import SignupRequestsPanel from "@/components/SignupRequestsPanel";

const container = {
  hidden: {},
  show: { transition: { staggerChildren: 0.06 } },
};
const item = {
  hidden: { opacity: 0, y: 10 },
  show: { opacity: 1, y: 0, transition: { duration: 0.35, ease: [0.16, 1, 0.3, 1] as [number, number, number, number] } },
};

export default function DashboardPage() {
  const navigate = useNavigate();
  const { brand } = useBrand();
  const [clients, setClients] = useState<Client[]>([]);
  const [programs, setPrograms] = useState<ProgramSummary[]>([]);
  const [templateCount, setTemplateCount] = useState(0);
  const [activeSubsCount, setActiveSubsCount] = useState(0);
  const [routineDialogOpen, setRoutineDialogOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  useCoachRefresh(async () => {
    // Auto-suspende clientes con asesoría vencida hace 3+ días
    const suspended = await runAutoSuspendForCoach();
    const [c, p, t, subs, payments] = await Promise.all([getClients(), getProgramSummaries(), getActiveTemplateCount(), getAllSubscriptions(), getAllPayments()]);
    setClients(c); setPrograms(p); setTemplateCount(t);
    const activeIds = new Set(c.filter(cl => cl.status === 'active').map(cl => cl.id));
    setActiveSubsCount(subs.filter(s => activeIds.has(s.client_id) && ['active', 'due_soon'].includes(computeStatus(s, payments.filter(p => p.client_id === s.client_id)).status)).length);
    setLoading(false);
    if (suspended > 0) {
      const { toast } = await import("sonner");
      toast.warning(`${suspended} ${suspended === 1 ? "cliente fue suspendido" : "clientes fueron suspendidos"} por falta de pago (3+ días vencidos)`);
    }
  });

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const stats = [
    { label: "Clientes activos", value: activeSubsCount, total: clients.length, icon: Users, href: "/studio/clients", hint: "con asesoría" },
    { label: "Sin rutina asignada", value: clients.filter(c => c.status !== 'inactive' && !hasCurrentRoutine(c.id, programs)).length, icon: Dumbbell, href: '/studio/clients?filter=no_routine' },
    { label: "Rutinas creadas", value: programs.length, icon: ClipboardList, href: "/clients" },
    { label: "Plantillas", value: templateCount, icon: Layers, href: "/templates" },
  ];

  const quickActions = [
    { label: "Nuevo Cliente", path: "/clients?new=true", icon: Users },
    { label: "Nuevo Ejercicio", path: "/exercises?new=true", icon: Dumbbell },
    { label: "Nueva Plantilla", path: "/templates/new", icon: Layers },
  ];

  const recentPrograms = [...programs]
    .sort((a, b) => b.created_at.localeCompare(a.created_at))
    .slice(0, 5);

  return (
    <div className="max-w-5xl">
      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }}>
        <div className="flex items-start justify-between mb-8">
          <div>
            <h1 className="font-display text-3xl font-semibold mb-1">Bienvenida al Studio</h1>
            <p className="text-muted-foreground">Construye el progreso de hoy.</p>
          </div>
          <Button onClick={() => setRoutineDialogOpen(true)} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-11 px-5 shadow-sm">
            <Plus className="h-4 w-4 mr-2" /> Nueva Rutina
          </Button>
        </div>
      </motion.div>

      <motion.div variants={container} initial="hidden" animate="show" className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">
        {stats.map((s) => (
          <motion.div key={s.label} variants={item}
            onClick={() => navigate(s.href)}
            className="bg-card rounded-2xl p-5 shadow-studio hover:shadow-studio-card transition-all duration-300 cursor-pointer group border border-border/40 hover:border-primary/20"
          >
            <div className="flex items-center justify-between mb-3">
              <div className="h-9 w-9 rounded-xl bg-primary/8 flex items-center justify-center group-hover:bg-primary/12 transition-colors">
                <s.icon className="h-4 w-4 text-primary" />
              </div>
              <ArrowRight className="h-3.5 w-3.5 text-muted-foreground/40 group-hover:text-primary/60 transition-colors" />
            </div>
            <p className="font-display text-3xl font-semibold font-mono-data leading-none">{s.value}</p>
            <p className="text-xs text-muted-foreground mt-1.5">{s.label}</p>
            {s.total !== undefined && s.total !== s.value && (
              <p className="text-[10px] text-muted-foreground/60 mt-0.5">{s.total} total</p>
            )}
          </motion.div>
        ))}
      </motion.div>

      <motion.div variants={container} initial="hidden" animate="show" className="mb-10">
        <h2 className="font-display text-lg font-medium mb-3 text-foreground/80">Acciones rápidas</h2>
        <div className="flex flex-wrap gap-2.5">
          {quickActions.map((a) => (
            <motion.div key={a.label} variants={item}>
              <Button variant="outline" onClick={() => navigate(a.path)}
                className="h-10 px-4 rounded-xl border-border/60 hover:border-primary/30 hover:bg-primary/5 transition-all duration-200 text-sm">
                <a.icon className="h-3.5 w-3.5 mr-2 text-primary/70" />
                {a.label}
              </Button>
            </motion.div>
          ))}
        </div>
      </motion.div>

      <SignupRequestsPanel />

      <PendingPaymentsPanel clients={clients} onChange={async () => { setClients(await getClients()); }} />

      <DashboardSubscriptionsPanel clients={clients} programs={programs} onClientsChanged={async () => { const [c, s, p] = await Promise.all([getClients(), getAllSubscriptions(), getAllPayments()]); setClients(c); setActiveSubsCount(s.filter(sub => c.some(cl => cl.id === sub.client_id && cl.status === 'active') && ['active','due_soon'].includes(computeStatus(sub,p.filter(pay => pay.client_id === sub.client_id)).status)).length); }} />

      {recentPrograms.length > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.25 }}>
          <h2 className="font-display text-lg font-medium mb-3 text-foreground/80">Actividad reciente</h2>
          <div className="bg-card rounded-2xl border border-border/40 overflow-hidden shadow-studio">
            {recentPrograms.map((p, i) => {
              const client = clients.find(c => c.id === p.client_id);
              return (
                <div key={p.id}
                  onClick={() => navigate(`/routines/${p.id}`)}
                  className={`flex items-center justify-between px-5 py-3.5 cursor-pointer hover:bg-primary/3 transition-colors group ${i < recentPrograms.length - 1 ? 'border-b border-border/30' : ''}`}
                >
                  <div className="flex items-center gap-3.5 min-w-0">
                    <div className="h-8 w-8 rounded-lg bg-secondary/60 flex items-center justify-center shrink-0 group-hover:bg-primary/8 transition-colors">
                      <ClipboardList className="h-3.5 w-3.5 text-muted-foreground group-hover:text-primary transition-colors" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{p.name}</p>
                      <p className="text-xs text-muted-foreground truncate">
                        {client?.name || "Sin cliente"} · v{p.version}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground/60 shrink-0 ml-4">
                    <Calendar className="h-3 w-3" />
                    <span className="font-mono-data">{p.date}</span>
                  </div>
                </div>
              );
            })}
          </div>
        </motion.div>
      )}

      <NewRoutineDialog open={routineDialogOpen} onOpenChange={setRoutineDialogOpen} />
    </div>
  );
}
