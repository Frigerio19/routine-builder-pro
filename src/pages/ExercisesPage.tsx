import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getExercises, saveExercise, deleteExercise } from "@/lib/store";
import { Exercise } from "@/types";
import { useBrand } from "@/contexts/BrandContext";
import { v4 as uuid } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Plus, Search, Trash2, Edit, ExternalLink, Dumbbell } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";

const emptyExercise = (): Exercise => ({
  id: uuid(), name: "", muscle_group: "", category: "", description: "",
  youtube_url: "", thumbnail_url: "", status: "active",
});

export default function ExercisesPage() {
  const [searchParams] = useSearchParams();
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [search, setSearch] = useState("");
  const [filterMuscle, setFilterMuscle] = useState<string>("all");
  const [filterCategory, setFilterCategory] = useState<string>("all");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Exercise | null>(null);
  const [loading, setLoading] = useState(true);
  const { muscleGroups: MUSCLE_GROUPS, exerciseCategories: EXERCISE_CATEGORIES } = useBrand();

  const loadExercises = async () => {
    const data = await getExercises();
    setExercises(data);
    setLoading(false);
  };

  useEffect(() => {
    loadExercises().then(() => {
      if (searchParams.get("new") === "true") openNew();
    });
  }, []);

  const filtered = exercises.filter(e => {
    const q = search.toLowerCase();
    const matchSearch = e.name.toLowerCase().includes(q) ||
      e.muscle_group.toLowerCase().includes(q) ||
      e.category.toLowerCase().includes(q);
    const matchMuscle = filterMuscle === "all" || e.muscle_group === filterMuscle;
    const matchCat = filterCategory === "all" || e.category === filterCategory;
    return matchSearch && matchMuscle && matchCat;
  });

  const openNew = () => { setEditing(emptyExercise()); setDialogOpen(true); };
  const openEdit = (e: Exercise) => { setEditing({ ...e }); setDialogOpen(true); };

  const handleSave = async () => {
    if (!editing?.name || !editing?.muscle_group || !editing?.category) {
      toast.error("Nombre, grupo muscular y categoría son obligatorios");
      return;
    }
    await saveExercise(editing);
    await loadExercises();
    setDialogOpen(false);
    toast.success("Ejercicio guardado");
  };

  const handleDelete = async (id: string) => {
    await deleteExercise(id);
    await loadExercises();
    toast.success("Ejercicio eliminado");
  };

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  return (
    <div className="max-w-5xl">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h1 className="font-display text-2xl font-semibold">Biblioteca de Ejercicios</h1>
          <p className="text-sm text-muted-foreground mt-0.5">{exercises.length} ejercicios en tu biblioteca</p>
        </div>
        <Button onClick={openNew} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-10 px-5 shadow-sm">
          <Plus className="h-4 w-4 mr-2" /> Nuevo Ejercicio
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-3 mb-6">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Buscar por nombre, grupo muscular o categoría..." value={search} onChange={(e) => setSearch(e.target.value)}
            className="pl-10 h-10 rounded-xl bg-card border-border/60" />
        </div>
        <Select value={filterMuscle} onValueChange={setFilterMuscle}>
          <SelectTrigger className="w-full sm:w-44 h-10 rounded-xl bg-card border-border/60"><SelectValue placeholder="Grupo muscular" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todos los grupos</SelectItem>
            {MUSCLE_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
          </SelectContent>
        </Select>
        <Select value={filterCategory} onValueChange={setFilterCategory}>
          <SelectTrigger className="w-full sm:w-40 h-10 rounded-xl bg-card border-border/60"><SelectValue placeholder="Categoría" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Todas</SelectItem>
            {EXERCISE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
          </SelectContent>
        </Select>
      </div>

      <AnimatePresence>
        <div className="bg-card rounded-2xl border border-border/40 overflow-hidden shadow-studio">
          {filtered.length === 0 ? (
            <div className="text-center py-16">
              <Dumbbell className="h-8 w-8 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-muted-foreground">No hay ejercicios. ¡Crea el primero!</p>
            </div>
          ) : (
            filtered.map((ex, i) => (
              <motion.div key={ex.id}
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className={`flex items-center gap-4 px-5 py-3.5 hover:bg-primary/3 transition-colors group ${i < filtered.length - 1 ? 'border-b border-border/30' : ''}`}
              >
                <div className="h-10 w-10 rounded-xl bg-secondary/50 flex items-center justify-center shrink-0 group-hover:bg-primary/8 transition-colors">
                  <Dumbbell className="h-4 w-4 text-muted-foreground group-hover:text-primary transition-colors" />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-foreground text-sm truncate">{ex.name}</p>
                  <div className="flex items-center gap-2 mt-0.5">
                    <Badge variant="secondary" className="text-[10px] px-1.5 py-0 h-5 rounded-md font-normal">{ex.muscle_group}</Badge>
                    <Badge variant="outline" className="text-[10px] px-1.5 py-0 h-5 rounded-md font-normal border-border/50">{ex.category}</Badge>
                    {ex.description && <span className="text-xs text-muted-foreground/60 truncate hidden sm:inline">{ex.description}</span>}
                  </div>
                </div>
                <div className="flex items-center gap-0.5 shrink-0 opacity-0 group-hover:opacity-100 transition-opacity">
                  {ex.youtube_url && (
                    <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-primary/10" asChild>
                      <a href={ex.youtube_url} target="_blank" rel="noreferrer"><ExternalLink className="h-3.5 w-3.5" /></a>
                    </Button>
                  )}
                  <Button variant="ghost" size="icon" onClick={() => openEdit(ex)} className="h-8 w-8 hover:bg-primary/10">
                    <Edit className="h-3.5 w-3.5" />
                  </Button>
                  <Button variant="ghost" size="icon" onClick={() => handleDelete(ex.id)} className="h-8 w-8 hover:bg-destructive/10 text-muted-foreground hover:text-destructive">
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </motion.div>
            ))
          )}
        </div>
      </AnimatePresence>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display">{editing && exercises.find(e => e.id === editing.id) ? "Editar" : "Nuevo"} Ejercicio</DialogTitle>
          </DialogHeader>
          {editing && (
            <div className="space-y-3 mt-2">
              <Input placeholder="Nombre del ejercicio *" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} className="h-10 rounded-xl" />
              <Select value={editing.muscle_group} onValueChange={(v) => setEditing({ ...editing, muscle_group: v })}>
                <SelectTrigger className="h-10 rounded-xl"><SelectValue placeholder="Grupo muscular *" /></SelectTrigger>
                <SelectContent>
                  {MUSCLE_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}
                </SelectContent>
              </Select>
              <Select value={editing.category} onValueChange={(v) => setEditing({ ...editing, category: v })}>
                <SelectTrigger className="h-10 rounded-xl"><SelectValue placeholder="Categoría *" /></SelectTrigger>
                <SelectContent>
                  {EXERCISE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}
                </SelectContent>
              </Select>
              <Textarea placeholder="Descripción breve (opcional)" value={editing.description || ""} onChange={(e) => setEditing({ ...editing, description: e.target.value })} className="rounded-xl" rows={2} />
              <Input placeholder="URL de YouTube (opcional)" value={editing.youtube_url || ""} onChange={(e) => setEditing({ ...editing, youtube_url: e.target.value })} className="h-10 rounded-xl" />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setDialogOpen(false)} className="rounded-xl">Cancelar</Button>
                <Button onClick={handleSave} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl">Guardar</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
