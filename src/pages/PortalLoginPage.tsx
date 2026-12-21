import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { isNetworkLikeError } from "@/lib/store";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { toast } from "sonner";
import { Loader2 } from "lucide-react";

const STORAGE_TOKEN_KEY = "client-portal-token";
const STORAGE_PATH_KEY = "client-portal-start-path";

export default function PortalLoginPage() {
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  // Evita el "flash" del formulario cuando ya hay sesión guardada
  const [checkingSession, setCheckingSession] = useState(() => {
    try { return !!localStorage.getItem(STORAGE_TOKEN_KEY); } catch { return false; }
  });

  // Si ya hay un token guardado, entrar directo al portal
  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_TOKEN_KEY);
      if (saved) {
        navigate(`/c/${saved}`, { replace: true });
        return;
      }
    } catch {}
    setCheckingSession(false);
  }, [navigate]);

  if (checkingSession) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !password) {
      toast.error("Completá email y contraseña");
      return;
    }
    setLoading(true);
    try {
      const { data, error } = await supabase.rpc("verify_client_login", {
        _email: email.trim(),
        _password: password,
      });
      if (error) {
        if (isNetworkLikeError(error)) {
          console.error("verify_client_login network", error);
          toast.error("Problema de conexión. Probá de nuevo en unos segundos.");
          return;
        }
        throw error;
      }
      const result = data as { ok?: boolean; token?: string; error?: string };
      if (result?.error === "invalid_credentials") {
        toast.error("Email o contraseña incorrectos");
        return;
      }
      if (result?.error === "no_active_token") {
        toast.error("Tu acceso no está habilitado. Contactá a tu coach.");
        return;
      }
      if (!result?.ok || !result.token) {
        toast.error("No pudimos iniciar sesión");
        return;
      }
      localStorage.setItem(STORAGE_TOKEN_KEY, result.token);
      localStorage.setItem(STORAGE_PATH_KEY, `/c/${result.token}`);
      navigate(`/c/${result.token}`, { replace: true });
    } catch (err) {
      console.error(err);
      if (isNetworkLikeError(err)) {
        toast.error("Problema de conexión. Probá de nuevo en unos segundos.");
      } else {
        toast.error("Error al iniciar sesión");
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-6 py-10 bg-gradient-to-b from-background via-secondary/40 to-background relative overflow-hidden">
      {/* Decorative blurred orbs */}
      <div className="pointer-events-none absolute -top-32 -left-24 w-80 h-80 rounded-full bg-primary/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-32 -right-24 w-96 h-96 rounded-full bg-primary/10 blur-3xl" />

      <div className="w-full max-w-sm relative">
        {/* Brand mark */}
        <div className="flex justify-center mb-8">
          <div className="h-16 w-16 rounded-2xl bg-gradient-to-br from-primary to-primary/70 shadow-lg shadow-primary/30 flex items-center justify-center ring-1 ring-white/40">
            <span className="font-display italic text-2xl text-primary-foreground tracking-tight">
              JV
            </span>
          </div>
        </div>

        <div className="text-center mb-8">
          <p className="text-[11px] uppercase tracking-[0.22em] text-primary/80 mb-3 font-medium">
            Bienvenida
          </p>
          <h1 className="font-display text-4xl mb-3 leading-tight">
            Tu espacio,<br />
            <span className="italic text-primary">tu progreso.</span>
          </h1>
          <p className="text-sm text-muted-foreground leading-relaxed px-2">
            Accedé a tu plan personalizado y entrená con el acompañamiento de tu coach.
          </p>
        </div>

        <div className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 shadow-xl shadow-primary/5 p-6">
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">Email</Label>
              <Input
                id="email"
                type="email"
                placeholder="tu@email.com"
                autoComplete="email"
                autoCapitalize="off"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-12 rounded-xl bg-background/60"
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password" className="text-xs uppercase tracking-wider text-muted-foreground">Contraseña</Label>
              <Input
                id="password"
                type="password"
                placeholder="••••••••"
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-12 rounded-xl bg-background/60"
                required
              />
            </div>
            <Button
              type="submit"
              className="w-full h-12 rounded-xl text-base font-medium shadow-md shadow-primary/20"
              disabled={loading}
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Entrar a mi portal"}
            </Button>
          </form>
        </div>

        <p className="text-xs text-muted-foreground text-center mt-6 leading-relaxed px-4">
          ¿Todavía no tenés acceso? Pedile a tu coach que te envíe tu email y contraseña.
        </p>
      </div>
    </div>
  );
}
