import { useEffect, useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Apple, Download, Share, Plus, Smartphone, Check, Loader2, Lock, Mail, Home } from "lucide-react";
import { toast } from "sonner";
import { useNavigate } from "react-router-dom";

type Device = "ios" | "android" | "desktop";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

function detectDevice(): Device {
  if (typeof navigator === "undefined") return "desktop";
  const ua = navigator.userAgent.toLowerCase();
  if (/iphone|ipad|ipod/.test(ua) || (ua.includes("mac") && "ontouchend" in document)) {
    return "ios";
  }
  if (/android/.test(ua)) return "android";
  return "desktop";
}

function isStandalone(): boolean {
  if (typeof window === "undefined") return false;
  return (
    window.matchMedia?.("(display-mode: standalone)")?.matches ||
    // @ts-expect-error iOS legacy
    window.navigator.standalone === true
  );
}

export default function InstallPage() {
  const [device, setDevice] = useState<Device>("desktop");
  const [installed, setInstalled] = useState(false);
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [installing, setInstalling] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    setDevice(detectDevice());
    setInstalled(isStandalone());

    const onPrompt = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
      setShowConfirmation(true);
      toast.success("¡App instalada!");
    };

    window.addEventListener("beforeinstallprompt", onPrompt as EventListener);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt as EventListener);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  // Set page title
  useEffect(() => {
    const prev = document.title;
    document.title = "Descargá Juli Vigano App";
    return () => { document.title = prev; };
  }, []);

  const handleInstall = async () => {
    if (!deferred) {
      toast.info("Abrí el menú del navegador y elegí 'Instalar app' o 'Añadir a pantalla principal'.");
      return;
    }
    setInstalling(true);
    try {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === "accepted") {
        toast.success("Instalando…");
        setShowConfirmation(true);
      }
      setDeferred(null);
    } finally {
      setInstalling(false);
    }
  };

  const handleDone = () => {
    if (isStandalone()) {
      navigate("/portal-login");
    } else {
      setShowConfirmation(false);
      toast.info("Buscá el ícono JV en tu pantalla principal para abrir la app.");
    }
  };

  const deviceLabel = useMemo(() => {
    if (device === "ios") return "iPhone · iPad";
    if (device === "android") return "Android";
    return "Computadora";
  }, [device]);

  if (showConfirmation || installed) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-background via-secondary/30 to-background relative overflow-hidden flex items-center justify-center px-6">
        <div className="pointer-events-none absolute -top-32 -left-24 w-80 h-80 rounded-full bg-primary/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />

        <div className="relative max-w-sm w-full">
          <div className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 shadow-xl shadow-primary/5 p-8 text-center">
            <div className="h-16 w-16 mx-auto mb-5 rounded-full bg-primary/15 flex items-center justify-center ring-1 ring-primary/20">
              <Check className="h-8 w-8 text-primary" />
            </div>

            <h2 className="font-display text-2xl mb-3 leading-tight">
              ¡Listo! <span className="italic text-primary">Ya está instalada</span>
            </h2>

            <p className="text-sm text-muted-foreground mb-8 leading-relaxed">
              Abrí la app desde el ícono <span className="font-medium text-foreground italic">JV</span> en tu pantalla principal.
            </p>

            <ol className="text-left space-y-4 mb-8">
              <li className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-medium shrink-0">
                  1
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-1.5">
                    <Home className="h-3.5 w-3.5 text-primary" />
                    Buscá el ícono JV
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">En tu pantalla principal o escritorio.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-medium shrink-0">
                  2
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-1.5">
                    <Mail className="h-3.5 w-3.5 text-primary" />
                    Ingresá tu email
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">El que te envió tu coach.</p>
                </div>
              </li>
              <li className="flex items-start gap-3">
                <div className="h-8 w-8 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-medium shrink-0">
                  3
                </div>
                <div className="flex-1">
                  <p className="text-sm font-medium flex items-center gap-1.5">
                    <Lock className="h-3.5 w-3.5 text-primary" />
                    Ingresá tu contraseña
                  </p>
                  <p className="text-xs text-muted-foreground mt-0.5">La que te compartieron.</p>
                </div>
              </li>
            </ol>

            <Button
              onClick={handleDone}
              className="w-full h-12 rounded-xl text-base font-medium shadow-md shadow-primary/20"
            >
              {isStandalone() ? "Iniciar sesión" : "Entendido"}
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/30 to-background relative overflow-hidden">
      {/* Decorative blurred orbs */}
      <div className="pointer-events-none absolute -top-32 -left-24 w-80 h-80 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />

      <div className="relative max-w-md mx-auto px-6 py-12 md:py-16">
        {/* Brand mark */}
        <div className="flex justify-center mb-6">
          <div className="h-20 w-20 rounded-3xl bg-gradient-to-br from-primary to-primary/70 shadow-xl shadow-primary/30 flex items-center justify-center ring-1 ring-white/40">
            <span className="font-display italic text-3xl text-primary-foreground tracking-tight">
              JV
            </span>
          </div>
        </div>

        {/* Header */}
        <div className="text-center mb-10">
          <p className="text-[11px] uppercase tracking-[0.22em] text-primary/80 mb-3 font-medium">
            Disponible ahora
          </p>
          <h1 className="font-display text-4xl md:text-5xl mb-3 leading-tight">
            Descargá<br />
            <span className="italic text-primary">Juli Vigano App</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed px-4">
            Tu entrenamiento personalizado, siempre con vos.
          </p>
        </div>

        {/* Device divider */}
        <div className="flex items-center gap-3 mb-6">
          <div className="flex-1 h-px bg-border/60" />
          <p className="text-[10px] uppercase tracking-[0.22em] text-muted-foreground">
            Detectamos · {deviceLabel}
          </p>
          <div className="flex-1 h-px bg-border/60" />
        </div>

        {/* Primary card — depends on device */}
        {device === "ios" && <IOSCard />}
        {device === "android" && (
          <AndroidCard onInstall={handleInstall} canPrompt={!!deferred} installing={installing} />
        )}
        {device === "desktop" && (
          <DesktopCard onInstall={handleInstall} canPrompt={!!deferred} installing={installing} />
        )}

        {/* Secondary devices (collapsed look) */}
        <div className="mt-4 space-y-3">
          {device !== "ios" && <SecondaryHint device="ios" />}
          {device !== "android" && <SecondaryHint device="android" />}
        </div>

        <p className="text-[11px] text-muted-foreground text-center mt-8 leading-relaxed px-4">
          Una vez instalada, abrí la app desde tu pantalla principal e iniciá sesión con el acceso que te envió tu coach.
        </p>
      </div>
    </div>
  );
}

