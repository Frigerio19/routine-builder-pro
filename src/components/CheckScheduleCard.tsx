import { useState } from "react";
import { format } from "date-fns";
import { es } from "date-fns/locale";
import { Calendar as CalendarIcon, RotateCcw, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { toast } from "sonner";
import { updateClientCheckStartDate } from "@/lib/store";
import { computeNextCheck, toISODateLocal, parseISODateLocal, CHECK_INTERVAL_DAYS } from "@/lib/checkSchedule";

interface Props {
  clientId: string;
  initialDate: string | null | undefined;
  onChange?: (date: string | null) => void;
}

export default function CheckScheduleCard({ clientId, initialDate, onChange }: Props) {
  const [date, setDate] = useState<Date | undefined>(
    initialDate ? parseISODateLocal(initialDate) : undefined
  );
  const [saving, setSaving] = useState(false);

  const persist = async (next: Date | null) => {
    setSaving(true);
    try {
      const iso = next ? toISODateLocal(next) : null;
      await updateClientCheckStartDate(clientId, iso);
      onChange?.(iso);
      toast.success(next ? "Fecha de checks actualizada" : "Fecha de checks borrada");
    } catch {
      toast.error("No se pudo guardar");
    } finally {
      setSaving(false);
    }
  };

  const handlePick = (d: Date | undefined) => {
    setDate(d);
    if (d) persist(d);
  };

  const advanceCycle = async () => {
    if (!date) return;
    const next = new Date(date);
    next.setDate(next.getDate() + CHECK_INTERVAL_DAYS);
    setDate(next);
    await persist(next);
  };

  const clear = async () => {
    setDate(undefined);
    await persist(null);
  };

  const info = date ? computeNextCheck(toISODateLocal(date)) : null;

  return (
    <div className="bg-card rounded-xl p-4 shadow-studio mb-4">
      <div className="flex items-start justify-between gap-3 mb-3">
        <div>
          <p className="text-xs text-muted-foreground uppercase tracking-wide">Checks de progreso</p>
          <p className="text-sm text-foreground mt-0.5">
            Define la fecha base. El sistema agenda checks cada {CHECK_INTERVAL_DAYS} días.
          </p>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Popover>
          <PopoverTrigger asChild>
            <Button
              variant="outline"
              disabled={saving}
              className={cn("rounded-xl justify-start text-left font-normal", !date && "text-muted-foreground")}
            >
              <CalendarIcon className="h-4 w-4 mr-2" />
              {date ? format(date, "EEEE d 'de' MMMM yyyy", { locale: es }) : "Elegir fecha base"}
            </Button>
          </PopoverTrigger>
          <PopoverContent className="w-auto p-0" align="start">
            <Calendar
              mode="single"
              selected={date}
              onSelect={handlePick}
              initialFocus
              locale={es}
              className={cn("p-3 pointer-events-auto")}
            />
          </PopoverContent>
        </Popover>

        {date && (
          <>
            <Button variant="ghost" size="sm" onClick={advanceCycle} disabled={saving} className="rounded-xl" title="Saltar 14 días">
              <RotateCcw className="h-4 w-4 mr-1.5" /> Correr 14 días
            </Button>
            <Button variant="ghost" size="sm" onClick={clear} disabled={saving} className="rounded-xl text-muted-foreground">
              Quitar
            </Button>
          </>
        )}
      </div>

      {info && (
        <div className="mt-3 text-sm">
          <span className="text-muted-foreground">Próximo check oficial: </span>
          <span className="font-medium text-foreground capitalize">
            {format(info.nextDate, "EEEE d 'de' MMMM", { locale: es })}
          </span>
          <span className="text-muted-foreground">
            {info.isToday
              ? " · es hoy 🎯"
              : info.isOverdue
              ? ` · vencido hace ${Math.abs(info.daysUntil)} día${Math.abs(info.daysUntil) === 1 ? "" : "s"}`
              : ` · en ${info.daysUntil} día${info.daysUntil === 1 ? "" : "s"}`}
          </span>
        </div>
      )}
    </div>
  );
}
