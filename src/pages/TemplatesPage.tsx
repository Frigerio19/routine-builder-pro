import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { getTemplates, deleteTemplate, duplicateTemplate, saveTemplate } from "@/lib/store";
import { WorkoutTemplate, TEMPLATE_CATEGORIES } from "@/types";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Plus, Search, Copy, Trash2, Edit, Archive, ArchiveRestore, Target, Tag, Layers } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";

export default function TemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<WorkoutTemplate[]>([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [loading, setLoading] = useState(true);

  const refresh = async () => {
    const data = await getTemplates();
    setTemplates(data);
    setLoading(false);
  };

  useEffect(() => { refresh(); }, []);

  const filtered = templates.filter(t => {
    const q = search.toLowerCase();
    const matchesSearch = !q || t.name.toLowerCase().includes(q) || (t.objective || "").toLowerCase().includes(q) || t.category.toLowerCase().includes(q);
    const matchesCategory = categoryFilter === "all" || t.category === categoryFilter;
    return matchesSearch && matchesCategory;
  });

  const activeTemplates = filtered.filter(t => t.status === 'active');
  const archivedTemplates = filtered.filter(t => t.status === 'archived');

  const handleDuplicate = async (id: string) => {
    await duplicateTemplate(id);
    await refresh();
    toast.success("Plantilla duplicada");
  };

  const handleDelete = async (id: string) => {
    await deleteTemplate(id);
    await refresh();
    toast.success("Plantilla eliminada");
  };

  const handleArchive = async (t: WorkoutTemplate) => {
    await saveTemplate({ ...t, status: t.status === 'active' ? 'archived' : 'active' });
    await refresh();
    toast.success(t.status === 'active' ? "Plantilla archivada" : "Plantilla restaurada");
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <h1 className="font-display text-2xl font-semibold">Plantillas</h1>
        <Button onClick={() => navigate("/templates/new")} className="rounded-xl h-10">
          <Plus className="h-4 w-4 mr-2" /> Nueva plantilla
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-3 mb-6">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar plantilla..." value={search} onChange={e => setSearch(e.target.value)} className="pl-10 h-10 rounded-xl bg-card" />
        </div>
        <div className="flex gap-1.5 flex-wrap">
          <Button variant={categoryFilter === "all" ? "default" : "outline"} size="sm" className="rounded-lg text-xs h-8" onClick={() => setCategoryFilter("all")}>Todas</Button>
          {TEMPLATE_CATEGORIES.map(cat => (
            <Button key={cat} variant={categoryFilter === cat ? "default" : "outline"} size="sm" className="rounded-lg text-xs h-8" onClick={() => setCategoryFilter(cat)}>{cat}</Button>
          ))}
        </div>
      </div>

      {activeTemplates.length === 0 && archivedTemplates.length === 0 ? (
        <div className="text-center py-16 text-muted-foreground">
          <Layers className="h-12 w-12 mx-auto mb-4 opacity-40" />
          <p className="mb-2 text-lg">No hay plantillas todavía</p>
          <p className="text-sm mb-4">Crea tu primera plantilla para armar rutinas mucho más rápido</p>
          <Button onClick={() => navigate("/templates/new")} className="rounded-xl"><Plus className="h-4 w-4 mr-2" /> Crear plantilla</Button>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 mb-8">
            {activeTemplates.map(t => (
              <TemplateCard key={t.id} template={t}
                onEdit={() => navigate(`/templates/${t.id}`)}
                onDuplicate={() => handleDuplicate(t.id)}
                onArchive={() => handleArchive(t)}
                onDelete={() => handleDelete(t.id)} />
            ))}
          </div>
          {archivedTemplates.length > 0 && (
            <>
              <h2 className="text-sm font-medium text-muted-foreground mb-3 flex items-center gap-2">
                <Archive className="h-4 w-4" /> Archivadas ({archivedTemplates.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 opacity-60">
                {archivedTemplates.map(t => (
                  <TemplateCard key={t.id} template={t}
                    onEdit={() => navigate(`/templates/${t.id}`)}
                    onDuplicate={() => handleDuplicate(t.id)}
                    onArchive={() => handleArchive(t)}
                    onDelete={() => handleDelete(t.id)} />
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

function TemplateCard({ template: t, onEdit, onDuplicate, onArchive, onDelete }: {
  template: WorkoutTemplate; onEdit: () => void; onDuplicate: () => void; onArchive: () => void; onDelete: () => void;
}) {
  const blockCount = t.blocks.length;
  const exerciseCount = t.blocks.reduce((sum, b) => sum + b.items.filter(i => i.item_type === 'exercise').length, 0);

  return (
    <Card className="group hover:shadow-md transition-all duration-200 cursor-pointer rounded-xl border-l-2 border-primary/40 hover:border-primary" onClick={onEdit}>
      <CardContent className="p-5">
        <div className="flex items-start justify-between mb-3">
          <div className="flex-1 min-w-0">
            <h3 className="font-medium text-foreground truncate text-base">{t.name}</h3>
            {t.objective && <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-1 truncate"><Target className="h-3 w-3 shrink-0" /> {t.objective}</p>}
          </div>
        </div>
        <div className="flex items-center gap-2 mb-3 flex-wrap">
          {t.category && <Badge variant="secondary" className="text-xs rounded-md"><Tag className="h-3 w-3 mr-1" /> {t.category}</Badge>}
          {t.level && <Badge variant="outline" className="text-xs rounded-md">{t.level}</Badge>}
        </div>
        <div className="flex items-center gap-3 text-xs text-muted-foreground mb-3">
          <span>{blockCount} bloque{blockCount !== 1 ? 's' : ''}</span><span>·</span><span>{exerciseCount} ejercicio{exerciseCount !== 1 ? 's' : ''}</span>
        </div>
        <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition-opacity" onClick={e => e.stopPropagation()}>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={onEdit}><Edit className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary" onClick={onDuplicate}><Copy className="h-3.5 w-3.5" /></Button>
          <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-foreground" onClick={onArchive}>
            {t.status === 'active' ? <Archive className="h-3.5 w-3.5" /> : <ArchiveRestore className="h-3.5 w-3.5" />}
          </Button>
          <AlertDialog>
            <AlertDialogTrigger asChild>
              <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-destructive/10 text-muted-foreground hover:text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader><AlertDialogTitle>¿Eliminar plantilla?</AlertDialogTitle><AlertDialogDescription>Esta acción no se puede deshacer.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel>Cancelar</AlertDialogCancel><AlertDialogAction onClick={onDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">Eliminar</AlertDialogAction></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </CardContent>
    </Card>
  );
}
