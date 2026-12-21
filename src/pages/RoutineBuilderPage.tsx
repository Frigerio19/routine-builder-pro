import { useState, useEffect, useCallback, useLayoutEffect, useRef, useMemo } from "react";
import { useParams, useNavigate, useSearchParams } from "react-router-dom";
import {
  getClients, getExercises, getProgram, saveProgram, getClient, getTemplate, saveTemplate,
} from "@/lib/store";
import { Client, Exercise, WorkoutProgram, WorkoutBlock, WorkoutItem, WorkoutTemplate, BLOCK_PRESETS, ALL_COLUMNS, DEFAULT_VISIBLE_COLUMNS, ColumnKey, getItemNumbering } from "@/types";
import { v4 as uuid } from "uuid";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Checkbox } from "@/components/ui/checkbox";
import { userFacingMessage } from "@/lib/session";
import { Plus, Trash2, GripVertical, FileText, Save, ChevronDown, ChevronUp, ChevronRight, ChevronLeft, Type, Columns, Layers, Link2, CalendarDays, BookmarkPlus, FoldVertical, UnfoldVertical, ArrowLeft, Copy, Rows3, Rows2, Cloud, CloudOff, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { exportRoutinePDF } from "@/lib/pdf";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { DndContext, closestCorners, PointerSensor, useSensor, useSensors, DragEndEvent } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import SortableItem from "@/components/SortableItem";
import ImportTemplateDialog from "@/components/ImportTemplateDialog";
import { useAutosave, formatRelativeTime } from "@/hooks/useAutosave";
import { getSupersetMeta } from "@/lib/supersets";

const COMPACT_TABLE_THRESHOLD = 980;
const VIEW_MODE_KEY = "routine-builder-view-mode";

type ViewMode = 'auto' | 'compact' | 'detailed';

export default function RoutineBuilderPage() {
  const { id } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const dndSensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const tableAreaRef = useRef<HTMLDivElement | null>(null);
  const [clients, setClients] = useState<Client[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [program, setProgram] = useState<WorkoutProgram | null>(null);
  const [loading, setLoading] = useState(true);
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [selectedForSuperset, setSelectedForSuperset] = useState<{ blockId: string; itemId: string } | null>(null);
  const [compactTable, setCompactTable] = useState(false);
  const [collapsedBlocks, setCollapsedBlocks] = useState<Set<string>>(new Set());
  const [activeDayId, setActiveDayId] = useState<string | 'all'>('all');
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (typeof window === "undefined") return 'auto';
    return (localStorage.getItem(VIEW_MODE_KEY) as ViewMode) || 'auto';
  });

  useEffect(() => {
    if (typeof window !== "undefined") localStorage.setItem(VIEW_MODE_KEY, viewMode);
  }, [viewMode]);

  // Autosave only when editing existing routine
  const { status: saveStatus, lastSavedAt } = useAutosave(program, !!id);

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
    if (!program) return;
    setCollapsedBlocks(new Set(program.blocks.map(b => b.id)));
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
      const [clientsData, exercisesData] = await Promise.all([getClients(), getExercises()]);
      setClients(clientsData);
      setExercises(exercisesData);

      if (id) {
        const existing = await getProgram(id);
        if (existing) { setProgram(existing); setLoading(false); return; }
      }

      const templateId = searchParams.get("template");
      if (templateId) {
        const tpl = await getTemplate(templateId);
        if (tpl) {
          setProgram({
            id: uuid(), client_id: searchParams.get("client") || "",
            name: tpl.name, objective: tpl.objective || "", notes: tpl.notes || "",
            date: new Date().toISOString().split("T")[0], version: 1, is_latest: true,
            created_at: new Date().toISOString(), visible_columns: tpl.visible_columns,
            blocks: tpl.blocks.map(b => ({ ...b, id: uuid(), program_id: "", items: b.items.map(i => ({ ...i, id: uuid() })) })),
          });
          setLoading(false);
          return;
        }
      }

      setProgram({
        id: uuid(), client_id: searchParams.get("client") || "",
        name: "", objective: "", notes: "",
        date: new Date().toISOString().split("T")[0], version: 1, is_latest: true,
        created_at: new Date().toISOString(), blocks: [],
      });
      setLoading(false);
    };
    load();
  }, [id]);

  // Cross-block drag & drop at program level
  const handleProgramDragEnd = useCallback((event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    setProgram(prev => {
      if (!prev) return prev;
      // Find source block (the one that contains active.id)
      const sourceBlock = prev.blocks.find(b => b.items.some(i => i.id === active.id));
      if (!sourceBlock) return prev;
      // over.id can be either an item id (other block's item) or a block container id
      let targetBlock = prev.blocks.find(b => b.items.some(i => i.id === over.id));
      let targetIndex: number;
      if (targetBlock) {
        targetIndex = targetBlock.items.findIndex(i => i.id === over.id);
      } else {
        // Maybe over is a block droppable container — match by id "block-<id>"
        const overIdStr = String(over.id);
        if (overIdStr.startsWith('block-')) {
          const bid = overIdStr.slice(6);
          targetBlock = prev.blocks.find(b => b.id === bid);
          if (!targetBlock) return prev;
          targetIndex = targetBlock.items.length;
        } else {
          return prev;
        }
      }

      if (sourceBlock.id === targetBlock.id) {
        const oldIndex = sourceBlock.items.findIndex(i => i.id === active.id);
        if (oldIndex === -1 || targetIndex === -1) return prev;
        const newItems = arrayMove(sourceBlock.items, oldIndex, targetIndex).map((item, i) => ({ ...item, order_index: i }));
        return { ...prev, blocks: prev.blocks.map(b => b.id === sourceBlock.id ? { ...b, items: newItems } : b) };
      }

      // Move between blocks
      const movingItem = sourceBlock.items.find(i => i.id === active.id);
      if (!movingItem) return prev;
      const newSourceItems = sourceBlock.items.filter(i => i.id !== active.id).map((it, i) => ({ ...it, order_index: i }));
      const newTargetItems = [...targetBlock.items];
      const insertedItem = { ...movingItem, block_id: targetBlock.id, superset_group_id: undefined };
      newTargetItems.splice(targetIndex, 0, insertedItem);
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

  // Day tabs computation (must be before early return for hooks order)
  const dayBlocks = (program?.blocks || []).filter(b => b.block_type === 'day');
  const showDayTabs = dayBlocks.length >= 2;
  const visibleProgramBlocks = useMemo(() => {
    if (!program) return [];
    if (!showDayTabs || activeDayId === 'all') return program.blocks;
    const dayIdx = program.blocks.findIndex(b => b.id === activeDayId);
    if (dayIdx === -1) return program.blocks;
    let endIdx = program.blocks.length;
    for (let j = dayIdx + 1; j < program.blocks.length; j++) {
      if (program.blocks[j].block_type === 'day') { endIdx = j; break; }
    }
    return program.blocks.slice(dayIdx, endIdx);
  }, [program, activeDayId, showDayTabs]);

  if (loading || !program) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;

  const handleImportTemplate = (blocks: WorkoutBlock[], visibleColumns?: string[]) => {
    update({ blocks, ...(visibleColumns ? { visible_columns: visibleColumns as ColumnKey[] } : {}) });
    toast.success("Plantilla importada");
  };

  const update = (partial: Partial<WorkoutProgram>) => setProgram(p => p ? { ...p, ...partial } : p);
  const visibleCols = (program.visible_columns || DEFAULT_VISIBLE_COLUMNS).filter(c => (c as string) !== 'rir') as ColumnKey[];
  const toggleColumn = (col: ColumnKey) => {
    const next = visibleCols.includes(col) ? visibleCols.filter(c => c !== col) : [...visibleCols, col];
    update({ visible_columns: next });
  };

  const colWidths: Record<ColumnKey, string> = { sets: '65px', reps: '75px', rest: '75px', rpe: '100px', notes: '1fr' };
  const gridTemplate = `1.4fr ${visibleCols.map(c => colWidths[c]).join(' ')} 72px`;
  const colLabels: Record<ColumnKey, string> = { sets: 'Sets', reps: 'Reps', rest: 'Pausa', rpe: 'Intensidad', notes: 'Notas' };
  const colPlaceholders: Record<ColumnKey, string> = { sets: '—', reps: '—', rest: '—', rpe: '', notes: 'Agregar nota' };

  const addBlock = (name?: string) => {
    const block: WorkoutBlock = { id: uuid(), program_id: program.id, name: name || "Nuevo bloque", order_index: 0, items: [] };
    let newBlocks: WorkoutBlock[];
    if (showDayTabs && activeDayId !== 'all') {
      const dayIdx = program.blocks.findIndex(b => b.id === activeDayId);
      if (dayIdx === -1) {
        newBlocks = [...program.blocks, block];
      } else {
        let insertAt = program.blocks.length;
        for (let i = dayIdx + 1; i < program.blocks.length; i++) {
          if (program.blocks[i].block_type === 'day') { insertAt = i; break; }
        }
        newBlocks = [...program.blocks.slice(0, insertAt), block, ...program.blocks.slice(insertAt)];
      }
    } else {
      newBlocks = [...program.blocks, block];
    }
    newBlocks.forEach((b, i) => b.order_index = i);
    update({ blocks: newBlocks });
  };

  const addDayBlock = () => {
    const dayNum = program.blocks.filter(b => b.block_type === 'day').length + 1;
    const block: WorkoutBlock = { id: uuid(), program_id: program.id, name: `Día ${dayNum}`, order_index: program.blocks.length, block_type: 'day', items: [] };
    update({ blocks: [...program.blocks, block] });
  };

  const updateBlock = (blockId: string, partial: Partial<WorkoutBlock>) => {
    update({ blocks: program.blocks.map(b => b.id === blockId ? { ...b, ...partial } : b) });
  };

  const removeBlock = (blockId: string) => { update({ blocks: program.blocks.filter(b => b.id !== blockId) }); };

  const moveBlock = (blockId: string, dir: number) => {
    const blocks = [...program.blocks];
    const idx = blocks.findIndex(b => b.id === blockId);
    const newIdx = idx + dir;
    if (newIdx < 0 || newIdx >= blocks.length) return;
    [blocks[idx], blocks[newIdx]] = [blocks[newIdx], blocks[idx]];
    blocks.forEach((b, i) => b.order_index = i);
    update({ blocks });
  };

  // Move an entire day (with all its sub-blocks) swapping with previous/next day group
  const moveDay = (dayId: string, dir: -1 | 1) => {
    const blocks = [...program.blocks];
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

  // Defaults inteligentes: hereda del último ejercicio del bloque
  const getInheritedDefaults = (block: WorkoutBlock): Partial<WorkoutItem> => {
    const lastEx = [...block.items].reverse().find(i => i.item_type === 'exercise' && (i.sets || i.reps || i.rest || i.rpe));
    if (!lastEx) return {};
    return { sets: lastEx.sets || "", reps: lastEx.reps || "", rest: lastEx.rest || "", rpe: lastEx.rpe || "" };
  };

  const addExerciseToBlock = (blockId: string, exerciseId: string) => {
    const ex = exercises.find(e => e.id === exerciseId);
    if (!ex) return;
    const block = program.blocks.find(b => b.id === blockId);
    if (!block) return;
    const defaults = getInheritedDefaults(block);
    const item: WorkoutItem = {
      id: uuid(), block_id: blockId, item_type: 'exercise', exercise_id: ex.id,
      exercise_name: ex.name, youtube_url: ex.youtube_url,
      sets: defaults.sets || "", reps: defaults.reps || "", rest: defaults.rest || "",
      rir: "", rpe: defaults.rpe || "", tempo: "", notes: "", order_index: block.items.length,
    };
    updateBlock(blockId, { items: [...block.items, item] });
  };

  const updateItem = (blockId: string, itemId: string, partial: Partial<WorkoutItem>) => {
    updateBlock(blockId, { items: program.blocks.find(b => b.id === blockId)!.items.map(i => i.id === itemId ? { ...i, ...partial } : i) });
  };

  const removeItem = (blockId: string, itemId: string) => {
    updateBlock(blockId, { items: program.blocks.find(b => b.id === blockId)!.items.filter(i => i.id !== itemId) });
  };

  const duplicateItem = (blockId: string, itemId: string) => {
    const block = program.blocks.find(b => b.id === blockId);
    if (!block) return;
    const item = block.items.find(i => i.id === itemId);
    if (!item) return;
    updateBlock(blockId, { items: [...block.items, { ...item, id: uuid(), order_index: block.items.length, superset_group_id: undefined }] });
  };

  const replaceExercise = (blockId: string, itemId: string, exercise: { id: string; name: string; youtube_url?: string }) => {
    updateItem(blockId, itemId, { exercise_id: exercise.id, exercise_name: exercise.name, youtube_url: exercise.youtube_url });
  };

  const ungroupSuperset = (blockId: string, itemId: string) => {
    const block = program.blocks.find(b => b.id === blockId);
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

  const reindexSuperset = (blockId: string, groupId: string) => {
    const block = program.blocks.find(b => b.id === blockId);
    if (!block) return;
    const groupItems = block.items.filter(i => i.superset_group_id === groupId);
    if (groupItems.length < 2) {
      toast.info("Nada para reindexar");
      return;
    }
    const firstIdx = block.items.findIndex(i => i.superset_group_id === groupId);
    const others = block.items.filter(i => i.superset_group_id !== groupId);
    const reordered = [
      ...others.slice(0, firstIdx),
      ...groupItems,
      ...others.slice(firstIdx),
    ].map((it, idx) => ({ ...it, order_index: idx }));
    updateBlock(blockId, { items: reordered });
    toast.success("Superserie reindexada");
  };

  const handleSave = async () => {
    if (!program.client_id) { toast.error("Selecciona un cliente"); return; }
    if (!program.name) { toast.error("Ingresa el nombre de la rutina"); return; }
    try {
      await saveProgram(program);
    } catch (e) {
      console.error(e);
      toast.error(userFacingMessage(e, "No se pudo guardar la rutina"));
      return;
    }
    toast.success("Rutina guardada");
    // Notify client via push (fire-and-forget)
    import("@/lib/push").then(({ sendPushToClient }) =>
      sendPushToClient(program.client_id, "Tu rutina se actualizó ✨", `${program.name} está lista para ver`, `/c/`)
    );
    navigate(`/routines/${program.id}`);
  };

  const handleSaveAsNewVersion = async () => {
    const newProg: WorkoutProgram = {
      ...program, id: uuid(), version: program.version + 1, created_at: new Date().toISOString(),
      blocks: program.blocks.map(b => ({ ...b, id: uuid(), items: b.items.map(i => ({ ...i, id: uuid() })) })),
    };
    try {
      await saveProgram(newProg);
    } catch (e) {
      console.error(e);
      toast.error(userFacingMessage(e, "No se pudo guardar la nueva versión"));
      return;
    }
    toast.success(`Guardado como v${newProg.version}`);
    import("@/lib/push").then(({ sendPushToClient }) =>
      sendPushToClient(newProg.client_id, "Tu coach actualizó tu rutina ✨", `Nueva versión: ${newProg.name}`, `/c/`)
    );
    navigate(`/routines/${newProg.id}`);
  };

  const handleExportPDF = async () => {
    const client = await getClient(program.client_id);
    if (!client) { toast.error("Cliente no encontrado"); return; }
    exportRoutinePDF(program, client);
    toast.success("PDF exportado");
  };

  const handleSaveAsTemplate = async () => {
    if (!program.name) { toast.error("Ingresa el nombre de la rutina"); return; }
    if (program.blocks.length === 0) { toast.error("Agrega al menos un bloque"); return; }
    const template: WorkoutTemplate = {
      id: uuid(),
      name: program.name,
      objective: program.objective,
      category: '',
      status: 'active',
      created_at: new Date().toISOString(),
      visible_columns: program.visible_columns,
      blocks: program.blocks.map(b => ({
        ...b,
        id: uuid(),
        program_id: '',
        items: b.items.map(i => ({ ...i, id: uuid(), block_id: '' })),
      })),
    };
    template.blocks = template.blocks.map(b => ({
      ...b,
      program_id: template.id,
      items: b.items.map(i => ({ ...i, block_id: b.id })),
    }));
    await saveTemplate(template);
    toast.success("Guardado como plantilla");
  };

  // Duplicar día completo + sus sub-bloques
  const duplicateDay = (dayBlockId: string) => {
    const dayIdx = program.blocks.findIndex(b => b.id === dayBlockId);
    if (dayIdx === -1) return;
    let endIdx = program.blocks.length;
    for (let j = dayIdx + 1; j < program.blocks.length; j++) {
      if (program.blocks[j].block_type === 'day') { endIdx = j; break; }
    }
    const slice = program.blocks.slice(dayIdx, endIdx);
    const newDayNum = program.blocks.filter(b => b.block_type === 'day').length + 1;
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
    const newBlocks = [...program.blocks];
    newBlocks.splice(endIdx, 0, ...cloned);
    newBlocks.forEach((b, i) => b.order_index = i);
    update({ blocks: newBlocks });
    toast.success(`Día duplicado como Día ${newDayNum}`);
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
          <div key={`superset-${groupId}`} className="relative rounded-xl border border-primary/25 bg-gradient-to-r from-primary/[0.04] to-transparent my-2 overflow-hidden">
            <div className="absolute left-0 top-0 bottom-0 w-1 bg-primary/40 rounded-l-xl" />
            <div className="flex items-center gap-2 px-4 py-2 border-b border-primary/10 flex-wrap">
              <Link2 className="h-3.5 w-3.5 text-primary/70" />
              <span className="text-[11px] font-bold text-primary uppercase tracking-widest">{supersetMeta.label}</span>
              <span className="text-[10px] text-primary/50 ml-1">({groupItems.length} {groupItems.length === 1 ? 'ejercicio' : 'ejercicios'} · pausa al final)</span>
              <button
                type="button"
                onClick={() => reindexSuperset(block.id, groupId)}
                className="ml-auto text-[10px] font-semibold text-primary/70 hover:text-primary uppercase tracking-wider px-2 py-0.5 rounded hover:bg-primary/10 transition"
                title="Reordena los ejercicios de la superserie para que queden contiguos"
              >
                ↻ Reindexar
              </button>
            </div>
            <div className="px-2 py-1">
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

  const renderSaveStatusBadge = () => {
    if (!id) return null;
    if (saveStatus === 'saving') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-muted-foreground bg-muted/50">
          <Loader2 className="h-3 w-3 animate-spin" /> Guardando...
        </span>
      );
    }
    if (saveStatus === 'saved' && lastSavedAt) {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-primary bg-primary/10">
          <Cloud className="h-3 w-3" /> Guardado {formatRelativeTime(lastSavedAt)}
        </span>
      );
    }
    if (saveStatus === 'error') {
      return (
        <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-medium text-destructive bg-destructive/10">
          <CloudOff className="h-3 w-3" /> Error al guardar
        </span>
      );
    }
    return null;
  };

  return (
    <div ref={tableAreaRef} className="max-w-5xl min-w-0">
      {program.client_id && (
        <Button
          variant="outline"
          size="sm"
          onClick={() => navigate(`/clients/${program.client_id}`)}
          className="rounded-xl h-9 mb-4"
        >
          <ArrowLeft className="h-4 w-4 mr-2" /> Volver al cliente
        </Button>
      )}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl font-semibold">{id ? "Editar Rutina" : "Nueva Rutina"}</h1>
          {renderSaveStatusBadge()}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setImportDialogOpen(true)} className="rounded-xl h-10"><Layers className="h-4 w-4 mr-2" /> Importar plantilla</Button>
          <Button variant="outline" onClick={handleExportPDF} className="rounded-xl h-10"><FileText className="h-4 w-4 mr-2" /> PDF</Button>
          <Button variant="outline" onClick={handleSaveAsTemplate} className="rounded-xl h-10"><BookmarkPlus className="h-4 w-4 mr-2" /> Guardar como plantilla</Button>
          {id && <Button variant="outline" onClick={handleSaveAsNewVersion} className="rounded-xl h-10"><Save className="h-4 w-4 mr-2" /> Nueva versión</Button>}
          <Button onClick={handleSave} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-10"><Save className="h-4 w-4 mr-2" /> Guardar</Button>
        </div>
      </div>


      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
        <Select value={program.client_id} onValueChange={(v) => update({ client_id: v })}>
          <SelectTrigger className="h-11 rounded-xl bg-card"><SelectValue placeholder="Seleccionar cliente *" /></SelectTrigger>
          <SelectContent>{clients.map(c => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
        </Select>
        <Input type="date" value={program.date} onChange={(e) => update({ date: e.target.value })} className="h-11 rounded-xl bg-card" />
        <Input placeholder="Nombre de la rutina *" value={program.name} onChange={(e) => update({ name: e.target.value })} className="h-11 rounded-xl bg-card" />
        <Input placeholder="Objetivo del programa" value={program.objective || ""} onChange={(e) => update({ objective: e.target.value })} className="h-11 rounded-xl bg-card" />
      </div>

      <details className="mb-8 group">
        <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground flex items-center gap-2 mb-2">
          <FileText className="h-3.5 w-3.5" />
          <span>Texto de portada del PDF</span>
          <span className="text-[10px] text-muted-foreground/50">(opcional — aparece en la primera página)</span>
        </summary>
        <Textarea
          placeholder="Escribe aquí las indicaciones, forma de trabajo, explicaciones o cualquier mensaje para tu cliente. Este texto aparecerá en la portada del PDF exportado."
          value={program.cover_text || ""}
          onChange={(e) => update({ cover_text: e.target.value })}
          className="rounded-xl bg-card border-primary/20 focus:border-primary/40 mt-1"
          rows={4}
        />
      </details>

      <div className="flex items-center gap-3 mb-4 flex-wrap">
        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" size="sm" className="rounded-lg text-xs h-8"><Columns className="h-3 w-3 mr-1" /> Columnas visibles ({visibleCols.length})</Button>
          </PopoverTrigger>
          <PopoverContent className="w-48 p-3" align="start">
            <p className="text-xs font-medium text-muted-foreground mb-2">Columnas del PDF y tabla</p>
            {ALL_COLUMNS.map(col => (
              <label key={col.key} className="flex items-center gap-2 py-1 cursor-pointer">
                <Checkbox checked={visibleCols.includes(col.key)} onCheckedChange={() => toggleColumn(col.key)} />
                <span className="text-sm">{col.label}</span>
              </label>
            ))}
          </PopoverContent>
        </Popover>

        {/* Vista compacta / detallada toggle */}
        <div className="inline-flex items-center rounded-lg border border-border/50 bg-card overflow-hidden h-8">
          <button
            type="button"
            onClick={() => setViewMode('detailed')}
            className={`flex items-center gap-1 px-2.5 h-full text-[11px] font-medium transition-colors ${viewMode === 'detailed' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            title="Vista detallada (campos amplios)"
          >
            <Rows3 className="h-3 w-3" /> Detallada
          </button>
          <button
            type="button"
            onClick={() => setViewMode('compact')}
            className={`flex items-center gap-1 px-2.5 h-full text-[11px] font-medium transition-colors border-l border-border/50 ${viewMode === 'compact' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            title="Vista compacta (tabla densa)"
          >
            <Rows2 className="h-3 w-3" /> Compacta
          </button>
          <button
            type="button"
            onClick={() => setViewMode('auto')}
            className={`px-2.5 h-full text-[11px] font-medium transition-colors border-l border-border/50 ${viewMode === 'auto' ? 'bg-primary/15 text-primary' : 'text-muted-foreground hover:text-foreground'}`}
            title="Automático según ancho"
          >
            Auto
          </button>
        </div>
      </div>

      {/* Day tabs */}
      {showDayTabs && (
        <div className="sticky top-0 z-20 -mx-1 px-1 py-2 mb-4 bg-background/85 backdrop-blur-sm border-b border-border/40 flex items-center gap-1 overflow-x-auto">
          <button
            type="button"
            onClick={() => setActiveDayId('all')}
            className={`px-3 h-8 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${activeDayId === 'all' ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground hover:bg-muted/50'}`}
          >
            Todos
          </button>
          {dayBlocks.map((d, i) => {
            const isActive = activeDayId === d.id;
            const canLeft = i > 0;
            const canRight = i < dayBlocks.length - 1;
            return (
              <div
                key={d.id}
                className={`group flex items-center rounded-lg overflow-hidden transition-colors ${isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted/50'}`}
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
        <Button variant="outline" size="sm" onClick={() => addDayBlock()} className="rounded-lg text-xs h-8 bg-foreground/5 hover:bg-foreground/10 border-foreground/20 font-bold"><CalendarDays className="h-3 w-3 mr-1" /> Día {program.blocks.filter(b => b.block_type === 'day').length + 1}</Button>
        {BLOCK_PRESETS.map(preset => (
          <Button key={preset} variant="outline" size="sm" onClick={() => addBlock(preset)} className="rounded-lg text-xs h-8 hover:bg-primary/5 hover:border-primary/30">{preset}</Button>
        ))}
        <Button variant="outline" size="sm" onClick={() => addBlock()} className="rounded-lg text-xs h-8"><Plus className="h-3 w-3 mr-1" /> Otro</Button>
        {program.blocks.length > 0 && (
          <div className="ml-auto flex items-center gap-1">
            <Button variant="ghost" size="sm" onClick={collapseAll} className="rounded-lg text-xs h-8 text-muted-foreground hover:text-foreground"><FoldVertical className="h-3 w-3 mr-1" /> Colapsar todo</Button>
            <Button variant="ghost" size="sm" onClick={expandAll} className="rounded-lg text-xs h-8 text-muted-foreground hover:text-foreground"><UnfoldVertical className="h-3 w-3 mr-1" /> Expandir todo</Button>
          </div>
        )}
      </div>

      {/* Single DnD context for cross-block drag */}
      <DndContext sensors={dndSensors} collisionDetection={closestCorners} onDragEnd={handleProgramDragEnd}>
      <AnimatePresence>
        {(() => {
          // Compute which blocks to hide because their parent Day is collapsed
          const hiddenByDay = new Set<string>();
          let currentDayCollapsed = false;
          for (const b of visibleProgramBlocks) {
            if (b.block_type === 'day') {
              currentDayCollapsed = isCollapsed(b.id);
            } else if (currentDayCollapsed) {
              hiddenByDay.add(b.id);
            }
          }

          return visibleProgramBlocks.map((block, bi) => {
            if (hiddenByDay.has(block.id)) return null;
            const isDay = block.block_type === 'day';
            const collapsed = isCollapsed(block.id);
            const globalIdx = program.blocks.findIndex(b => b.id === block.id);

            if (isDay) {
              // Count sub-blocks and exercises that belong to this day
              let subBlocks = 0;
              let exerciseCount = 0;
              for (let j = globalIdx + 1; j < program.blocks.length; j++) {
                const nb = program.blocks[j];
                if (nb.block_type === 'day') break;
                subBlocks++;
                exerciseCount += nb.items.filter(i => i.item_type === 'exercise').length;
              }

              return (
                <motion.div key={block.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                  className="rounded-2xl mb-6 overflow-hidden shadow-lg">
                  <div className="flex flex-col gap-2 px-5 py-4 bg-foreground text-background">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => toggleCollapse(block.id)}
                        className="flex items-center justify-center h-7 w-7 rounded-md text-background/70 hover:text-background hover:bg-background/10 transition"
                        aria-label={collapsed ? "Expandir día" : "Colapsar día"}
                      >
                        {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                      </button>
                      <CalendarDays className="h-5 w-5 text-background/70" />
                      <Input value={block.name} onChange={e => updateBlock(block.id, { name: e.target.value })}
                        placeholder="Día 1"
                        className="h-9 font-bold text-base bg-transparent border-none shadow-none focus-visible:ring-0 text-background p-0 uppercase tracking-widest placeholder:text-background/40" />
                      {collapsed && (subBlocks > 0 || exerciseCount > 0) && (
                        <span className="text-[11px] text-background/60 font-medium whitespace-nowrap">
                          · {subBlocks} {subBlocks === 1 ? 'bloque' : 'bloques'} · {exerciseCount} {exerciseCount === 1 ? 'ejercicio' : 'ejercicios'}
                        </span>
                      )}
                      <div className="flex items-center gap-0.5 ml-auto">
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-background/50 hover:text-background hover:bg-background/10" onClick={() => duplicateDay(block.id)} title="Duplicar día completo"><Copy className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-background/50 hover:text-background hover:bg-background/10" onClick={() => moveBlock(block.id, -1)} disabled={globalIdx === 0}><ChevronUp className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-background/50 hover:text-background hover:bg-background/10" onClick={() => moveBlock(block.id, 1)} disabled={globalIdx === program.blocks.length - 1}><ChevronDown className="h-3.5 w-3.5" /></Button>
                        <Button variant="ghost" size="icon" className="h-7 w-7 text-background/50 hover:text-destructive hover:bg-background/10" onClick={() => removeBlock(block.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                      </div>
                    </div>
                    {!collapsed && (
                      <Input
                        value={block.notes || ""}
                        onChange={e => updateBlock(block.id, { notes: e.target.value })}
                        placeholder="Foco del día (opcional) — ej: Tren superior, Glúteos…"
                        className="h-8 text-xs bg-background/10 border border-background/15 shadow-none focus-visible:ring-0 focus-visible:border-background/40 text-background placeholder:text-background/40 rounded-md ml-10"
                      />
                    )}
                  </div>
                </motion.div>
              );
            }

            const exerciseCount = block.items.filter(i => i.item_type === 'exercise').length;

            return (
              <motion.div key={block.id} layout initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95 }}
                className="rounded-2xl mb-6 border border-border/50 overflow-hidden shadow-studio-card">
                {/* Block header — prominent with primary accent */}
                <div className="flex items-center gap-2 px-5 py-3 bg-primary/15 border-b border-primary/15">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(block.id)}
                    className="flex items-center justify-center h-6 w-6 rounded-md text-primary/70 hover:text-primary hover:bg-primary/10 transition"
                    aria-label={collapsed ? "Expandir bloque" : "Colapsar bloque"}
                  >
                    {collapsed ? <ChevronRight className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                  </button>
                  <div className="h-7 w-1.5 rounded-full bg-primary" />
                  <GripVertical className="h-3.5 w-3.5 text-primary/40 cursor-grab" />
                  <Input value={block.name} onChange={e => updateBlock(block.id, { name: e.target.value })} className="h-8 font-bold text-sm bg-transparent border-none shadow-none focus-visible:ring-0 text-foreground p-0 uppercase tracking-wide" />
                  {collapsed && exerciseCount > 0 && (
                    <span className="text-[11px] text-muted-foreground font-medium whitespace-nowrap">
                      · {exerciseCount} {exerciseCount === 1 ? 'ejercicio' : 'ejercicios'}
                    </span>
                  )}
                  <div className="flex items-center gap-0.5 ml-auto">
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground/60 hover:text-foreground" onClick={() => moveBlock(block.id, -1)} disabled={globalIdx === 0}><ChevronUp className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground/60 hover:text-foreground" onClick={() => moveBlock(block.id, 1)} disabled={globalIdx === program.blocks.length - 1}><ChevronDown className="h-3.5 w-3.5" /></Button>
                    <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-destructive/10 text-muted-foreground/60 hover:text-destructive" onClick={() => removeBlock(block.id)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
                {/* Exercise area — lighter background */}
                {!collapsed && (
                <div className="p-4 space-y-0 bg-card">
                  {viewMode !== 'compact' && !compactTable && block.items.some(i => (i.item_type || 'exercise') === 'exercise') && (
                    <div style={{ gridTemplateColumns: gridTemplate, gap: '0.5rem' }} className="grid text-[10px] text-muted-foreground/50 font-bold uppercase tracking-[0.12em] px-1 mb-2 pb-2 border-b border-border/30">
                      <span>Ejercicio</span>
                      {visibleCols.map(c => <span key={c} className={c !== 'notes' ? 'text-center' : ''}>{colLabels[c]}</span>)}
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

                  {/* Prominent "Add exercise" button */}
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
                            // Pausa solo en el último (visualmente y en datos al crear)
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

      {program.blocks.length === 0 && (
        <div className="text-center py-16 text-muted-foreground">
          <p className="mb-2">Comienza agregando un bloque de entrenamiento</p>
          <p className="text-xs">Usa los botones de arriba para crear bloques rápidamente</p>
        </div>
      )}

      <ImportTemplateDialog open={importDialogOpen} onOpenChange={setImportDialogOpen} onImport={handleImportTemplate} />
    </div>
  );
}