/* ------------------------ Cards per device ------------------------ */

function IOSCard() {
  return (
    <div className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 shadow-xl shadow-primary/5 p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="h-11 w-11 rounded-xl bg-foreground/90 text-background flex items-center justify-center">
          <Apple className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg leading-tight">iPhone &amp; iPad</h2>
          <p className="text-xs text-muted-foreground">Instalá en 3 pasos desde Safari</p>
        </div>
      </div>

      <ol className="space-y-3">
        <Step n={1} icon={<Share className="h-4 w-4" />}>
          Tocá el ícono <span className="font-medium text-foreground">Compartir</span> en la barra de Safari.
        </Step>
        <Step n={2} icon={<Plus className="h-4 w-4" />}>
          Elegí <span className="font-medium text-foreground">"Añadir a pantalla principal"</span>.
        </Step>
        <Step n={3} icon={<Check className="h-4 w-4" />}>
          Confirmá tocando <span className="font-medium text-foreground">"Añadir"</span>. ¡Listo!
        </Step>
      </ol>

      <div className="mt-5 rounded-xl bg-secondary/60 px-4 py-3 text-[11px] text-muted-foreground leading-relaxed">
        Si abriste este link desde Instagram o WhatsApp, primero tocá los <span className="font-medium">···</span> y elegí "Abrir en Safari".
      </div>
    </div>
  );
}

