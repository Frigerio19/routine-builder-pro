import { useState, useRef, useEffect, useCallback } from "react";
import { createPortal } from "react-dom";
import { Exercise } from "@/types";
import { useBrand } from "@/contexts/BrandContext";
import { saveExercise } from "@/lib/store";
import { ChevronDown, Search, Plus } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { v4 as uuid } from "uuid";
import { toast } from "sonner";

interface ExerciseComboboxProps {
  exercises: Exercise[];
  value: string;
  displayName?: string;
  onSelect: (exercise: Exercise) => void;
  onExercisesChanged?: () => void;
}

export default function ExerciseCombobox({ exercises, value, displayName, onSelect, onExercisesChanged }: ExerciseComboboxProps) {
  const [open, setOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const { muscleGroups: MUSCLE_GROUPS, exerciseCategories: EXERCISE_CATEGORIES } = useBrand();
  const [newExercise, setNewExercise] = useState<Exercise | null>(null);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const filtered = exercises.filter((e) => {
    if (e.status !== "active") return false;
    const q = search.toLowerCase();
    return e.name.toLowerCase().includes(q) || e.muscle_group.toLowerCase().includes(q) || e.category.toLowerCase().includes(q);
  });

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const dropdownHeight = 200;
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < dropdownHeight;
    setDropdownPos(openUp ? { top: rect.top - dropdownHeight - 4, left: rect.left } : { top: rect.bottom + 4, left: rect.left });
  }, []);

  useEffect(() => {
    if (open) { updatePosition(); setTimeout(() => inputRef.current?.focus(), 50); }
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (triggerRef.current?.contains(target) || dropdownRef.current?.contains(target)) return;
      setOpen(false); setSearch("");
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onScroll = () => updatePosition();
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onScroll);
    return () => { window.removeEventListener("scroll", onScroll, true); window.removeEventListener("resize", onScroll); };
  }, [open, updatePosition]);

  const openCreate = () => {
    setNewExercise({ id: uuid(), name: search || "", muscle_group: "", category: "", description: "", youtube_url: "", thumbnail_url: "", status: "active" });
    setCreateOpen(true); setOpen(false); setSearch("");
  };

  const handleSaveNew = async () => {
    if (!newExercise) return;
    if (!newExercise.name || !newExercise.muscle_group || !newExercise.category) {
      toast.error("Nombre, grupo muscular y categoría son obligatorios"); return;
    }
    await saveExercise(newExercise);
    toast.success("Ejercicio creado");
    setCreateOpen(false);
    onExercisesChanged?.();
    onSelect(newExercise);
    setNewExercise(null);
  };

  const dropdown = open && dropdownPos ? createPortal(
    <div ref={dropdownRef} style={{ position: "fixed", top: dropdownPos.top, left: dropdownPos.left, zIndex: 9999 }} className="w-72 bg-popover border border-border rounded-xl shadow-lg overflow-hidden">
      <div className="flex items-center gap-2 px-3 py-2 border-b border-border/50">
        <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
        <input ref={inputRef} value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Buscar ejercicio..." className="w-full text-sm bg-transparent outline-none placeholder:text-muted-foreground" />
      </div>
      <div className="max-h-56 overflow-auto overscroll-contain">
        {filtered.map((ex) => (
          <button key={ex.id} type="button" onClick={() => { onSelect(ex); setOpen(false); setSearch(""); }}
            className={`w-full text-left px-3 py-2.5 text-sm hover:bg-accent/50 transition-colors border-b border-border/10 last:border-0 ${ex.id === value ? "bg-accent/30 text-primary font-medium" : "text-foreground"}`}>
            <span className="block truncate leading-tight">{ex.name}</span>
            <span className="text-[10px] text-muted-foreground leading-tight">{ex.muscle_group} • {ex.category}</span>
          </button>
        ))}
        {filtered.length === 0 && <p className="text-center text-muted-foreground py-3 text-xs">Sin resultados</p>}
      </div>
      <button type="button" onClick={openCreate} className="w-full flex items-center gap-2 px-3 py-2.5 text-sm text-primary font-medium hover:bg-primary/5 transition-colors border-t border-border/50">
        <Plus className="h-3.5 w-3.5" /> Crear ejercicio{search ? ` "${search}"` : ""}
      </button>
    </div>, document.body
  ) : null;

  return (
    <>
      <div className="relative">
        <button ref={triggerRef} type="button" onClick={() => { setOpen(!open); setSearch(""); }}
          className="flex items-center gap-1 text-sm text-foreground font-medium truncate hover:text-primary transition-colors text-left w-full group">
          <span className="truncate">{displayName || "Seleccionar..."}</span>
          <ChevronDown className="h-3 w-3 shrink-0 text-muted-foreground group-hover:text-primary transition-colors" />
        </button>
      </div>
      {dropdown}
      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="sm:max-w-md rounded-xl">
          <DialogHeader><DialogTitle className="font-display">Crear ejercicio rápido</DialogTitle></DialogHeader>
          {newExercise && (
            <div className="space-y-3 mt-2">
              <Input placeholder="Nombre del ejercicio *" value={newExercise.name} onChange={(e) => setNewExercise({ ...newExercise, name: e.target.value })} className="h-10 rounded-lg" />
              <Select value={newExercise.muscle_group} onValueChange={(v) => setNewExercise({ ...newExercise, muscle_group: v })}>
                <SelectTrigger className="h-10 rounded-lg"><SelectValue placeholder="Grupo muscular *" /></SelectTrigger>
                <SelectContent>{MUSCLE_GROUPS.map(g => <SelectItem key={g} value={g}>{g}</SelectItem>)}</SelectContent>
              </Select>
              <Select value={newExercise.category} onValueChange={(v) => setNewExercise({ ...newExercise, category: v })}>
                <SelectTrigger className="h-10 rounded-lg"><SelectValue placeholder="Categoría *" /></SelectTrigger>
                <SelectContent>{EXERCISE_CATEGORIES.map(c => <SelectItem key={c} value={c}>{c}</SelectItem>)}</SelectContent>
              </Select>
              <Textarea placeholder="Descripción breve (opcional)" value={newExercise.description || ""} onChange={(e) => setNewExercise({ ...newExercise, description: e.target.value })} className="rounded-lg" rows={2} />
              <Input placeholder="URL de YouTube (opcional)" value={newExercise.youtube_url || ""} onChange={(e) => setNewExercise({ ...newExercise, youtube_url: e.target.value })} className="h-10 rounded-lg" />
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setCreateOpen(false)} className="rounded-lg">Cancelar</Button>
                <Button onClick={handleSaveNew} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-lg">Crear y seleccionar</Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </>
  );
}
