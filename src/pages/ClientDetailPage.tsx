import { useState, useEffect, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import { getClient, getProgramsByClient, saveProgram, setProgramAsActive, deactivateAllProgramsForClient } from "@/lib/store";
import { Client, WorkoutProgram } from "@/types";
import { Button } from "@/components/ui/button";
import { ArrowLeft, FileText, Copy, ExternalLink, Smartphone, Share2, Star, History } from "lucide-react";
import { cn } from "@/lib/utils";
import { motion } from "framer-motion";
import { exportRoutinePDF } from "@/lib/pdf";
import { v4 as uuid } from "uuid";
import { toast } from "sonner";
import { userFacingMessage } from "@/lib/session";
import { format, parseISO } from "date-fns";
import { es } from "date-fns/locale";
import NewRoutineDialog from "@/components/NewRoutineDialog";
import ShareAccessDialog from "@/components/ShareAccessDialog";
import ClientWorkoutSessions from "@/components/ClientWorkoutSessions";
import ClientProgressTab from "@/components/ClientProgressTab";
import CheckScheduleCard from "@/components/CheckScheduleCard";
import ClientSubscriptionTab from "@/components/ClientSubscriptionTab";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export default function ClientDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialTab = searchParams.get("tab") || "routines";
  const [activeTab, setActiveTab] = useState(initialTab);
  const [client, setClient] = useState<Client | null>(null);
  const [programs, setPrograms] = useState<WorkoutProgram[]>([]);
  const [dialogOpen, setDialogOpen] = useState(false);
  const [shareOpen, setShareOpen] = useState(false);
  const [loading, setLoading] = useState(true);

  const handleTabChange = (v: string) => {
    setActiveTab(v);
    const next = new URLSearchParams(searchParams);
    if (v === "routines") next.delete("tab");
    else next.set("tab", v);
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    loadData();
  }, [id]);

  const loadData = async () => {
    const c = await getClient(id!);
    if (c) {
      setClient(c);
      const p = await getProgramsByClient(c.id);
      setPrograms(p);
    }
    setLoading(false);
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  if (!client) return (
    <div className="text-center py-20">
      <p className="text-muted-foreground">Cliente no encontrado</p>
      <Button variant="outline" onClick={() => navigate("/clients")} className="mt-4">Volver</Button>
    </div>
  );

  const duplicateProgram = async (programId: string) => {
    const original = programs.find(p => p.id === programId);
    if (!original) return;
    const dup: WorkoutProgram = {
      ...original,
      id: uuid(),
      name: `${original.name} (copia)`,
      version: original.version + 1,
      created_at: new Date().toISOString(),
      blocks: original.blocks.map(b => ({
        ...b, id: uuid(),
        items: b.items.map(i => ({ ...i, id: uuid() }))
      }))
    };
    try {
      await saveProgram(dup);
    } catch (e) {
      console.error(e);
      toast.error(userFacingMessage(e, "No se pudo duplicar la rutina"));
      return;
    }
    toast.success("Rutina duplicada");
    await loadData();
  };

  const handleSetActive = async (programId: string) => {
    if (!client) return;
    await setProgramAsActive(programId, client.id);
    toast.success("Esta es la rutina que verá el cliente en su portal");
    await loadData();
  };

  const handleDeactivate = async () => {
    if (!client) return;
    await deactivateAllProgramsForClient(client.id);
    toast.success("Rutina desactivada. El cliente verá un aviso de plan inactivo.");
    await loadData();
  };

  return (
    <div className="max-w-4xl">
      <Button variant="ghost" onClick={() => navigate("/clients")} className="mb-4 -ml-2 text-muted-foreground hover:text-foreground">
        <ArrowLeft className="h-4 w-4 mr-2" /> Clientes
      </Button>

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-start justify-between mb-6">
          <div>
            <h1 className="font-display text-2xl font-semibold">{client.name}</h1>
            <div className="flex items-center gap-3 mt-1 text-sm text-muted-foreground">
              {client.email && <span>{client.email}</span>}
              {client.phone && <span>• {client.phone}</span>}
              <span className={`px-2 py-0.5 rounded-full text-xs ${client.status === 'active' ? 'bg-accent text-accent-foreground' : 'bg-muted text-muted-foreground'}`}>
                {client.status === 'active' ? 'Activo' : 'Inactivo'}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={() => setShareOpen(true)} className="rounded-xl">
              <Share2 className="h-4 w-4 mr-2" /> Compartir acceso
            </Button>
            <Button onClick={() => setDialogOpen(true)}
              className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl">
              Nueva Rutina
            </Button>
          </div>
        </div>

        {client.goal && (
          <div className="bg-card rounded-xl p-4 shadow-studio mb-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Objetivo</p>
            <p className="text-foreground">{client.goal}</p>
          </div>
        )}
        {client.notes && (
          <div className="bg-card rounded-xl p-4 shadow-studio mb-4">
            <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">Notas</p>
            <p className="text-foreground">{client.notes}</p>
          </div>
        )}

        <Tabs value={activeTab} onValueChange={handleTabChange} className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="routines">Rutinas</TabsTrigger>
            <TabsTrigger value="progress">Progreso</TabsTrigger>
            <TabsTrigger value="subscription">Asesoría</TabsTrigger>
          </TabsList>

          <TabsContent value="routines">
            {programs.length === 0 ? (
              <p className="text-muted-foreground py-8 text-center">Sin rutinas asignadas aún.</p>
            ) : (
              <RoutinesList
                programs={programs}
                onSetActive={handleSetActive}
                onDeactivate={handleDeactivate}
                onEdit={(id) => navigate(`/routines/${id}`)}
                onPreview={(id) => window.open(`/preview-cliente/${id}`, "_blank")}
                onDuplicate={duplicateProgram}
                onPdf={(p) => exportRoutinePDF(p, client)}
              />
            )}
          </TabsContent>

          <TabsContent value="progress" className="space-y-6">
            <CheckScheduleCard
              clientId={client.id}
              initialDate={client.check_start_date ?? null}
              onChange={(d) => setClient((c) => (c ? { ...c, check_start_date: d } : c))}
            />
            <ClientWorkoutSessions clientId={client.id} />
            <ClientProgressTab clientId={client.id} clientName={client.name} />
          </TabsContent>

          <TabsContent value="subscription">
            <ClientSubscriptionTab clientId={client.id} clientName={client.name} />
          </TabsContent>
        </Tabs>
      </motion.div>

      <NewRoutineDialog open={dialogOpen} onOpenChange={setDialogOpen} clientId={client.id} />
      <ShareAccessDialog open={shareOpen} onOpenChange={setShareOpen} clientId={client.id} clientName={client.name} clientEmail={client.email} />
    </div>
  );
}

