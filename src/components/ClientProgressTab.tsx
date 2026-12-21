import { useEffect, useMemo, useState } from "react";
import { Loader2, Trash2, Calendar } from "lucide-react";
import { Button } from "@/components/ui/button";
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from "recharts";
import { toast } from "sonner";
import {
  ProgressEntry,
  getProgressByClient,
  deleteProgressEntry,
  getSignedPhotoUrl,
} from "@/lib/progress";

interface Props {
  clientId: string;
  clientName: string;
}

export default function ClientProgressTab({ clientId, clientName }: Props) {
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const load = async () => {
    setLoading(true);
    const data = await getProgressByClient(clientId);
    setEntries(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, [clientId]);

  const chartData = useMemo(() => {
    return [...entries]
      .filter((e) => e.weight_kg !== null)
      .reverse()
      .map((e) => ({
        date: new Date(e.date).toLocaleDateString("es-AR", { day: "2-digit", month: "short" }),
        weight: e.weight_kg,
      }));
  }, [entries]);

  const handleDelete = async (e: ProgressEntry) => {
    if (!confirm("¿Eliminar este registro? Las fotos también se borrarán.")) return;
    await deleteProgressEntry(e.id, e.photo_paths);
    toast.success("Registro eliminado");
    await load();
  };

  if (loading) {
    return <div className="flex justify-center py-12"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>;
  }

  if (entries.length === 0) {
    return (
      <div className="text-center py-16 px-6 rounded-2xl bg-card border border-border">
        <Calendar className="h-10 w-10 mx-auto text-muted-foreground mb-3" />
        <p className="font-medium text-foreground">Sin registros todavía</p>
        <p className="text-sm text-muted-foreground mt-1">
          Cuando {clientName.split(" ")[0]} cargue su primer check, vas a verlo acá.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Stats */}
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Total checks" value={String(entries.length)} />
        <Stat
          label="Peso actual"
          value={entries.find((e) => e.weight_kg !== null)?.weight_kg?.toFixed(1) + " kg" || "—"}
        />
        <Stat
          label="Último check"
          value={new Date(entries[0].date).toLocaleDateString("es-AR", { day: "numeric", month: "short" })}
        />
      </div>

      {/* Chart */}
      {chartData.length >= 2 && (
        <div className="rounded-2xl bg-card border border-border p-4">
          <p className="text-sm font-medium mb-3">Evolución del peso</p>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 5, right: 10, left: -10, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} />
                <YAxis tick={{ fontSize: 11, fill: "hsl(var(--muted-foreground))" }} domain={["dataMin - 1", "dataMax + 1"]} />
                <Tooltip contentStyle={{ background: "hsl(var(--card))", border: "1px solid hsl(var(--border))", borderRadius: 8, fontSize: 12 }} />
                <Line type="monotone" dataKey="weight" stroke="hsl(var(--primary))" strokeWidth={2.5} dot={{ r: 4, fill: "hsl(var(--primary))" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Entries list */}
      <div className="space-y-3">
        {entries.map((e) => (
          <CoachEntryCard key={e.id} entry={e} onDelete={() => handleDelete(e)} />
        ))}
      </div>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-xl bg-card border border-border p-3 text-center">
      <p className="text-[10px] uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="font-display text-lg font-semibold mt-1">{value}</p>
    </div>
  );
}

function CoachEntryCard({ entry, onDelete }: { entry: ProgressEntry; onDelete: () => void }) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: string[] = [];
      for (const p of entry.photo_paths) {
        const u = await getSignedPhotoUrl(p);
        if (u) out.push(u);
      }
      if (alive) setUrls(out);
    })();
    return () => { alive = false; };
  }, [entry.id]);

  return (
    <div className="rounded-2xl bg-card border border-border p-4">
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-display font-semibold">
            {new Date(entry.date).toLocaleDateString("es-AR", { weekday: "long", day: "numeric", month: "long" })}
          </p>
          {entry.weight_kg !== null && (
            <p className="font-mono-data text-2xl font-semibold text-primary mt-1">
              {entry.weight_kg.toFixed(1)} <span className="text-xs text-muted-foreground">kg</span>
            </p>
          )}
        </div>
        <Button variant="ghost" size="icon" className="h-8 w-8 text-muted-foreground hover:text-destructive" onClick={onDelete}>
          <Trash2 className="h-4 w-4" />
        </Button>
      </div>
      {entry.notes && (
        <div className="mt-3 rounded-lg bg-muted/40 px-3 py-2">
          <p className="text-sm text-foreground/80 leading-relaxed italic">"{entry.notes}"</p>
        </div>
      )}
      {urls.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mt-3">
          {urls.map((u, i) => (
            <a key={i} href={u} target="_blank" rel="noreferrer" className="block aspect-[3/4] rounded-lg overflow-hidden bg-muted">
              <img src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
