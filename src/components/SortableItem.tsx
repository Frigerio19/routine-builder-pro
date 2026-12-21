import { useState, useLayoutEffect, useRef, useCallback } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { WorkoutItem, ColumnKey, INTENSITY_OPTIONS } from "@/types";
import { Exercise } from "@/types";
import { GripVertical, Copy, Trash2, Type, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import ExerciseCombobox from "@/components/ExerciseCombobox";

interface SortableItemProps {
  item: WorkoutItem;
  blockId: string;
  exercises: Exercise[];
  visibleCols: ColumnKey[];
  gridTemplate: string;
  colPlaceholders: Record<ColumnKey, string>;
  colLabels?: Record<ColumnKey, string>;
  numberLabel?: string;
  isSuperset?: boolean;
  isSupersetFirst?: boolean;
  isSupersetLast?: boolean;
  /** 'auto' uses width-based; 'compact'/'detailed' force the layout. */
  viewMode?: 'auto' | 'compact' | 'detailed';
  onUpdateItem: (blockId: string, itemId: string, partial: Partial<WorkoutItem>) => void;
  onReplaceExercise: (blockId: string, itemId: string, exercise: { id: string; name: string; youtube_url?: string }) => void;
  onDuplicateItem: (blockId: string, itemId: string) => void;
  onRemoveItem: (blockId: string, itemId: string) => void;
  onExercisesChanged: () => void;
  onUngroup?: (blockId: string, itemId: string) => void;
}

const COL_LABELS_DEFAULT: Record<ColumnKey, string> = { sets: 'Sets', reps: 'Reps', rest: 'Pausa', rpe: 'Intensidad', notes: 'Notas' };
const COMPACT_ROW_THRESHOLD = 980;

const QUICK_SUGGESTIONS: Partial<Record<ColumnKey, string[]>> = {
  sets: ['3', '4', '5'],
  reps: ['8', '10', '12', '15'],
  rest: ['30s', '60s', '90s', '120s'],
};

export default function SortableItem({
  item, blockId, exercises, visibleCols, gridTemplate, colPlaceholders,
  colLabels = COL_LABELS_DEFAULT,
  numberLabel, isSuperset, isSupersetLast,
  viewMode = 'auto',
  onUpdateItem, onReplaceExercise, onDuplicateItem, onRemoveItem, onExercisesChanged, onUngroup,
}: SortableItemProps) {
  const {
    attributes, listeners, setNodeRef, transform, transition, isDragging,
  } = useSortable({ id: item.id });
  const itemRef = useRef<HTMLDivElement | null>(null);
  const [autoCompact, setAutoCompact] = useState(false);
  const [focusedField, setFocusedField] = useState<ColumnKey | null>(null);

  useLayoutEffect(() => {
    if (viewMode !== 'auto') return;
    const node = itemRef.current;
    if (!node) return;

    const updateCompact = () => {
      const width = node.getBoundingClientRect().width;
      setAutoCompact(width > 0 && width < COMPACT_ROW_THRESHOLD);
    };

    updateCompact();

    const observer = typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(updateCompact)
      : null;

    observer?.observe(node);
    window.addEventListener("resize", updateCompact);

    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", updateCompact);
    };
  }, [visibleCols.length, viewMode]);

  const isCompact = viewMode === 'compact' ? true : viewMode === 'detailed' ? false : autoCompact;

  const setRefs = useCallback((node: HTMLDivElement | null) => {
    itemRef.current = node;
    setNodeRef(node);
  }, [setNodeRef]);

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.5 : 1,
    zIndex: isDragging ? 50 : undefined,
  };

  const actionButtons = (
    <div className="flex items-center gap-0.5 shrink-0">
      <button
        type="button"
        className="h-7 w-7 flex items-center justify-center text-muted-foreground hover:text-foreground cursor-grab touch-none"
        {...attributes}
        {...listeners}
      >
        <GripVertical className="h-3 w-3" />
      </button>
      {isSuperset && onUngroup && (
        <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/5"
          onClick={() => onUngroup(blockId, item.id)} title="Desagrupar">
          <Unlink className="h-3 w-3" />
        </Button>
      )}
      <Button variant="ghost" size="icon" className="h-7 w-7 text-muted-foreground hover:text-primary hover:bg-primary/5"
        onClick={() => onDuplicateItem(blockId, item.id)} title="Duplicar">
        <Copy className="h-3 w-3" />
      </Button>
      <Button variant="ghost" size="icon" className="h-7 w-7 hover:bg-destructive/10 text-muted-foreground hover:text-destructive"
        onClick={() => onRemoveItem(blockId, item.id)} title="Eliminar">
        <Trash2 className="h-3 w-3" />
      </Button>
    </div>
  );

  if (item.item_type === 'text') {
    return (
      <div ref={setRefs} style={style} className="flex items-center gap-2 py-1.5 px-2 my-0.5 rounded-md bg-primary/5 border-l-2 border-primary/40">
        <Type className="h-3 w-3 text-primary/40 shrink-0" />
        <Textarea
          value={item.text_content || ""}
          onChange={(e) => {
            onUpdateItem(blockId, item.id, { text_content: e.target.value });
            const ta = e.target;
            ta.style.height = 'auto';
            ta.style.height = ta.scrollHeight + 'px';
          }}
          onFocus={(e) => { const ta = e.target; ta.style.height = 'auto'; ta.style.height = ta.scrollHeight + 'px'; }}
          placeholder="Nota o indicación..."
          className="flex-1 min-h-[28px] text-xs italic text-muted-foreground rounded bg-transparent border-none shadow-none focus:bg-transparent focus:ring-0 focus-visible:ring-0 resize-none overflow-hidden p-0.5"
          rows={1}
        />
        {actionButtons}
      </div>
    );
  }

  const renderSuggestionChips = (col: ColumnKey) => {
    const suggestions = QUICK_SUGGESTIONS[col];
    const currentValue = (item as any)[col] || "";
    if (!suggestions || focusedField !== col || currentValue !== "") return null;
    return (
      <div className="flex items-center gap-1 mt-1 flex-wrap">
        {suggestions.map(s => (
          <button
            key={s}
            type="button"
            onMouseDown={(e) => {
              e.preventDefault();
              onUpdateItem(blockId, item.id, { [col]: s });
              setFocusedField(null);
            }}
            className="h-5 px-1.5 text-[10px] font-medium rounded bg-primary/10 text-primary hover:bg-primary/20 transition-colors"
          >
            {s}
          </button>
        ))}
      </div>
    );
  };

  // En superseries, la pausa solo se muestra/edita en el último ejercicio del grupo.
  // Los datos previos no se borran (sigue guardado en DB), solo se ocultan visualmente.
  const isHiddenRestInSuperset = (col: ColumnKey) =>
    col === 'rest' && isSuperset === true && isSupersetLast === false;

  const renderField = (col: ColumnKey, withChips = false) => {
    if (isHiddenRestInSuperset(col)) {
      return (
        <div key={col} className="h-8 flex items-center justify-center text-[10px] text-muted-foreground/40 italic select-none" title="La pausa va al final de la ronda en superseries">
          —
        </div>
      );
    }
    if (col === 'rpe') {
      return (
        <Select
          key={col}
          value={item.rpe || ""}
          onValueChange={(v) => onUpdateItem(blockId, item.id, { rpe: v })}
        >
          <SelectTrigger className="h-8 text-xs rounded-lg bg-background border border-border shadow-none focus:border-primary text-foreground">
            <SelectValue placeholder="Elegir" />
          </SelectTrigger>
          <SelectContent>
            {INTENSITY_OPTIONS.map(opt => (
              <SelectItem key={opt.value} value={opt.value} className="text-xs">{opt.label}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    }
    return (
      <div key={col} className="flex flex-col">
        <Input
          value={(item as any)[col] || ""}
          onChange={(e) => onUpdateItem(blockId, item.id, { [col]: e.target.value })}
          onFocus={() => setFocusedField(col)}
          onBlur={() => window.setTimeout(() => setFocusedField(prev => prev === col ? null : prev), 150)}
          placeholder={colPlaceholders[col]}
          className={`h-8 text-[13px] text-foreground rounded-lg bg-background border border-border shadow-none focus:border-primary placeholder:text-muted-foreground/40 placeholder:font-normal ${col !== 'notes' ? 'font-mono-data text-center' : ''}`}
        />
        {withChips && renderSuggestionChips(col)}
      </div>
    );
  };

  if (isCompact) {
    return (
      <div ref={setRefs} style={style} className="py-3 px-3 my-1 rounded-lg bg-muted/40 hover:bg-muted/60 transition-colors border border-border/40">
        <div className="flex items-start gap-2 mb-2">
          {numberLabel && (
            <span className={`text-xs font-bold min-w-[20px] pt-2 text-center ${isSuperset ? 'text-primary' : 'text-foreground/60'}`}>
              {numberLabel}
            </span>
          )}
          <div className="flex-1 min-w-0">
            <ExerciseCombobox
              exercises={exercises}
              value={item.exercise_id}
              displayName={item.exercise_name}
              onSelect={(ex) => onReplaceExercise(blockId, item.id, ex)}
              onExercisesChanged={onExercisesChanged}
            />
          </div>
          {actionButtons}
        </div>
        <div className={`grid gap-2 ${visibleCols.length <= 2 ? 'grid-cols-2' : 'grid-cols-2 md:grid-cols-3'} ${numberLabel ? 'pl-7' : ''}`}>
          {visibleCols.map(col => (
            <div key={col} className={col === 'notes' ? 'col-span-full' : ''}>
              <label className="text-[10px] text-foreground/70 font-semibold uppercase tracking-wider mb-1 block">
                {colLabels[col]}
              </label>
              {renderField(col, true)}
            </div>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div ref={setRefs} style={style}
      className="items-center py-2 px-2 my-1 rounded-lg bg-muted/40 hover:bg-muted/60 transition-colors border border-border/40"
    >
      <div style={{ display: 'grid', gridTemplateColumns: gridTemplate, gap: '0.5rem', alignItems: 'start' }}>
        <div className="flex items-center gap-2 min-w-0 pt-1">
          {numberLabel && (
            <span className={`text-xs font-bold min-w-[24px] text-center ${isSuperset ? 'text-primary' : 'text-foreground/60'}`}>
              {numberLabel}
            </span>
          )}
          <div className="flex-1 min-w-0">
            <ExerciseCombobox
              exercises={exercises}
              value={item.exercise_id}
              displayName={item.exercise_name}
              onSelect={(ex) => onReplaceExercise(blockId, item.id, ex)}
              onExercisesChanged={onExercisesChanged}
            />
          </div>
        </div>
        {visibleCols.map(col => (
          <div key={col} className="pt-1">
            {renderField(col, true)}
          </div>
        ))}
        <div className="pt-1">{actionButtons}</div>
      </div>
    </div>
  );
}