function formatDate(d: string) {
  try {
    return format(parseISO(d), "d MMM yyyy", { locale: es });
  } catch {
    return d;
  }
}

function formatDateTime(d: string) {
  try {
    return format(parseISO(d), "d MMM yyyy · HH:mm", { locale: es });
  } catch {
    return d;
  }
}

function relativeFromNow(d: string) {
  try {
    const then = parseISO(d).getTime();
    const diff = Date.now() - then;
    const mins = Math.floor(diff / 60000);
    if (mins < 1) return "hace instantes";
    if (mins < 60) return `hace ${mins} min`;
    const hrs = Math.floor(mins / 60);
    if (hrs < 24) return `hace ${hrs} h`;
    const days = Math.floor(hrs / 24);
    if (days < 7) return `hace ${days} d`;
    if (days < 30) return `hace ${Math.floor(days / 7)} sem`;
    if (days < 365) return `hace ${Math.floor(days / 30)} mes`;
    return `hace ${Math.floor(days / 365)} año`;
  } catch {
    return "";
  }
}

interface RoutinesListProps {
  programs: WorkoutProgram[];
  onSetActive: (id: string) => void;
  onDeactivate: () => void;
  onEdit: (id: string) => void;
  onPreview: (id: string) => void;
  onDuplicate: (id: string) => void;
  onPdf: (p: WorkoutProgram) => void;
}

