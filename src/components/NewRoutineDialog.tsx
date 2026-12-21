import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getTemplates } from "@/lib/store";
import { WorkoutTemplate } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { FilePlus, Layers, Target, Tag, Search } from "lucide-react";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  clientId?: string;
}

export default function NewRoutineDialog({ open, onOpenChange, clientId }: Props) {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [search, setSearch] = useState("");

  useEffect(() => {
    if (open) {
      getTemplates().then(data => setTemplates(data.filter(t => t.status === 'active')));
    }
  }, [open]);

  const filtered = templates.filter(t => {
    if (!search) return true;
    const q = search.toLowerCase();
    return t.name.toLowerCase().includes(q) ||
      (t.category || "").toLowerCase().includes(q) ||
      (t.objective || "").toLowerCase().includes(q);
  });

  const buildUrl = (base: string, extra?: Record<string, string>) => {
    const params = new URLSearchParams();
    if (clientId) params.set("client", clientId);
    if (extra) Object.entries(extra).forEach(([k, v]) => params.set(k, v));
    const qs = params.toString();
    return qs ? `${base}?${qs}` : base;
  };

  const handleFromScratch = () => {
    onOpenChange(false); setSearch("");
    navigate(buildUrl("/routines/new"));
  };

  const handleFromTemplate = (template: WorkoutTemplate) => {
    onOpenChange(false); setSearch("");
    navigate(buildUrl("/routines/new", { template: template.id }));
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSearch(""); }}>
      <DialogContent className="sm:max-w-xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Crear nueva rutina</DialogTitle>
          <DialogDescription>Elige cómo empezar tu rutina</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 mt-2">
          <Card className="cursor-pointer hover:shadow-md transition-all border-2 border-dashed border-primary/30 hover:border-primary rounded-xl" onClick={handleFromScratch}>
            <CardContent className="p-5 flex items-center gap-4">
              <div className="h-12 w-12 rounded-xl bg-primary/10 flex items-center justify-center shrink-0"><FilePlus className="h-6 w-6 text-primary" /></div>
              <div><h3 className="font-medium text-foreground">Desde cero</h3><p className="text-sm text-muted-foreground">Crea una rutina completamente nueva</p></div>
            </CardContent>
          </Card>
          {templates.length > 0 && (
            <>
              <div className="flex items-center gap-2 mt-2 mb-1"><Layers className="h-4 w-4 text-muted-foreground" /><span className="text-sm font-medium text-muted-foreground">Desde plantilla</span></div>
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input placeholder="Buscar por nombre, categoría u objetivo..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9 rounded-lg bg-secondary/50" />
              </div>
              {filtered.length === 0 && <p className="text-sm text-muted-foreground text-center py-4">No se encontraron plantillas</p>}
              {filtered.map(t => {
                const exerciseCount = t.blocks.reduce((sum, b) => sum + b.items.filter(i => i.item_type === 'exercise').length, 0);
                return (
                  <Card key={t.id} className="cursor-pointer hover:shadow-md transition-all rounded-xl hover:border-primary/40" onClick={() => handleFromTemplate(t)}>
                    <CardContent className="p-4 flex items-center gap-4">
                      <div className="h-10 w-10 rounded-lg bg-secondary flex items-center justify-center shrink-0"><Layers className="h-5 w-5 text-primary" /></div>
                      <div className="flex-1 min-w-0">
                        <h3 className="font-medium text-foreground text-sm truncate">{t.name}</h3>
                        <div className="flex items-center gap-2 mt-0.5 flex-wrap">
                          {t.category && <Badge variant="secondary" className="text-xs rounded-md"><Tag className="h-2.5 w-2.5 mr-0.5" /> {t.category}</Badge>}
                          <span className="text-xs text-muted-foreground">{t.blocks.length} bloques · {exerciseCount} ejercicios</span>
                        </div>
                        {t.objective && <p className="text-xs text-muted-foreground mt-0.5 flex items-center gap-1 truncate"><Target className="h-2.5 w-2.5 shrink-0" /> {t.objective}</p>}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
