import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback } from "react";
import { useParams, useNavigate } from "react-router-dom";
import { getExercises, getTemplate, saveTemplate } from "@/lib/store";
import { WorkoutTemplate, WorkoutBlock, WorkoutItem, BLOCK_PRESETS, ALL_COLUMNS, DEFAULT_VISIBLE_COLUMNS, ColumnKey, TEMPLATE_CATEGORIES, Exercise, getItemNumbering } from "@/types";
import { v4 as uuid } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { Plus, Trash2, GripVertical, Save, ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Type, Columns, Link2, CalendarDays, FoldVertical, UnfoldVertical, Copy, Rows3, Rows2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import SortableItem from "@/components/SortableItem";
import { getSupersetMeta } from "@/lib/supersets";

const COMPACT_TABLE_THRESHOLD = 980;
const VIEW_MODE_KEY = "template-builder-view-mode";
type ViewMode = 'auto' | 'compact' | 'detailed';

export default function TemplateBuilderPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const tableAreaRef = useRef<HTMLDivElement | null>(null);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [template, setTemplate] = useState<WorkoutTemplate | null>(null);
  const [loading, setLoading] = useState(true);
  const [compactTable, setCompactTable] = useState(false);
  const [selectedForSuperset, setSelectedForSuperset] = useState<{ blockId: string; itemId: string } | null>(null);
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(new Set());
  const [activeDayId, setActiveDayId] = useState<string | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return 'auto';
    return (localStorage.getItem(VIEW_MODE_KEY) as ViewMode) || 'auto';
  });

  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  const isCollapsed = (blockId: string) => collapsedBlocks.has(blockId);
  const toggleCollapse = (blockId: string) => {
    setCollapsedBlocks(prev => {
      const next = new Set(prev);
      if (next.has(blockId)) next.delete(blockId); else next.add(blockId);
      return next;
    });
  };
  const expandAll = () => setCollapsedBlocks(new Set());
  const collapseAll = () => {
    if (!template) return;
    setCollapsedBlocks(new Set(template.blocks.map(b => b.id)));
  };

  useLayoutEffect(() => {
    const node = tableAreaRef.current;
    if (!node) return;

    const updateCompactTable = () => {
      const width = node.getBoundingClientRect().width;
      setCompactTable(width > 0 && width < COMPACT_TABLE_THRESHOLD);
    };

    updateCompactTable();

    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updateCompactTable)
      : null;

    observer?.observe(node);
    window.addEventListener("resize", updateCompactTable);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateCompactTable);
    };
  }, []);

  const refreshExercises = async () => {
    const data = await getExercises();
    setExercises(data);
  };

  useEffect(() => {
    const load = async () => {
      const [exData] = await Promise.all([getExercises()]);
      setExercises(exData);

      if (id) {
        const existing = await getTemplate(id);
        if (existing) { setTemplate(existing); setLoading(false); return; }
      }
      setTemplate({
        id: uuid(), name: "", objective: "", category: "", level: "", notes: "",
        status: 'active', created_at: new Date().toISOString(), blocks: [],
      });
      setLoading(false);
    };
    load();
  }, [id]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));

  // Cross-block drag end
  const handleProgramDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setTemplate(prev => {
      if (!prev) return prev;
      const sourceBlock = prev.blocks.find(b => b.items.some(i => i.id === active.id));
      if (!sourceBlock) return prev;
      let targetBlock = prev.blocks.find(b => b.items.some(i => i.id === over.id));
      let targetIndex: number;
      if (targetBlock) {
        targetIndex = targetBlock.items.findIndex(i => i.id === over.id);
      } else {
        const overIdStr = String(over.id);
        if (overIdStr.startsWith('block-')) {
          const bid = overIdStr.slice(6);
          targetBlock = prev.blocks.find(b => b.id === bid);
          if (!targetBlock) return prev;
          targetIndex = targetBlock.items.length;
        } else return prev;
      }
      if (sourceBlock.id === targetBlock.id) {
        const oldIndex = sourceBlock.items.findIndex(i => i.id === active.id);
        if (oldIndex === -1 || targetIndex === -1) return prev;
        const newItems = arrayMove(sourceBlock.items, oldIndex, targetIndex).map((item, i) => ({ ...item, order_index: i }));
        return { ...prev, blocks: prev.blocks.map(b => b.id === sourceBlock.id ? { ...b, items: newItems } : b) };
      }
      const movingItem = sourceBlock.items.find(i => i.id === active.id);
      if (!movingItem) return prev;
      const newSourceItems = sourceBlock.items.filter(i => i.id !== active.id).map((it, i) => ({ ...it, order_index: i }));
      const newTargetItems = [...targetBlock.items];
      newTargetItems.splice(targetIndex, 0, { ...movingItem, block_id: targetBlock.id, superset_group_id: undefined });
      const reindexedTarget = newTargetItems.map((it, i) => ({ ...it, order_index: i }));
      return {
        ...prev,
        blocks: prev.blocks.map(b => {
          if (b.id === sourceBlock.id) return { ...b, items: newSourceItems };
          if (b.id === targetBlock!.id) return { ...b, items: reindexedTarget };
          return b;
        }),
      };
    });
  }, []);

  // Day tabs (must be before early return)
  const dayBlocks = (template?.blocks || []).filter(b => b.block_type === 'day');
  const showDayTabs = dayBlocks.length >= 2;
  const visibleTemplateBlocks = useMemo(() => {
    if (!template) return [];
    if (!showDayTabs || activeDayId === 'all') return template.blocks;
    const dayIdx = template.blocks.findIndex(b => b.id === activeDayId);
    if (dayIdx === -1) return template.blocks;
    let endIdx = template.blocks.length;
    for (let j = dayIdx + 1; j < template.blocks.length; j++) {
      if (template.blocks[j].block_type === 'day') { endIdx = j; break; }
    }
    return template.blocks.slice(dayIdx, endIdx);
  }, [template, activeDayId, showDayTabs]);

  if (loading || !template) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const update = (partial: Partial<WorkoutTemplate>) => setTemplate(p => p ? { ...p, ...partial } : p);
  const visibleCols = (template.visible_columns || DEFAULT_VISIBLE_COLUMNS).filter(c => (c as string) !== 'rir') as ColumnKey[];
  const toggleColumn = (col: ColumnKey) => {
    const next = visibleCols.includes(col) ? visibleCols.filter(c => c !== col) : [...visibleCols, col];
    update({ visible_columns: next });
  };

  const colWidths: Record<ColumnKey, string> = { sets: '60px', reps: '70px', rest: '65px', rpe: '90px', notes: '1fr' };
  const gridTemplate = `1.2fr ${visibleCols.map(c => colWidths[c]).join(' ')} 64px`;
  const colLabels: Record<ColumnKey, string> = { sets: 'Sets', reps: 'Reps', rest: 'Pausa', rpe: 'Intensidad', notes: 'Notas' };
  const colPlaceholders: Record<ColumnKey, string> = { sets: '—', reps: '—', rest: '—', rpe: '', notes: 'Agregar nota' };

  const addBlock = (name?: string) => {
    const block: WorkoutBlock = { id: uuid(), program_id: template.id, name: name || "Nuevo bloque", order_index: 0, items: [] };
    let newBlocks: WorkoutBlock[];
    if (showDayTabs && activeDayId !== 'all') {
      const dayIdx = template.blocks.findIndex(b => b.id === activeDayId);
      if (dayIdx === -1) {
        newBlocks = [...template.blocks, block];
      } else {
        let insertAt = template.blocks.length;
        for (let i = dayIdx + 1; i < template.blocks.length; i++) {
          if (template.blocks[i].block_type === 'day') { insertAt = i; break; }
        }
        newBlocks = [...template.blocks.slice(0, insertAt), block, ...template.blocks.slice(insertAt)];
      }
    } else {
      newBlocks = [...template.blocks, block];
    }
    newBlocks.forEach((b, i) => b.order_index = i);
    update({ blocks: newBlocks });
  };

  const addDayBlock = () => {
    const dayNum = template.blocks.filter(b => b.block_type === 'day').length + 1;
    const block: WorkoutBlock = { id: uuid(), program_id: template.id, name: `Día ${dayNum}`, order_index: template.blocks.length, block_type: 'day', items: [] };
    update({ blocks: [...template.blocks, block] });
  };

  const updateBlock = (blockId: string, partial: Partial<WorkoutBlock>) => {
    update({ blocks: template.blocks.map(b => b.id === blockId ? { ...b, ...partial } : b) });
  };

  const removeBlock = (blockId: string) => { update({ blocks: template.blocks.filter(b => b.id !== blockId) }); };

  const moveBlock = (blockId: string, dir: number) => {
    const blocks = [...template.blocks];
    const idx = blocks.findIndex(b => b.id === blockId);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= blocks.length) return;
    [blocks[idx], blocks[newIdx]] = [blocks[newIdx], blocks[idx]];
    blocks.forEach((b, i) => b.order_index = i);
    update({ blocks });
  };

  const moveDay = (dayId: string, dir: -1 | 1) => {
    const blocks = [...template.blocks];
    const dayIdx = blocks.findIndex(b => b.id === dayId);
    if (dayIdx === -1 || blocks[dayIdx].block_type !== 'day') return;
    let endIdx = blocks.length;
    for (let j = dayIdx + 1; j < blocks.length; j++) {
      if (blocks[j].block_type === 'day') { endIdx = j; break; }
    }
    const currentGroup = blocks.slice(dayIdx, endIdx);
    if (dir === -1) {
      let prevDayIdx = -1;
      for (let j = dayIdx - 1; j >= 0; j--) {
        if (blocks[j].block_type === 'day') { prevDayIdx = j; break; }
      }
      if (prevDayIdx === -1) return;
      const prevGroup = blocks.slice(prevDayIdx, dayIdx);
      const before = blocks.slice(0, prevDayIdx);
      const after = blocks.slice(endIdx);
      const reordered = [...before, ...currentGroup, ...prevGroup, ...after];
      reordered.forEach((b, i) => b.order_index = i);
      update({ blocks: reordered });
    } else {
      if (endIdx >= blocks.length) return;
      let nextEndIdx = blocks.length;
      for (let j = endIdx + 1; j < blocks.length; j++) {
        if (blocks[j].block_type === 'day') { nextEndIdx = j; break; }
      }
      const nextGroup = blocks.slice(endIdx, nextEndIdx);
      const before = blocks.slice(0, dayIdx);
      const after = blocks.slice(nextEndIdx);
      const reordered = [...before, ...nextGroup, ...currentGroup, ...after];
      reordered.forEach((b, i) => b.order_index = i);
      update({ blocks: reordered });
    }
  };

  const getInheritedDefaults = (block: WorkoutBlock): Partial<WorkoutItem> => {
    const lastEx = [...block.items].reverse().find(i => i.item_type === 'exercise' && (i.sets || i.reps || i.rest || i.rpe));
    if (!lastEx) return {};
    return { sets: lastEx.sets || "", reps: lastEx.reps || "", rest: lastEx.rest || "", rpe: lastEx.rpe || "" };
  };

  const updateItem = (blockId: string, itemId: string, partial: Partial<WorkoutItem>) => {
    updateBlock(blockId, { items: template.blocks.find(b => b.id === blockId)!.items.map(i => i.id === itemId ? { ...i, ...partial } : i) });
  };

  const removeItem = (blockId: string, itemId: string) => {
    updateBlock(blockId, { items: template.blocks.find(b => b.id === blockId)!.items.filter(i => i.id !== itemId) });
  };

  const duplicateItem = (blockId: string, itemId: string) => {
    const block = template.blocks.find(b => b.id === blockId);
    if (!block) return;
    const item = block.items.find(i => i.id === itemId);
    if (!item) return;
    updateBlock(blockId, { items: [...block.items, { ...item, id: uuid(), order_index: block.items.length, superset_group_id: undefined }] });
  };

  const replaceExercise = (blockId: string, itemId: string, exercise: { id: string; name: string; youtube_url?: string }) => {
    updateItem(blockId, itemId, { exercise_id: exercise.id, exercise_name: exercise.name, youtube_url: exercise.youtube_url });
  };

  const ungroupSuperset = (blockId: string, itemId: string) => {
    const block = template.blocks.find(b => b.id === blockId);
    if (!block) return;
    const item = block.items.find(i => i.id === itemId);
    if (!item?.superset_group_id) return;
    const groupId = item.superset_group_id;
    const updatedItems = block.items.map(i =>
      i.superset_group_id === groupId ? { ...i, superset_group_id: undefined } : i
    );
    updateBlock(blockId, { items: updatedItems });
    toast.success("Superserie desagrupada");
  };

  const duplicateDay = (dayBlockId: string) => {
    const dayIdx = template.blocks.findIndex(b => b.id === dayBlockId);
    if (dayIdx === -1) return;
    let endIdx = template.blocks.length;
    for (let j = dayIdx + 1; j < template.blocks.length; j++) {
      if (template.blocks[j].block_type === 'day') { endIdx = j; break; }
    }
    const slice = template.blocks.slice(dayIdx, endIdx);
    const newDayNum = template.blocks.filter(b => b.block_type === 'day').length + 1;
    const cloned: WorkoutBlock[] = slice.map((b, i) => {
      const supersetMap = new Map<string, string>();
      const newItems = b.items.map(it => {
        let newGroupId: string | undefined = undefined;
        if (it.superset_group_id) {
          if (!supersetMap.has(it.superset_group_id)) supersetMap.set(it.superset_group_id, uuid());
          newGroupId = supersetMap.get(it.superset_group_id);
        }
        return { ...it, id: uuid(), block_id: '', superset_group_id: newGroupId };
      });
      const newBlockId = uuid();
      return {
        ...b,
        id: newBlockId,
        name: i === 0 ? `Día ${newDayNum}` : b.name,
        items: newItems.map(it => ({ ...it, block_id: newBlockId })),
      };
    });
    const newBlocks = [...template.blocks];
    newBlocks.splice(endIdx, 0, ...cloned);
    newBlocks.forEach((b, i) => b.order_index = i);
    update({ blocks: newBlocks });
    toast.success(`Día duplicado como Día ${newDayNum}`);
  };

  const handleSave = async () => {
    if (!template.name) { toast.error("Ingresa el nombre de la plantilla"); return; }
    await saveTemplate(template);
    toast.success("Plantilla guardada");
    navigate(`/templates/${template.id}`);
  };

  const renderBlockItems = (block: WorkoutBlock) => {
    const numbering = getItemNumbering(block.items);
    const renderedGroups = new Set<string>();
    const elements: React.ReactNode[] = [];

    for (let i = 0; i < block.items.length; i++) {
      const item = block.items[i];
      const groupId = item.superset_group_id;

      if (groupId && !renderedGroups.has(groupId)) {
        renderedGroups.add(groupId);
        const groupItems = block.items.filter(it => it.superset_group_id === groupId);

        const supersetMeta = getSupersetMeta(groupItems.length);
        elements.push(
          <div key={`superset-${groupId}`} className="rounded-lg border border-primary/25 bg-primary/[0.04] p-2 my-1">
            <div className="flex items-center gap-2 mb-2 px-1 flex-wrap">
              <Link2 className="h-3.5 w-3.5 text-primary" />
              <span className="text-xs font-bold text-primary uppercase tracking-wide">{supersetMeta.label}</span>
              <span className="text-[10px] text-primary/50">({groupItems.length} {groupItems.length === 1 ? 'ejercicio' : 'ejercicios'} · pausa al final)</span>
            </div>
            {groupItems.map((gi, idx) => (
              <SortableItem
                key={gi.id}
                item={gi}
                blockId={block.id}
                exercises={exercises}
                visibleCols={visibleCols}
                gridTemplate={gridTemplate}
                colPlaceholders={colPlaceholders}
                colLabels={colLabels}
                numberLabel={numbering.get(gi.id)}
                isSuperset={true}
                isSupersetFirst={idx === 0}
                isSupersetLast={idx === groupItems.length - 1}
                viewMode={viewMode}
                onUpdateItem={updateItem}
                onReplaceExercise={replaceExercise}
                onDuplicateItem={duplicateItem}
                onRemoveItem={removeItem}
                onExercisesChanged={refreshExercises}
                onUngroup={ungroupSuperset}
              />
            ))}
          </div>
        );
      } else if (!groupId) {
        elements.push(
          <SortableItem
            key={item.id}
            item={item}
            blockId={block.id}
            exercises={exercises}
            visibleCols={visibleCols}
            gridTemplate={gridTemplate}
            colPlaceholders={colPlaceholders}
            colLabels={colLabels}
            numberLabel={numbering.get(item.id)}
            viewMode={viewMode}
            onUpdateItem={updateItem}
            onReplaceExercise={replaceExercise}
            onDuplicateItem={duplicateItem}
            onRemoveItem={removeItem}
            onExercisesChanged={refreshExercises}
          />
        );
      }
    }

    return elements;
  };

  return (
    <div ref={tableAreaRef} className="max-w-5xl min-w-0">
      <div className="flex items-center justify-between mb-6 gap-3 flex-wrap">
        <h1 className="font-display text-2xl font-semibold">{id ? "Editar Plantilla" : "Nueva Plantilla"}</h1>
        <div className="flex gap-2 flex-wrap">
          <Button variant="outline" onClick={() => navigate("/templates")} className="rounded-xl h-10">Cancelar</Button>
          <Button onClick={handleSave} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-10"><Save className="h-4 w-4 mr-2" /> Guardar plantilla</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-8">
        <Input placeholder="Nombre de la plantilla *" value={template.name} onChange={e => update({ name: e.target.value })} className="h-11 rounded-xl bg-card" />
        <Select value={template.category} onValueChange={v => update({ category: v })}>
          <SelectTrigger className="h-11 rounded-xl bg-card"><SelectValue placeholder="Categoría" /></SelectTrigger>
          <SelectContent>{TEMPLATE_CATEGORIES.map(cat => <SelectItem key={cat} value={cat}>{cat}</SelectItem>)}</SelectContent>
        </Select>
        <Input placeholder="Objetivo" value={template.objective || ""} onChange={e => update({ objective: e.target.value })} className="h-11 rounded-xl bg-card" />
        <Select value={template.level || ""} onValueChange={v => update({ level: v })}>
          <SelectTrigger className="h-11 rounded-xl bg-card"><SelectValue placeholder="Nivel (opcional)" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="Principiante">Principiante</SelectItem>
            <SelectItem value="Intermedio">Intermedio</SelectItem>
            <SelectItem value="Avanzado">Avanzado</SelectItem>
          </SelectContent>
        </Select>
        <Textarea placeholder="Notas de la plantilla" value={template.notes || ""} onChange={e => update({ notes: e.target.value })} className="rounded-xl bg-card sm:col-span-2" rows={2} />
      </div>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-lg text-xs h-8"><Columns className="h-3 w-3 mr-1" /> Columnas visibles ({visibleCols.length})</Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-3" align="start">
            <p className="text-xs font-medium text-muted-foreground mb-2">Columnas de la plantilla</p>
            {ALL_COLUMNS.map(col => (
              <label key={col.key} className="flex items-center gap-2 py-1 cursor-pointer">
                <Checkbox checked={visibleCols.includes(col.key)} onCheckedChange={() => toggleColumn(col.key)} />
                <span className="text-sm">{col.label}</span>
              </label>
            ))}
          </PopoverContent>
        </Popover>

        <div className="inline-flex items-center rounded-lg border border-border/50 bg-card overflow-hidden h-8">
          <button type="button" onClick={() => setViewMode('detailed')} className={`flex items-center gap-1 px-2.5 h-full text-[11px] font-medium transition-colors ${viewMode === 'detailed' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`} title="Vista detallada">
            <Rows3 className="h-3 w-3" /> Detallada
          </button>
          <button type="button" onClick={() => setViewMode('compact')} className={`flex items-center gap-1 px-2.5 h-full text-[11px] font-medium transition-colors border-l border-border/50 ${viewMode === 'compact' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`} title="Vista compacta">
            <Rows2 className="h-3 w-3" /> Compacta
          </button>
          <button type="button" onClick={() => setViewMode('auto')} className={`px-2.5 h-full text-[11px] font-medium transition-colors border-l border-border/50 ${viewMode === 'auto' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`} title="Auto">
            Auto
          </button>
        </div>
      </div>

      {showDayTabs && (
        <div className="sticky top-0 z-20 -mx-1 px-1 py-2 mb-4 bg-background/85 backdrop-blur-sm border-b border-border/40 flex items-center gap-1 overflow-x-auto">
          <button type="button" onClick={() => setActiveDayId('all')} className={`px-3 h-8 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${activeDayId === 'all' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}>Todos</button>
          {dayBlocks.map((d, i) => {
            const isActive = activeDayId === d.id;
            const canLeft = i > 0;
            const canRight = i < dayBlocks.length - 1;
            return (
              <div
                key={d.id}
                className={`flex items-center rounded-lg overflow-hidden transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/50'}`}
              >
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveDay(d.id, -1); }}
                  disabled={!canLeft}
                  title="Mover día a la izquierda"
                  className={`h-8 w-6 flex items-center justify-center transition-opacity ${isActive ? 'hover:bg-primary-foreground/15' : 'hover:bg-muted'} ${canLeft ? 'opacity-70 hover:opacity-100' : 'opacity-20 cursor-not-allowed'}`}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveDayId(d.id)}
                  className="px-2 h-8 text-xs font-semibold whitespace-nowrap"
                >
                  {d.name || `Día ${i + 1}`}
                </button>
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); moveDay(d.id, 1); }}
                  disabled={!canRight}
                  title="Mover día a la derecha"
                  className={`h-8 w-6 flex items-center justify-center transition-opacity ${isActive ? 'hover:bg-primary-foreground/15' : 'hover:bg-muted'} ${canRight ? 'opacity-70 hover:opacity-100' : 'opacity-20 cursor-not-allowed'}`}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 mb-4 flex-wrap">
        <span className="text-sm text-muted-foreground">Agregar bloque:</span>
        <Button variant="outline" size="sm" onClick={() => addDayBlock()} className="rounded-lg text-xs h-8 bg-foreground/5 hover:bg-foreground/10 border-foreground/20 font-bold"><CalendarDays className="h-3 w-3 mr-1" /> Día {template.blocks.filter(b => b.block_type === 'day').length + 1}</Button>
        {BLOCK_PRESETS.map(preset => (
          <Button key={preset} variant="outline" size="sm" onClick={() => addBlock(preset)} className="rounded-lg text-xs h-8 hover:bg-primary/5 hover:border-primary/30">{preset}</Button>
        ))}
        <Button variant="outline" size="sm" onClick={() => addBlock()} className="rounded-lg text-xs h-8"><Plus className="h-3 w-3 mr-1" /> Otro</Button>
        {template.blocks.length > 0 && (
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={collapseAll} className="rounded-lg text-xs h-8 text-muted-foreground hover:text-foreground"><FoldVertical className="h-3 w-3 mr-1" /> Colapsar todo</Button>
            <Button variant="ghost" size="sm" onClick={expandAll} className="rounded-lg text-xs h-8 text-muted-foreground hover:text-foreground"><UnfoldVertical className="h-3 w-3 mr-1" /> Expandir todo</Button>
          </div>
        )}
      </div>

      <DndContext sensors={sensors} collisionDetection={closestCorners} onDragEnd={handleProgramDragEnd}>
      <AnimatePresence>
        {(() => {
          const hiddenByDay = new Set<string>();
          let currentDayCollapsed = false;
          for (const b of visibleTemplateBlocks) {
            if (b.block_type === 'day') currentDayCollapsed = isCollapsed(b.id);
            else if (currentDayCollapsed) hiddenByDay.add(b.id);
          }

          return visibleTemplateBlocks.map((block) => {
            if (hiddenByDay.has(block.id)) return null;
            const isDay = block.block_type === 'day';
            const collapsed = isCollapsed(block.id);
            const globalIdx = template.blocks.findIndex(b => b.id === block.id);

            if (isDay) {
              let subBlocks = 0;
              let exerciseCount = 0;
              for (let j = globalIdx + 1; j < template.blocks.length; j++) {
                const nb = template.blocks[j];
                if (nb.block_type === 'day') break;
                subBlocks++;
                exerciseCount += nb.items.filter(i => i.item_type === 'exercise').length;
              }

              return (
                <motion.div key={block.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                  className="rounded-2xl mb-6 border border-foreground/20 overflow-hidden bg-foreground/[0.07] shadow-md">
                  <div className="flex flex-col gap-2 px-5 py-4 bg-foreground/[0.06]">
                    <div className="flex items-center gap-3">
                    <button type="button" onClick={() => toggleCollapse(block.id)} className="flex items-center justify-center h-7 w-7 rounded-md text-foreground/60 hover:text-foreground hover:bg-foreground/10 transition" aria-label={collapsed ? "Expandir día" : "Colapsar día"}>
                      {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                    </button>
                    <CalendarDays className="h-5 w-5 text-foreground/70" />
                    <Input value={block.name} onChange={e => updateBlock(block.id, { name: e.target.value })} placeholder="Día 1" className="h-9 font-bold text-base bg-transparent border-none shadow-none focus-visible:ring-0 text-foreground p-0 uppercase tracking-widest" />
                    {collapsed && (subBlocks > 0 || exerciseCount > 0) && (
                      <span className="text-[11px] text-muted-foreground font-medium whitespace-nowrap">
                        · {subBlocks} {subBlocks === 1 ? 'bloque' : 'bloques'} · {exerciseCount} {exerciseCount === 1 ? 'ejercicio' : 'ejercicios'}
                      </span>
                    )}
                    <div className="flex items-center gap-0.5 ml-auto">
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-foreground/40 hover:text-foreground" onClick={() => duplicateDay(block.id)} title="Duplicar día completo"><Copy className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-foreground/40 hover:text-foreground" onClick={() => moveBlock(block.id, -1)} disabled={globalIdx === 0}><ChevronUp className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 text-foreground/40 hover:text-foreground" onClick={() => moveBlock(block.id, 1)} disabled={globalIdx === template.blocks.length - 1}><ChevronDown className="h-3.5 w-3.5" /></Button>
                      <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-destructive/10 text-foreground/40 hover:text-destructive" onClick={() => removeBlock(block.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                    </div>
                    </div>
                    {!collapsed && (
                      <Input value={block.notes || ""} onChange={e => updateBlock(block.id, { notes: e.target.value })} placeholder="Foco del día (opcional) — ej: Tren superior, Glúteos…" className="h-8 text-xs bg-background border border-foreground/10 shadow-none focus-visible:ring-0 focus-visible:border-foreground/30 text-foreground placeholder:text-muted-foreground/60 rounded-md ml-10" />
                    )}
                  </div>
                </motion.div>
              );
            }

            const exerciseCount = block.items.filter(i => i.item_type === 'exercise').length;

            return (
              <motion.div key={block.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                className="bg-card rounded-xl shadow-studio-card mb-6 border-l-2 border-primary">
                <div className="flex items-center gap-2 p-4 border-b border-border/50 bg-secondary/20">
                  <button type="button" onClick={() => toggleCollapse(block.id)} className="flex items-center justify-center h-6 w-6 rounded-md text-muted-foreground hover:text-foreground hover:bg-foreground/5 transition" aria-label={collapsed ? "Expandir bloque" : "Colapsar bloque"}>
                    {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                  <Input value={block.name} onChange={e => updateBlock(block.id, { name: e.target.value })} className="h-8 font-medium bg-transparent border-none shadow-none focus-visible:ring-0 text-foreground p-0" />
                  {collapsed && exerciseCount > 0 && (
                    <span className="text-[11px] text-muted-foreground font-medium whitespace-nowrap">
                      · {exerciseCount} {exerciseCount === 1 ? 'ejercicio' : 'ejercicios'}
                    </span>
                  )}
                  <div className="flex items-center gap-1 ml-auto">
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveBlock(block.id, -1)} disabled={globalIdx === 0}><ChevronUp className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7" onClick={() => moveBlock(block.id, 1)} disabled={globalIdx === template.blocks.length - 1}><ChevronDown className="h-3 w-3" /></Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-destructive/10 text-muted-foreground hover:text-destructive" onClick={() => removeBlock(block.id)}><Trash2 className="h-3 w-3" /></Button>
                  </div>
                </div>
                {!collapsed && (
                <div className="p-4 space-y-2">
                  {viewMode !== 'compact' && !compactTable && block.items.some(i => (i.item_type || 'exercise') === 'exercise') && (
                    <div style={{ gridTemplateColumns: gridTemplate, gap: '0.5rem' }} className="grid text-xs text-muted-foreground font-medium px-1 mb-1">
                      <span>Ejercicio</span>
                      {visibleCols.map(c => <span key={c}>{colLabels[c]}</span>)}
                      <span></span>
                    </div>
                  )}
                  <SortableContext items={block.items.map(i => i.id)} strategy={verticalListSortingStrategy} id={`block-${block.id}`}>
                    {renderBlockItems(block)}
                    {block.items.length === 0 && (
                      <div className="text-[11px] text-muted-foreground/50 italic text-center py-3 border border-dashed border-border/30 rounded-lg">
                        Soltá ejercicios aquí o usá el botón de abajo
                      </div>
                    )}
                  </SortableContext>

                  <Button
                    variant="ghost"
                    onClick={() => {
                      const defaults = getInheritedDefaults(block);
                      const placeholder: WorkoutItem = {
                        id: uuid(), block_id: block.id, item_type: 'exercise', exercise_id: "", exercise_name: "",
                        sets: defaults.sets || "", reps: defaults.reps || "", rest: defaults.rest || "",
                        rpe: defaults.rpe || "", tempo: "", notes: "", order_index: block.items.length,
                      };
                      updateBlock(block.id, { items: [...block.items, placeholder] });
                    }}
                    className="w-full h-12 mt-3 border-2 border-dashed border-primary/30 hover:border-primary/60 hover:bg-primary/5 text-primary font-semibold rounded-xl transition-all"
                  >
                    <Plus className="h-4 w-4 mr-2" /> Agregar ejercicio
                  </Button>

                  <div className="flex items-center gap-2 mt-2 flex-wrap">
                    <Button variant="ghost" size="sm" onClick={() => {
                      const textItem: WorkoutItem = { id: uuid(), block_id: block.id, item_type: 'text', exercise_id: "", exercise_name: "", sets: "", reps: "", rest: "", text_content: "", order_index: block.items.length };
                      updateBlock(block.id, { items: [...block.items, textItem] });
                    }} className="text-muted-foreground hover:text-foreground hover:bg-secondary/50 rounded-lg text-xs h-8"><Type className="h-3 w-3 mr-1" /> Texto / Nota</Button>
                    {[
                      { label: 'Bi-set', count: 2, title: '2 ejercicios sin pausa' },
                      { label: 'Tri-set', count: 3, title: '3 ejercicios sin pausa' },
                      { label: 'Circuito', count: 4, title: '4+ ejercicios sin pausa' },
                    ].map(preset => (
                      <Button
                        key={preset.label}
                        variant="ghost"
                        size="sm"
                        title={preset.title}
                        onClick={() => {
                          const groupId = uuid();
                          const defaults = getInheritedDefaults(block);
                          const newItems: WorkoutItem[] = Array.from({ length: preset.count }, (_, i) => ({
                            id: uuid(),
                            block_id: block.id,
                            item_type: 'exercise',
                            exercise_id: '',
                            exercise_name: '',
                            sets: defaults.sets || '',
                            reps: defaults.reps || '',
                            rest: i === preset.count - 1 ? (defaults.rest || '') : '',
                            rpe: defaults.rpe || '',
                            tempo: '',
                            notes: '',
                            order_index: block.items.length + i,
                            superset_group_id: groupId,
                          }));
                          updateBlock(block.id, { items: [...block.items, ...newItems] });
                          toast.success(`${preset.label} creada · elegí los ejercicios`);
                        }}
                        className="rounded-lg text-xs h-8 hover:bg-primary/10 hover:text-primary"
                      >
                        <Link2 className="h-3 w-3 mr-1" /> {preset.label}
                      </Button>
                    ))}
                  </div>
                </div>
                )}
              </motion.div>
            );
          });
        })()}
      </AnimatePresence>
      </DndContext>
    </div>
  );
}
