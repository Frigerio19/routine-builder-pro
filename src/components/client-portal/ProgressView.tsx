import { useEffect, useMemo, useState } from "react";
import { ArrowLeft, Plus, Camera, X, Loader2, TrendingUp, TrendingDown, Minus, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { toast } from "sonner";
import {
  ProgressEntry,
  getProgressByToken,
  insertProgressByToken,
  updateProgressByToken,
  deleteProgressByToken,
  uploadProgressPhotoByToken,
  signPhotoByToken,
  daysSinceLast,
} from "@/lib/progress";

interface Props {
  token: string;
  clientName: string;
  brandName?: string;
  onBack: () => void;
}

const CHECK_INTERVAL_DAYS = 14;

type ExistingPhoto = { kind: "existing"; path: string; url: string };
type NewPhoto = { kind: "new"; file: File; previewUrl: string };
type PhotoSlot = ExistingPhoto | NewPhoto;

export default function ProgressView({ token, clientName, brandName, onBack }: Props) {
  const [entries, setEntries] = useState<ProgressEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [weight, setWeight] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<PhotoSlot[]>([]);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null);
  const firstName = clientName.split(" ")[0];

  const load = async () => {
    setLoading(true);
    const data = await getProgressByToken(token);
    setEntries(data);
    setLoading(false);
  };

  useEffect(() => { load(); }, [token]);

  const lastWeight = entries.find((e) => e.weight_kg !== null)?.weight_kg ?? null;
  const prevWeight = entries.filter((e) => e.weight_kg !== null)[1]?.weight_kg ?? null;
  const weightDelta =
    lastWeight !== null && prevWeight !== null ? lastWeight - prevWeight : null;

  const daysAgo = daysSinceLast(entries);
  const isOverdue = daysAgo === null || daysAgo >= CHECK_INTERVAL_DAYS;

  const resetForm = () => {
    setEditingId(null);
    setWeight("");
    setNotes("");
    setPhotos([]);
  };

  const openNew = () => {
    resetForm();
    setOpen(true);
  };

  const openEdit = async (entry: ProgressEntry) => {
    setEditingId(entry.id);
    setWeight(entry.weight_kg !== null ? String(entry.weight_kg) : "");
    setNotes(entry.notes || "");
    // resolve existing photo URLs
    const existing: PhotoSlot[] = [];
    for (const p of entry.photo_paths) {
      const url = await signPhotoByToken(token, p);
      if (url) existing.push({ kind: "existing", path: p, url });
    }
    setPhotos(existing);
    setOpen(true);
  };

  const onPickFiles = (list: FileList | null, slotIndex?: number) => {
    if (!list || list.length === 0) return;
    if (slotIndex !== undefined) {
      // Replace/insert at specific slot
      const file = list[0];
      const newPhoto: NewPhoto = {
        kind: "new",
        file,
        previewUrl: URL.createObjectURL(file),
      };
      setPhotos((arr) => {
        const next = [...arr];
        const existing = next[slotIndex];
        if (existing?.kind === "new") URL.revokeObjectURL(existing.previewUrl);
        // Pad with placeholders if needed — but we keep array dense, so just set/push
        if (slotIndex < next.length) {
          next[slotIndex] = newPhoto;
        } else {
          next.push(newPhoto);
        }
        return next.slice(0, 3);
      });
      return;
    }
    const remaining = 3 - photos.length;
    const arr = Array.from(list).slice(0, remaining).map<NewPhoto>((file) => ({
      kind: "new",
      file,
      previewUrl: URL.createObjectURL(file),
    }));
    setPhotos((p) => [...p, ...arr].slice(0, 3));
  };

  const removePhoto = (idx: number) => {
    setPhotos((arr) => {
      const removed = arr[idx];
      if (removed?.kind === "new") URL.revokeObjectURL(removed.previewUrl);
      return arr.filter((_, i) => i !== idx);
    });
  };

  const submit = async () => {
    const w = weight.trim() ? parseFloat(weight.replace(",", ".")) : null;
    if (w !== null && (isNaN(w) || w <= 0 || w > 500)) {
      toast.error("Peso inválido");
      return;
    }
    if (w === null && !photos.length && !notes.trim()) {
      toast.error("Cargá al menos peso, foto o nota");
      return;
    }
    setSubmitting(true);
    try {
      // Subir las nuevas, mantener las existing
      const newPhotos = photos.filter((p) => p.kind === "new") as NewPhoto[];
      const totalUploads = newPhotos.length;
      if (totalUploads > 0) setUploadProgress({ current: 0, total: totalUploads });

      const finalPaths: string[] = [];
      let uploadedCount = 0;
      for (const ph of photos) {
        if (ph.kind === "existing") {
          finalPaths.push(ph.path);
        } else {
          const path = await uploadProgressPhotoByToken(token, ph.file);
          uploadedCount++;
          if (totalUploads > 0) setUploadProgress({ current: uploadedCount, total: totalUploads });
          if (path) finalPaths.push(path);
        }
      }

      const res = editingId
        ? await updateProgressByToken(token, editingId, w, notes.trim(), finalPaths)
        : await insertProgressByToken(token, w, notes.trim(), finalPaths);

      if (!res.ok) {
        toast.error("No se pudo guardar");
        return;
      }
      toast.success(editingId ? "Check actualizado ✨" : "¡Progreso guardado! 💪");
      setOpen(false);
      resetForm();
      await load();
    } finally {
      setSubmitting(false);
      setUploadProgress(null);
    }
  };

  const confirmDelete = async () => {
    if (!deleteId) return;
    const res = await deleteProgressByToken(token, deleteId);
    if (!res.ok) {
      toast.error("No se pudo eliminar");
      return;
    }
    toast.success("Check eliminado");
    setDeleteId(null);
    await load();
  };

  return (
    <div className="min-h-screen bg-background" style={{ paddingBottom: "calc(6rem + env(safe-area-inset-bottom))" }}>
      <header className="sticky top-0 z-30 bg-background/85 backdrop-blur-md border-b border-border/60">
        <div className="px-4 py-3 flex items-center gap-3 max-w-2xl mx-auto">
          <button onClick={onBack} className="p-2 -ml-2 rounded-full hover:bg-muted">
            <ArrowLeft className="h-5 w-5" />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-[11px] uppercase tracking-[0.18em] text-muted-foreground">{brandName || "Progreso"}</p>
            <h1 className="font-display text-lg font-semibold leading-tight">Mi progreso</h1>
          </div>
        </div>
      </header>

      <div className="max-w-2xl mx-auto px-5 pt-6">
        <div className="rounded-3xl bg-gradient-to-br from-primary/90 via-primary to-primary/70 text-primary-foreground p-6 shadow-studio-elevated relative overflow-hidden">
          <div className="absolute -top-12 -right-12 w-48 h-48 rounded-full bg-primary-foreground/10 blur-2xl" />
          <p className="text-[11px] uppercase tracking-[0.18em] opacity-80">Tu peso actual</p>
          {lastWeight !== null ? (
            <div className="mt-1 flex items-end gap-2">
              <span className="font-display text-5xl font-semibold">{lastWeight.toFixed(1)}</span>
              <span className="text-base opacity-80 mb-1.5">kg</span>
            </div>
          ) : (
            <p className="font-display text-2xl mt-1">Sin registros aún</p>
          )}
          {weightDelta !== null && (
            <div className="mt-2 inline-flex items-center gap-1.5 text-sm">
              {weightDelta > 0 ? <TrendingUp className="h-4 w-4" /> : weightDelta < 0 ? <TrendingDown className="h-4 w-4" /> : <Minus className="h-4 w-4" />}
              <span className="font-mono-data font-semibold">
                {weightDelta > 0 ? "+" : ""}{weightDelta.toFixed(1)} kg
              </span>
              <span className="opacity-80">vs check anterior</span>
            </div>
          )}
        </div>

        {isOverdue && (
          <div className="mt-4 rounded-2xl bg-accent/30 border border-accent/40 px-4 py-3 text-sm">
            <p className="font-medium text-foreground">
              {daysAgo === null
                ? `¡Hola ${firstName}! Cargá tu primer check para arrancar a medir tu progreso.`
                : `Hace ${daysAgo} días que no cargás progreso. Te toca el check de las 2 semanas 💪`}
            </p>
          </div>
        )}
        {!isOverdue && daysAgo !== null && (
          <p className="mt-3 text-xs text-muted-foreground text-center">
            Próximo check sugerido en {CHECK_INTERVAL_DAYS - daysAgo} día{CHECK_INTERVAL_DAYS - daysAgo === 1 ? "" : "s"}
          </p>
        )}

        <Button onClick={openNew} className="w-full mt-5 h-14 rounded-2xl text-base font-medium shadow-md">
          <Plus className="h-5 w-5 mr-2" /> Cargar progreso
        </Button>

        <h2 className="font-display text-lg font-semibold mt-8 mb-3">Historial</h2>
        {loading ? (
          <div className="flex justify-center py-10"><Loader2 className="h-6 w-6 animate-spin text-primary" /></div>
        ) : entries.length === 0 ? (
          <p className="text-sm text-muted-foreground text-center py-8">Aún no cargaste progreso.</p>
        ) : (
          <div className="space-y-3">
            {entries.map((e) => (
              <EntryCard
                key={e.id}
                entry={e}
                token={token}
                onEdit={() => openEdit(e)}
                onDelete={() => setDeleteId(e.id)}
              />
            ))}
          </div>
        )}
      </div>

      {/* Modal de carga / edición */}
      <Dialog open={open} onOpenChange={(o) => !submitting && (setOpen(o), o || resetForm())}>
        <DialogContent className="max-w-md rounded-2xl">
          <DialogHeader>
            <DialogTitle className="font-display text-xl">
              {editingId ? "Editar check" : "Nuevo check de progreso"}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-medium mb-1.5 block">Peso (kg)</label>
              <Input
                type="number"
                inputMode="decimal"
                step="0.1"
                placeholder="65.5"
                value={weight}
                onChange={(e) => setWeight(e.target.value)}
                className="h-12 text-base rounded-xl"
              />
            </div>

            <div>
              <label className="text-sm font-medium mb-1.5 block">Fotos (hasta 3, opcionales)</label>
              <div className="grid grid-cols-3 gap-2">
                {(["Frente", "Lateral", "Espalda"] as const).map((label, i) => {
                  const ph = photos[i];
                  if (ph) {
                    return (
                      <div key={i} className="flex flex-col items-center">
                        <div className="relative aspect-square w-full rounded-xl overflow-hidden bg-muted">
                          <img
                            src={ph.kind === "existing" ? ph.url : ph.previewUrl}
                            alt={label}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removePhoto(i)}
                            className="absolute top-1 right-1 h-6 w-6 rounded-full bg-background/80 flex items-center justify-center"
                            aria-label={`Eliminar ${label}`}
                          >
                            <X className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <span className="mt-1.5 text-[11px] font-medium text-foreground">{label}</span>
                      </div>
                    );
                  }
                  return (
                    <div key={i} className="flex flex-col items-center">
                      <label className="aspect-square w-full rounded-xl border-2 border-dashed border-border flex flex-col items-center justify-center text-muted-foreground hover:border-primary cursor-pointer transition-colors">
                        <Camera className="h-5 w-5 mb-1" />
                        <span className="text-[10px]">Añadir</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) => onPickFiles(e.target.files, i)}
                        />
                      </label>
                      <span className="mt-1.5 text-[11px] font-medium text-muted-foreground">{label}</span>
                    </div>
                  );
                })}
              </div>
              <p className="text-[11px] text-muted-foreground mt-1.5">
                Podés elegir desde tu galería o tomar la foto en el momento.
              </p>
            </div>

            <div>
              <label className="text-sm font-medium mb-1.5 block">Nota (opcional)</label>
              <Textarea
                placeholder="¿Cómo te sentiste estas dos semanas?"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                rows={3}
                maxLength={500}
                className="rounded-xl resize-none"
              />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => { setOpen(false); resetForm(); }} disabled={submitting}>Cancelar</Button>
            <Button onClick={submit} disabled={submitting} className="min-w-[120px]">
              {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : "Guardar"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Confirmación de borrado */}
      <AlertDialog open={!!deleteId} onOpenChange={(o) => !o && setDeleteId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>¿Eliminar este check?</AlertDialogTitle>
            <AlertDialogDescription>
              Se borrará el peso, las fotos y la nota. Esta acción no se puede deshacer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={confirmDelete} className="bg-destructive text-destructive-foreground hover:bg-destructive/90">
              Eliminar
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Overlay de subida de fotos */}
      {uploadProgress && (
        <div className="fixed inset-0 z-[60] bg-background/80 backdrop-blur-sm flex items-center justify-center px-6">
          <div className="bg-card border border-border rounded-3xl shadow-studio-elevated p-7 max-w-xs w-full text-center">
            <div className="mx-auto w-14 h-14 rounded-full bg-primary/15 flex items-center justify-center mb-4">
              <Loader2 className="h-7 w-7 animate-spin text-primary" />
            </div>
            <p className="font-display text-lg font-semibold text-foreground">
              Subiendo {uploadProgress.total === 1 ? "foto" : "fotos"}…
            </p>
            <p className="text-sm text-muted-foreground mt-1">
              {uploadProgress.current} de {uploadProgress.total}
            </p>
            <div className="mt-4 h-2 rounded-full bg-muted overflow-hidden">
              <div
                className="h-full bg-primary transition-all duration-300"
                style={{
                  width: `${Math.max(8, (uploadProgress.current / uploadProgress.total) * 100)}%`,
                }}
              />
            </div>
            <p className="text-[11px] text-muted-foreground mt-3">
              No cierres la app hasta que termine.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function EntryCard({
  entry, token, onEdit, onDelete,
}: {
  entry: ProgressEntry; token: string; onEdit: () => void; onDelete: () => void;
}) {
  const [urls, setUrls] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    (async () => {
      const out: string[] = [];
      for (const p of entry.photo_paths) {
        const u = await signPhotoByToken(token, p);
        if (u) out.push(u);
      }
      if (alive) setUrls(out);
    })();
    return () => { alive = false; };
  }, [entry.id]);

  const date = useMemo(() => {
    const d = new Date(entry.date);
    return d.toLocaleDateString("es-AR", { day: "numeric", month: "long" });
  }, [entry.date]);

  return (
    <div className="rounded-2xl bg-card border border-border/60 p-4 shadow-studio">
      <div className="flex items-start justify-between gap-2">
        <div className="flex-1 min-w-0">
          <div className="flex items-baseline justify-between gap-2">
            <p className="font-display font-semibold capitalize">{date}</p>
            {entry.weight_kg !== null && (
              <p className="font-mono-data text-lg font-semibold text-primary">
                {entry.weight_kg.toFixed(1)} <span className="text-xs text-muted-foreground">kg</span>
              </p>
            )}
          </div>
          {entry.notes && (
            <p className="text-sm text-foreground/80 mt-1.5 leading-relaxed">{entry.notes}</p>
          )}
        </div>
      </div>

      {urls.length > 0 && (
        <div className="grid grid-cols-3 gap-2 mt-3">
          {urls.map((u, i) => (
            <a key={i} href={u} target="_blank" rel="noreferrer" className="block aspect-square rounded-lg overflow-hidden bg-muted">
              <img src={u} alt="" className="w-full h-full object-cover" loading="lazy" />
            </a>
          ))}
        </div>
      )}

      <div className="flex items-center justify-end gap-1 mt-3 pt-3 border-t border-border/40">
        <Button variant="ghost" size="sm" onClick={onEdit} className="h-8 text-muted-foreground hover:text-foreground">
          <Pencil className="h-3.5 w-3.5 mr-1.5" /> Editar
        </Button>
        <Button variant="ghost" size="sm" onClick={onDelete} className="h-8 text-muted-foreground hover:text-destructive">
          <Trash2 className="h-3.5 w-3.5 mr-1.5" /> Eliminar
        </Button>
      </div>
    </div>
  );
}
