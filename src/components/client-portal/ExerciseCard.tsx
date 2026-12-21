import { Play } from "lucide-react";
import { ColumnKey } from "@/types";

export interface PortalItem {
  id: string;
  item_type: "exercise" | "text";
  exercise_name?: string;
  text_content?: string;
  sets?: string;
  reps?: string;
  rest?: string;
  rpe?: string;
  notes?: string;
  resolved_youtube_url?: string;
  youtube_url?: string;
  superset_group_id?: string;
}

interface Props {
  item: PortalItem;
  numberLabel?: string;
  visibleCols: ColumnKey[];
  onPlay: (url: string, title: string) => void;
}

const FIELD_LABELS: Record<ColumnKey, string> = {
  sets: "Sets",
  reps: "Reps",
  rest: "Pausa",
  rpe: "Intensidad",
  notes: "Notas",
};

export default function ExerciseCard({ item, numberLabel, visibleCols, onPlay }: Props) {
  if (item.item_type === "text") {
    return (
      <div className="rounded-2xl bg-muted/40 border border-border/50 p-4 text-sm text-muted-foreground italic">
        {item.text_content}
      </div>
    );
  }

  const url = item.resolved_youtube_url || item.youtube_url || "";
  const hasVideo = !!url;
  const fields = visibleCols.filter((k) => k !== "notes" && (item as any)[k]);
  const notes = visibleCols.includes("notes") ? item.notes : "";

  return (
    <button
      type="button"
      onClick={() => hasVideo && onPlay(url, item.exercise_name || "")}
      className={`w-full text-left rounded-2xl bg-card border border-border/60 p-4 shadow-sm transition active:scale-[0.99] ${
        hasVideo ? "hover:border-primary/40 hover:shadow-md cursor-pointer" : "cursor-default"
      }`}
    >
      <div className="flex items-start gap-3">
        {numberLabel && (
          <div className="shrink-0 w-9 h-9 rounded-full bg-primary/10 text-primary font-mono-data text-sm font-semibold flex items-center justify-center">
            {numberLabel}
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="font-display text-lg font-medium leading-tight text-foreground">
              {item.exercise_name || "Ejercicio"}
            </h3>
            {hasVideo && (
              <span className="shrink-0 inline-flex items-center justify-center w-7 h-7 rounded-full bg-primary text-primary-foreground">
                <Play className="h-3.5 w-3.5 fill-current" />
              </span>
            )}
          </div>

          {fields.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
              {fields.map((k) => (
                <div key={k} className="text-sm">
                  <span className="text-muted-foreground">{FIELD_LABELS[k]}: </span>
                  <span className="font-mono-data font-medium text-foreground">{(item as any)[k]}</span>
                </div>
              ))}
            </div>
          )}

          {notes && (
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{notes}</p>
          )}
        </div>
      </div>
    </button>
  );
}