function RoutinesList({ programs, onSetActive, onDeactivate, onEdit, onPreview, onDuplicate, onPdf }: RoutinesListProps) {
  const { active, latest, history } = useMemo(() => {
    const sorted = [...programs].sort((a, b) => {
      const da = (a as any).updated_at || a.created_at || a.date || "";
      const db = (b as any).updated_at || b.created_at || b.date || "";
      return db.localeCompare(da);
    });
    const activeProg = sorted.find((p) => p.is_latest) || null;
    // "Última asignada": rutina que fue activa más recientemente (la última a la que le quitaste la estrella).
    // Como al activar/desactivar se actualiza updated_at, la primera no-activa por updated_at es la última que estuvo asignada.
    const latestProg = !activeProg ? sorted.find((p) => !p.is_latest) || null : null;
    const historyProgs = sorted.filter((p) => p.id !== activeProg?.id && p.id !== latestProg?.id);
    return { active: activeProg, latest: latestProg, history: historyProgs };
  }, [programs]);

  return (
    <div className="space-y-6">
      {active && (
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-primary font-semibold mb-2 px-1">
            Rutina activa
          </p>
          <RoutineRow
            program={active}
            isActive
            isLatestAssigned
            onToggleActive={onDeactivate}
            onEdit={onEdit}
            onPreview={onPreview}
            onDuplicate={onDuplicate}
            onPdf={onPdf}
          />
        </div>
      )}

      {latest && (
        <div>
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-semibold mb-2 px-1">
            Última asignada · sin activar
          </p>
          <RoutineRow
            program={latest}
            isActive={false}
            isLatestAssigned
            onToggleActive={() => onSetActive(latest.id)}
            onEdit={onEdit}
            onPreview={onPreview}
            onDuplicate={onDuplicate}
            onPdf={onPdf}
          />
        </div>
      )}

      {history.length > 0 && (
        <div>
          <div className="flex items-center gap-2 mb-2 px-1">
            <History className="h-3.5 w-3.5 text-muted-foreground" />
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground font-semibold">
              Historial · {history.length} {history.length === 1 ? "rutina" : "rutinas"}
            </p>
          </div>
          <div className="space-y-2">
            {history.map((p) => (
              <RoutineRow
                key={p.id}
                program={p}
                isActive={false}
                isLatestAssigned={false}
                onToggleActive={() => onSetActive(p.id)}
                onEdit={onEdit}
                onPreview={onPreview}
                onDuplicate={onDuplicate}
                onPdf={onPdf}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function RoutineRow({
  program: p,
  isActive,
  isLatestAssigned = false,
  onToggleActive,
  onEdit,
  onPreview,
  onDuplicate,
  onPdf,
}: {
  program: WorkoutProgram;
  isActive: boolean;
  isLatestAssigned?: boolean;
  onToggleActive: () => void;
  onEdit: (id: string) => void;
  onPreview: (id: string) => void;
  onDuplicate: (id: string) => void;
  onPdf: (p: WorkoutProgram) => void;
}) {
  const lastActivityTs = (p as any).updated_at || p.created_at;
  const createdTs = p.created_at || p.date;
  return (
    <div
      className={cn(
        "flex items-center justify-between p-4 bg-card rounded-xl shadow-studio hover:shadow-studio-card transition-all",
        isActive && "ring-2 ring-primary/60 bg-primary/[0.03]",
        !isActive && isLatestAssigned && "ring-1 ring-primary/30"
      )}
    >
      <button
        onClick={onToggleActive}
        title={isActive ? "Click para desactivar (ocultar al cliente)" : "Marcar como activa para el cliente"}
        className={cn(
          "mr-3 flex-shrink-0 transition-colors cursor-pointer",
          isActive ? "text-primary hover:text-primary/70" : "text-muted-foreground hover:text-primary"
        )}
      >
        <Star className={cn("h-5 w-5", isActive && "fill-current")} />
      </button>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="font-medium text-foreground truncate">{p.name}</p>
          {isActive && (
            <span className="text-[10px] uppercase tracking-wide font-semibold px-2 py-0.5 rounded-full bg-primary/15 text-primary">
              Activa
            </span>
          )}
          {!isActive && isLatestAssigned && (
            <span className="text-[10px] uppercase tracking-wide font-semibold px-2 py-0.5 rounded-full bg-muted text-foreground/70">
              Última asignada
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">
          {createdTs ? formatDate(createdTs) : ""}
          {p.objective && <> · {p.objective}</>}
          {" · "}
          <span className="font-mono-data">v{p.version}</span>
        </p>
        {lastActivityTs && (
          <p className="text-xs text-muted-foreground/80 mt-0.5">
            {isActive ? "Activada" : isLatestAssigned ? "Desactivada" : "Última actividad"}: {formatDateTime(lastActivityTs)} · <span className="text-foreground/60">{relativeFromNow(lastActivityTs)}</span>
          </p>
        )}
      </div>

      <div className="flex items-center gap-1 ml-4">
        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10" onClick={() => onEdit(p.id)} title="Editar">
          <ExternalLink className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10" onClick={() => onPreview(p.id)} title="Vista previa móvil">
          <Smartphone className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10" onClick={() => onDuplicate(p.id)} title="Duplicar">
          <Copy className="h-4 w-4" />
        </Button>
        <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10" onClick={() => onPdf(p)} title="Exportar PDF">
          <FileText className="h-4 w-4" />
        </Button>
      </div>
    </div>
  );
}