function AndroidCard({ onInstall, canPrompt, installing }: { onInstall: () => void; canPrompt: boolean; installing: boolean }) {
  return (
    <div className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 shadow-xl shadow-primary/5 p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="h-11 w-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
          <Smartphone className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg leading-tight">Android</h2>
          <p className="text-xs text-muted-foreground">Instalá la app en tu dispositivo</p>
        </div>
      </div>

      <Button
        onClick={onInstall}
        disabled={installing}
        className="w-full h-14 rounded-xl text-base font-medium shadow-md shadow-primary/20"
      >
        {installing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <Download className="h-5 w-5 mr-2" />
            Instalar Juli Vigano App
          </>
        )}
      </Button>

      {!canPrompt && (
        <div className="mt-4 rounded-xl bg-secondary/60 px-4 py-3 text-[11px] text-muted-foreground leading-relaxed">
          Si no se abre el diálogo, tocá el menú <span className="font-medium">⋮</span> de Chrome y elegí <span className="font-medium">"Instalar app"</span> o <span className="font-medium">"Añadir a pantalla principal"</span>.
        </div>
      )}
    </div>
  );
}

function DesktopCard({ onInstall, canPrompt, installing }: { onInstall: () => void; canPrompt: boolean; installing: boolean }) {
  return (
    <div className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 shadow-xl shadow-primary/5 p-6">
      <div className="flex items-center gap-3 mb-5">
        <div className="h-11 w-11 rounded-xl bg-primary/15 text-primary flex items-center justify-center">
          <Download className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-display text-lg leading-tight">Computadora</h2>
          <p className="text-xs text-muted-foreground">Instalá la app en tu escritorio</p>
        </div>
      </div>

      <Button
        onClick={onInstall}
        disabled={installing}
        className="w-full h-14 rounded-xl text-base font-medium shadow-md shadow-primary/20"
      >
        {installing ? (
          <Loader2 className="h-5 w-5 animate-spin" />
        ) : (
          <>
            <Download className="h-5 w-5 mr-2" />
            Instalar app
          </>
        )}
      </Button>

      {!canPrompt && (
        <div className="mt-4 rounded-xl bg-secondary/60 px-4 py-3 text-[11px] text-muted-foreground leading-relaxed">
          Si no aparece el diálogo, buscá el ícono <span className="font-medium">⊕ Instalar</span> en la barra de direcciones del navegador.
        </div>
      )}
    </div>
  );
}

function SecondaryHint({ device }: { device: "ios" | "android" }) {
  const isIOS = device === "ios";
  return (
    <div className="rounded-xl border border-border/60 bg-card/40 backdrop-blur px-4 py-3 flex items-center gap-3">
      <div className="h-9 w-9 rounded-lg bg-secondary/80 text-foreground/80 flex items-center justify-center shrink-0">
        {isIOS ? <Apple className="h-4 w-4" /> : <Smartphone className="h-4 w-4" />}
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-xs font-medium">{isIOS ? "iPhone · iPad" : "Android"}</p>
        <p className="text-[11px] text-muted-foreground leading-snug">
          {isIOS
            ? "Abrí este link en Safari → Compartir → Añadir a pantalla principal."
            : "Abrí en Chrome → menú ⋮ → Instalar app."}
        </p>
      </div>
    </div>
  );
}

function Step({ n, icon, children }: { n: number; icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <li className="flex items-start gap-3">
      <div className="h-7 w-7 rounded-full bg-primary/15 text-primary flex items-center justify-center text-xs font-medium shrink-0 mt-0.5">
        {n}
      </div>
      <div className="flex-1 text-sm text-muted-foreground leading-relaxed pt-1">
        <span className="inline-flex items-center gap-1.5 mr-1 text-foreground/70">{icon}</span>
        {children}
      </div>
    </li>
  );
}
