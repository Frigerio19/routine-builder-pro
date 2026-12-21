import { useState, useEffect } from "react";
import { getTemplates } from "@/lib/store";
import { WorkoutTemplate, WorkoutBlock } from "@/types";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from "@/components/ui/dialog";
import { Layers, Target, Tag, Search } from "lucide-react";
import { v4 as uuid } from "uuid";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onImport: (blocks: WorkoutBlock[], visibleColumns?: string[]) => void;
}

export default function ImportTemplateDialog({ open, onOpenChange, onImport }: Props) {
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

  const handleSelect = (t: WorkoutTemplate) => {
    const clonedBlocks: WorkoutBlock[] = t.blocks.map(b => ({
      ...b, id: uuid(), program_id: "",
      items: b.items.map(i => ({ ...i, id: uuid() })),
    }));
    onImport(clonedBlocks, t.visible_columns);
    onOpenChange(false); setSearch("");
  };

  return (
    <Dialog open={open} onOpenChange={(v) => { onOpenChange(v); if (!v) setSearch(""); }}>
      <DialogContent className="sm:max-w-xl max-h-[80vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Importar plantilla</DialogTitle>
          <DialogDescription>Los bloques actuales serán reemplazados por los de la plantilla seleccionada</DialogDescription>
        </DialogHeader>
        <div className="grid gap-3 mt-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input placeholder="Buscar por nombre, categoría u objetivo..." value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9 h-9 rounded-lg bg-secondary/50" />
          </div>
          {filtered.length === 0 && (
            <p className="text-sm text-muted-foreground text-center py-8">
              {templates.length === 0 ? "No hay plantillas disponibles. Crea una desde la sección Plantillas." : "No se encontraron plantillas"}
            </p>
          )}
          {filtered.map(t => {
            const exerciseCount = t.blocks.reduce((sum, b) => sum + b.items.filter(i => i.item_type === 'exercise').length, 0);
            return (
              <Card key={t.id} className="cursor-pointer hover:shadow-md transition-all rounded-xl hover:border-primary/40" onClick={() => handleSelect(t)}>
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
        </div>
      </DialogContent>
    </Dialog>
  );
}
