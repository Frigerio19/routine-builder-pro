import { useEffect, useState } from "react";
import { Bell, BellOff, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  isPushSupported,
  currentPermissionStatus,
  getExistingSubscription,
  enableCoachPush,
  disableCoachPush,
} from "@/lib/push";

export default function CoachNotificationsCard() {
  const [supported, setSupported] = useState(true);
  const [enabled, setEnabled] = useState(false);
  const [denied, setDenied] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = async () => {
    if (!isPushSupported()) { setSupported(false); return; }
    const perm = currentPermissionStatus();
    setDenied(perm === "denied");
    const sub = await getExistingSubscription();
    setEnabled(!!sub && perm === "granted");
  };

  useEffect(() => { refresh(); }, []);

  const handleEnable = async () => {
    setBusy(true);
    const res = await enableCoachPush();
    setBusy(false);
    if (res.ok) {
      toast.success("Notificaciones activadas ✨");
      refresh();
    } else if (res.reason === "denied") {
      toast.error("Permitilo desde la configuración del navegador");
      setDenied(true);
    } else if (res.reason === "unsupported") {
      toast.error("Tu navegador no soporta notificaciones");
      setSupported(false);
    } else {
      toast.error("No pudimos activar las notificaciones");
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    await disableCoachPush();
    setBusy(false);
    toast.success("Notificaciones desactivadas");
    refresh();
  };

  return (
    <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
      <div className="flex items-center gap-2.5 mb-4">
        <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
          <Bell className="h-4 w-4 text-primary" />
        </div>
        <h2 className="font-display text-lg font-medium">Notificaciones</h2>
      </div>

      <p className="text-sm text-muted-foreground leading-relaxed mb-4">
        Recibí avisos en este dispositivo cuando un cliente notifique un pago o complete un entrenamiento.
      </p>

      {!supported ? (
        <div className="rounded-xl bg-muted/40 border border-border/40 p-3 text-xs text-muted-foreground">
          Este navegador no soporta notificaciones push.
        </div>
      ) : denied && !enabled ? (
        <div className="rounded-xl bg-amber-500/10 border border-amber-500/30 p-3 text-xs text-amber-700 dark:text-amber-400">
          Las notificaciones están bloqueadas. Habilitalas desde la configuración del navegador y recargá la página.
        </div>
      ) : enabled ? (
        <div className="flex items-center justify-between gap-3 rounded-xl bg-emerald-500/8 border border-emerald-500/25 px-4 py-3">
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles className="h-4 w-4 text-emerald-600 shrink-0" />
            <span className="text-sm font-medium text-emerald-700 dark:text-emerald-400">Activas en este dispositivo</span>
          </div>
          <Button onClick={handleDisable} disabled={busy} variant="outline" size="sm" className="rounded-lg h-8 text-xs shrink-0">
            {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <><BellOff className="h-3 w-3 mr-1" /> Desactivar</>}
          </Button>
        </div>
      ) : (
        <Button onClick={handleEnable} disabled={busy} className="rounded-xl h-10 px-5">
          {busy ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Bell className="h-4 w-4 mr-2" />}
          Activar notificaciones
        </Button>
      )}

      <p className="text-[11px] text-muted-foreground mt-3 leading-relaxed">
        Tip: si usás la app en celu y compu, activá en cada uno. Las notificaciones llegan a todos los dispositivos activos.
      </p>
    </section>
  );
}
