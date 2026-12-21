import { useEffect, useState } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getProgram, getClient, getBrandSettings, getExercises } from "@/lib/store";
import ClientPortalView, { PortalProgramData } from "@/components/client-portal/ClientPortalView";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Smartphone } from "lucide-react";

export default function PreviewClientePage() {
  const { programId } = useParams<{ programId: string }>();
  const navigate = useNavigate();
  const [data, setData] = useState<PortalProgramData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      if (!programId) return;
      const program = await getProgram(programId);
      if (!program) {
        setLoading(false);
        return;
      }
      const [client, brand, exercises] = await Promise.all([
        getClient(program.client_id),
        getBrandSettings(),
        getExercises(),
      ]);
      const exMap = new Map(exercises.map((e) => [e.id, e.youtube_url || ""]));
      const portalData: PortalProgramData = {
        client: { id: client?.id || "", name: client?.name || "Cliente", goal: client?.goal, notes: client?.notes },
        brand,
        program: {
          ...program,
          blocks: program.blocks.map((b) => ({
            ...b,
            items: b.items.map((i) => ({
              ...i,
              resolved_youtube_url: i.youtube_url || (i.exercise_id ? exMap.get(i.exercise_id) || "" : ""),
            })),
          })),
        } as any,
      };
      setData(portalData);
      setLoading(false);
    })();
  }, [programId]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" />
      </div>
    );
  }
  if (!data) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Rutina no encontrada</p>
        <Button variant="outline" onClick={() => navigate(-1)} className="mt-4">Volver</Button>
      </div>
    );
  }

  return (
    <div className="-m-6 md:-m-8">
      {/* Barra superior de preview */}
      <div className="bg-muted/60 border-b border-border px-4 py-2 flex items-center gap-3 sticky top-0 z-40">
        <Button variant="ghost" size="sm" onClick={() => navigate(-1)} className="-ml-2">
          <ArrowLeft className="h-4 w-4 mr-1" /> Volver
        </Button>
        <div className="flex-1 flex items-center gap-2 text-xs text-muted-foreground">
          <Smartphone className="h-3.5 w-3.5" />
          Vista previa móvil del cliente
        </div>
      </div>

      {/* Marco mobile-first */}
      <div className="bg-muted/30 min-h-[calc(100vh-3rem)] py-6 px-4 flex justify-center">
        <div className="w-full max-w-[420px] rounded-3xl overflow-hidden shadow-2xl border border-border bg-background">
          <ClientPortalView data={data} />
        </div>
      </div>
    </div>
  );
}
