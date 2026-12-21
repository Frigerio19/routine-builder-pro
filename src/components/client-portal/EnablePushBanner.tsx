import { useEffect, useState } from "react";
import { Bell, X, Loader2 } from "lucide-react";
import { motion, AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import {
  isPushSupported,
  currentPermissionStatus,
  getExistingSubscription,
  enableClientPush,
} from "@/lib/push";

interface Props {
  token: string;
}

const DISMISS_KEY = "push-banner-dismissed";

export default function EnablePushBanner({ token }: Props) {
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      if (!isPushSupported()) return;
      const perm = currentPermissionStatus();
      if (perm !== "default") return; // already granted/denied → no banner
      const sub = await getExistingSubscription();
      if (sub) return;
      const dismissedAt = Number(localStorage.getItem(DISMISS_KEY) || "0");
      // Re-show after 3 days if dismissed
      if (dismissedAt && Date.now() - dismissedAt < 3 * 24 * 60 * 60 * 1000) return;
      setShow(true);
    })();
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    const res = await enableClientPush(token);
    setBusy(false);
    if (res.ok) {
      toast.success("¡Notificaciones activadas! 🔔");
      setShow(false);
    } else if (res.reason === "denied") {
      toast.error("Permitilo desde la configuración del navegador");
      setShow(false);
    } else if (res.reason === "unsupported") {
      toast.error("Tu navegador no soporta notificaciones");
      setShow(false);
    } else {
      toast.error("No pudimos activar las notificaciones");
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now()));
    setShow(false);
  };

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -10 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -10 }}
          className="mx-4 mt-3 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/8 to-primary/4 p-4 flex items-start gap-3 shadow-sm"
        >
          <div className="h-9 w-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center shrink-0">
            <Bell className="h-4 w-4" />
          </div>
          <div className="flex-1 min-w-0">
            <p className="font-display font-semibold text-sm leading-tight">
              Activá notificaciones
            </p>
            <p className="text-xs text-muted-foreground mt-0.5 leading-snug">
              Recibí avisos cuando tu coach actualice tu rutina o confirme tu pago.
            </p>
            <div className="flex items-center gap-2 mt-2.5">
              <button
                onClick={handleEnable}
                disabled={busy}
                className="h-8 px-3 rounded-lg bg-primary text-primary-foreground text-xs font-medium hover:opacity-90 transition flex items-center gap-1.5"
              >
                {busy ? <Loader2 className="h-3 w-3 animate-spin" /> : <Bell className="h-3 w-3" />}
                Activar
              </button>
              <button
                onClick={handleDismiss}
                className="h-8 px-3 rounded-lg text-xs text-muted-foreground hover:bg-muted transition"
              >
                Ahora no
              </button>
            </div>
          </div>
          <button
            onClick={handleDismiss}
            className="text-muted-foreground hover:text-foreground transition shrink-0"
            aria-label="Cerrar"
          >
            <X className="h-4 w-4" />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
