import { useEffect, useMemo, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Copy,
  RefreshCw,
  ExternalLink,
  Trash2,
  MessageCircle,
  Save,
  Eye,
  EyeOff,
  Check,
  Smartphone,
  KeyRound,
  ChevronDown,
} from "lucide-react";
import { createAccessToken, getAccessToken, regenerateAccessToken, revokeAccessToken, ClientAccessToken } from "@/lib/store";
import { supabase } from "@/integrations/supabase/client";
import { toast } from "sonner";

interface Props {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  clientId: string;
  clientName: string;
  clientEmail?: string | null;
}

export default function ShareAccessDialog({ open, onOpenChange, clientId, clientName, clientEmail }: Props) {
  const [token, setToken] = useState<ClientAccessToken | null>(null);
  const [loading, setLoading] = useState(false);
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [hasCredentials, setHasCredentials] = useState(false);
  const [savingCreds, setSavingCreds] = useState(false);
  const [showBackup, setShowBackup] = useState(false);

  const getPublicBase = (): string => {
    return import.meta.env.VITE_APP_URL || window.location.origin;
  };

  const installUrl = `${getPublicBase()}/descargar`;
  const directUrl = token ? `${getPublicBase()}/c/${token.token}` : "";

  const firstName = clientName.trim().split(/\s+/)[0] || clientName;

  const accessMessage = useMemo(() => {
    const pass = loginPassword || "(la contraseña que te compartí)";
    return `¡Hola ${firstName}! Te paso el acceso a tu app de entrenamiento personalizada 💪✨

📲 1. Instalá la app en tu celular desde este link:
${installUrl}

🔐 2. Abrí la app desde el ícono e ingresá con tus datos:
📧 Email: ${loginEmail || "(tu email)"}
🔑 Contraseña: ${pass}

Ahí vas a ver tu rutina siempre actualizada. ¡Cualquier duda me escribís!`;
  }, [firstName, installUrl, loginEmail, loginPassword]);

  useEffect(() => {
    if (!open) return;
    (async () => {
      setLoading(true);
      setShowBackup(false);
      let t = await getAccessToken(clientId);
      if (!t) t = await createAccessToken(clientId);
      setToken(t);
      try {
        const { data } = await supabase.rpc("get_client_login_email", { _client_id: clientId });
        if (data) {
          setLoginEmail(data as string);
          setHasCredentials(true);
        } else {
          setLoginEmail(clientEmail?.trim() || "");
          setHasCredentials(false);
        }
        setLoginPassword("");
        setShowPassword(false);
      } catch {}
      setLoading(false);
    })();
  }, [open, clientId, clientEmail]);

  const generatePassword = () => {
    const chars = "abcdefghijkmnopqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
    let p = "";
    for (let i = 0; i < 10; i++) p += chars[Math.floor(Math.random() * chars.length)];
    setLoginPassword(p);
    setShowPassword(true);
  };

  const saveCredentials = async () => {
    if (!loginEmail.trim() || !loginPassword) {
      toast.error("Completá email y contraseña (mín. 6 caracteres)");
      return;
    }
    if (loginPassword.length < 6) {
      toast.error("La contraseña debe tener al menos 6 caracteres");
      return;
    }
    setSavingCreds(true);
    try {
      const { data, error } = await supabase.rpc("set_client_credentials", {
        _client_id: clientId,
        _email: loginEmail.trim(),
        _password: loginPassword,
      });
      if (error) throw error;
      const res = data as { ok?: boolean; error?: string };
      if (res?.error === "email_taken") {
        toast.error("Ese email ya está en uso por otra clienta");
        return;
      }
      if (res?.error) {
        toast.error("No se pudieron guardar las credenciales");
        return;
      }
      setHasCredentials(true);
      toast.success("Acceso guardado · ya podés compartirlo");
    } catch (e) {
      console.error(e);
      toast.error("Error al guardar");
    } finally {
      setSavingCreds(false);
    }
  };

  const copyAccess = () => {
    navigator.clipboard.writeText(accessMessage);
    toast.success("Acceso completo copiado");
  };

  const sendWhatsApp = () => {
    window.open(`https://wa.me/?text=${encodeURIComponent(accessMessage)}`, "_blank");
  };

  const copyDirect = () => {
    navigator.clipboard.writeText(directUrl);
    toast.success("Link web copiado");
  };

  const regenerate = async () => {
    if (!confirm("¿Generar un nuevo link web? El anterior dejará de funcionar.")) return;
    setLoading(true);
    const t = await regenerateAccessToken(clientId);
    setToken(t);
    setLoading(false);
    toast.success("Nuevo link web generado");
  };

  const revoke = async () => {
    if (!token) return;
    if (!confirm("¿Revocar el acceso? El link web dejará de funcionar.")) return;
    setLoading(true);
    await revokeAccessToken(token.id);
    setToken(null);
    setLoading(false);
    onOpenChange(false);
    toast.success("Acceso revocado");
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Acceso de {clientName}</DialogTitle>
          <DialogDescription>
            Instala la app y entra con su email y contraseña. Copiá el mensaje y mandáselo.
          </DialogDescription>
        </DialogHeader>

        {loading ? (
          <div className="py-10 flex justify-center">
            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
          </div>
        ) : (
          <div className="space-y-5">
            {/* Paso 1 · instalación */}
            <div className="rounded-xl border border-border bg-muted/30 p-4 space-y-2">
              <div className="flex items-center gap-2">
                <span className="h-6 w-6 shrink-0 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center">
                  1
                </span>
                <Smartphone className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Instalar la app</h3>
              </div>
              <div className="flex gap-2">
                <Input value={installUrl} readOnly className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                <Button size="icon" variant="outline" onClick={() => window.open(installUrl, "_blank")} title="Abrir">
                  <ExternalLink className="h-4 w-4" />
                </Button>
              </div>
              <p className="text-xs text-muted-foreground">
                Este link le muestra el paso a paso para dejar el ícono en su celular.
              </p>
            </div>

            {/* Paso 2 · credenciales */}
            <div className="rounded-xl border border-border p-4 space-y-3">
              <div className="flex items-center gap-2">
                <span className="h-6 w-6 shrink-0 rounded-full bg-primary/15 text-primary text-xs font-semibold flex items-center justify-center">
                  2
                </span>
                <KeyRound className="h-4 w-4 text-primary" />
                <h3 className="text-sm font-semibold">Su email y contraseña</h3>
                {hasCredentials && (
                  <span className="ml-auto inline-flex items-center gap-1 text-[10px] uppercase tracking-wide font-semibold px-2 py-0.5 rounded-full bg-accent text-accent-foreground">
                    <Check className="h-3 w-3" /> Activo
                  </span>
                )}
              </div>

              <div className="space-y-2">
                <Label htmlFor="cred-email" className="text-xs">Email</Label>
                <Input
                  id="cred-email"
                  type="email"
                  autoCapitalize="off"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                  placeholder="email@cliente.com"
                />
              </div>

              <div className="space-y-2">
                <Label htmlFor="cred-pass" className="text-xs">
                  Contraseña{" "}
                  {hasCredentials && !loginPassword && (
                    <span className="text-muted-foreground font-normal">(dejá vacío para mantener la actual)</span>
                  )}
                </Label>
                <div className="flex gap-2">
                  <div className="relative flex-1">
                    <Input
                      id="cred-pass"
                      type={showPassword ? "text" : "password"}
                      value={loginPassword}
                      onChange={(e) => setLoginPassword(e.target.value)}
                      placeholder={hasCredentials ? "•••••••" : "Mínimo 6 caracteres"}
                      className="pr-9"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  <Button type="button" variant="outline" size="sm" onClick={generatePassword} title="Generar contraseña">
                    <RefreshCw className="h-3.5 w-3.5 mr-1" /> Generar
                  </Button>
                </div>
              </div>

              <Button onClick={saveCredentials} disabled={savingCreds} size="sm" className="w-full">
                <Save className="h-3.5 w-3.5 mr-2" />
                {savingCreds ? "Guardando..." : hasCredentials ? "Actualizar acceso" : "Guardar acceso"}
              </Button>
            </div>

            {/* Paso 3 · mensaje listo */}
            <div className="space-y-3">
              <h3 className="text-sm font-semibold">Mensaje listo para enviar</h3>
              <div className="rounded-lg bg-muted/40 p-3 text-xs whitespace-pre-wrap text-muted-foreground max-h-44 overflow-y-auto">
                {accessMessage}
              </div>
              {!loginPassword && hasCredentials && (
                <p className="text-xs text-muted-foreground">
                  Generá y guardá una contraseña nueva si querés que se incluya escrita en el mensaje.
                </p>
              )}
              {!hasCredentials && (
                <p className="text-xs text-amber-600 dark:text-amber-500 font-medium">
                  Primero generá y guardá la contraseña (paso 2) para poder compartir el acceso.
                </p>
              )}
              <Button
                className="w-full bg-[#25D366] hover:bg-[#1ebe5a] text-white"
                onClick={sendWhatsApp}
                disabled={!loginEmail || !hasCredentials}
              >
                <MessageCircle className="h-4 w-4 mr-2" /> Enviar por WhatsApp
              </Button>
              <Button variant="outline" className="w-full" onClick={copyAccess} disabled={!loginEmail || !hasCredentials}>
                <Copy className="h-4 w-4 mr-2" /> Copiar acceso completo
              </Button>
            </div>

            {/* Link web de emergencia */}
            <div className="pt-3 border-t border-border">
              <button
                type="button"
                onClick={() => setShowBackup((v) => !v)}
                className="w-full flex items-center justify-between text-xs text-muted-foreground hover:text-foreground"
              >
                <span>Link web de emergencia (sin app)</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${showBackup ? "rotate-180" : ""}`} />
              </button>

              {showBackup && (
                <div className="mt-3 space-y-2">
                  {token ? (
                    <>
                      <div className="flex gap-2">
                        <Input value={directUrl} readOnly className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
                        <Button size="icon" variant="outline" onClick={copyDirect} title="Copiar">
                          <Copy className="h-4 w-4" />
                        </Button>
                        <Button size="icon" variant="outline" onClick={() => window.open(directUrl, "_blank")} title="Abrir">
                          <ExternalLink className="h-4 w-4" />
                        </Button>
                      </div>
                      <p className="text-xs text-muted-foreground leading-relaxed">
                        Usalo solo si no puede instalar la app o quiere ver la rutina desde una computadora. Entra sin
                        contraseña, así que no lo compartas por defecto.
                      </p>
                      <div className="flex gap-2">
                        <Button variant="outline" size="sm" onClick={regenerate} className="flex-1">
                          <RefreshCw className="h-3.5 w-3.5 mr-2" /> Regenerar
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={revoke}
                          className="flex-1 text-destructive hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5 mr-2" /> Revocar
                        </Button>
                      </div>
                    </>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      className="w-full"
                      onClick={async () => {
                        setLoading(true);
                        const t = await createAccessToken(clientId);
                        setToken(t);
                        setLoading(false);
                      }}
                    >
                      Generar link web
                    </Button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
