import { useState, useEffect, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { z } from "zod";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "sonner";
import { Loader2, ArrowLeft, Sparkles, CheckCircle2 } from "lucide-react";

const schema = z.object({
  name: z.string().trim().min(2, "Tu nombre es muy corto").max(80),
  email: z.string().trim().email("Email inválido").max(200),
  phone: z.string().trim().min(6, "Teléfono muy corto").max(30),
  notes: z.string().trim().max(500).optional().or(z.literal("")),
});

type PlanInfo = {
  id: string;
  name: string;
  price: string;
  period: string;
  badge?: string;
  perMonth?: string;
  savings?: string;
};

const PLANS: Record<string, PlanInfo> = {
  mensual: {
    id: "mensual",
    name: "Plan Mensual",
    price: "$50.000",
    period: "por mes",
  },
  trimestral: {
    id: "trimestral",
    name: "Plan Trimestral",
    price: "$120.000",
    period: "por 3 meses",
    badge: "Mejor valor",
    perMonth: "$40.000 / mes",
    savings: "Ahorrás $30.000",
  },
};

export default function SignupPage() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const planId = searchParams.get("plan") || "";
  const selectedPlan = useMemo(() => PLANS[planId] || null, [planId]);

  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});

  useEffect(() => {
    document.title = "Registro · Julieta Vigano";
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrors({});
    const parsed = schema.safeParse({ name, email, phone, notes });
    if (!parsed.success) {
      const errs: Record<string, string> = {};
      parsed.error.issues.forEach((i) => { errs[i.path[0] as string] = i.message; });
      setErrors(errs);
      return;
    }
    setLoading(true);
    try {
      const planNote = selectedPlan
        ? `[Plan elegido: ${selectedPlan.name} — ${selectedPlan.price} ${selectedPlan.period}]`
        : "";
      const combinedNotes = [planNote, parsed.data.notes].filter(Boolean).join("\n\n");
      const { data, error } = await supabase.rpc("submit_signup", {
        _name: parsed.data.name,
        _email: parsed.data.email,
        _phone: parsed.data.phone,
        _notes: combinedNotes || null,
      });
      if (error) throw error;
      const r = data as { ok?: boolean; error?: string; duplicate?: boolean };
      if (r?.error) {
        toast.error("No pudimos enviar tu solicitud. Revisá los datos.");
        return;
      }
      navigate("/gracias", { replace: true });
    } catch (err) {
      console.error(err);
      toast.error("Error al enviar. Probá de nuevo en un momento.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/30 to-background px-6 py-10">
      <div className="max-w-md mx-auto">
        <Link to="/" className="inline-flex items-center text-sm text-muted-foreground hover:text-foreground mb-8">
          <ArrowLeft className="h-4 w-4 mr-1.5" /> Volver
        </Link>

        <div className="mb-8">
          <p className="text-[11px] uppercase tracking-[0.22em] text-primary mb-3 font-medium">Empezá hoy</p>
          <h1 className="font-display text-3xl md:text-4xl font-semibold leading-tight mb-3">
            Contame de vos
          </h1>
          <p className="text-muted-foreground text-sm leading-relaxed">
            Completá tus datos y te contacto para armar tu plan personalizado.
          </p>
        </div>

        {/* Plan seleccionado */}
        {selectedPlan && (
          <div className="mb-5 rounded-2xl border border-primary/40 bg-gradient-to-br from-primary/10 via-card to-card p-5 shadow-md shadow-primary/10 relative overflow-hidden">
            <div className="absolute -top-12 -right-12 h-32 w-32 rounded-full bg-primary/20 blur-2xl pointer-events-none" />
            <div className="relative">
              <div className="flex items-center justify-between mb-2">
                <p className="text-[10px] uppercase tracking-[0.22em] text-primary font-semibold flex items-center gap-1.5">
                  <CheckCircle2 className="h-3 w-3" /> Plan seleccionado
                </p>
                {selectedPlan.badge && (
                  <span className="inline-flex items-center gap-1 text-[10px] uppercase tracking-wider bg-primary text-primary-foreground px-2 py-0.5 rounded-full font-semibold">
                    <Sparkles className="h-2.5 w-2.5" />
                    {selectedPlan.badge}
                  </span>
                )}
              </div>
              <h2 className="font-display text-xl font-semibold tracking-tight">
                {selectedPlan.name}
              </h2>
              <div className="flex items-baseline gap-2 mt-1">
                <span className="font-display text-2xl font-semibold text-primary">
                  {selectedPlan.price}
                </span>
                <span className="text-xs text-muted-foreground uppercase tracking-wider">
                  {selectedPlan.period}
                </span>
              </div>
              {selectedPlan.perMonth && (
                <p className="text-xs text-foreground/70 mt-1">
                  Equivale a <span className="font-medium text-foreground">{selectedPlan.perMonth}</span>
                </p>
              )}
              {selectedPlan.savings && (
                <p className="text-xs text-primary mt-1 font-medium">{selectedPlan.savings}</p>
              )}
              <Link
                to="/#servicios"
                className="text-[11px] text-muted-foreground hover:text-primary underline underline-offset-2 mt-3 inline-block"
              >
                Cambiar de plan
              </Link>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className="bg-card/80 backdrop-blur rounded-2xl border border-border/60 p-6 space-y-4 shadow-md">
          <div className="space-y-2">
            <Label htmlFor="name" className="text-xs uppercase tracking-wider text-muted-foreground">Nombre completo</Label>
            <Input id="name" value={name} onChange={(e) => setName(e.target.value)} className="h-12 rounded-xl" required maxLength={80} />
            {errors.name && <p className="text-xs text-destructive">{errors.name}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="email" className="text-xs uppercase tracking-wider text-muted-foreground">Email</Label>
            <Input id="email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} className="h-12 rounded-xl" required maxLength={200} />
            {errors.email && <p className="text-xs text-destructive">{errors.email}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="phone" className="text-xs uppercase tracking-wider text-muted-foreground">Teléfono / WhatsApp</Label>
            <Input id="phone" type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="h-12 rounded-xl" required maxLength={30} placeholder="+54 9 ..." />
            {errors.phone && <p className="text-xs text-destructive">{errors.phone}</p>}
          </div>
          <div className="space-y-2">
            <Label htmlFor="notes" className="text-xs uppercase tracking-wider text-muted-foreground">Algo más que quieras contarme <span className="normal-case text-muted-foreground/60">(opcional)</span></Label>
            <Textarea id="notes" value={notes} onChange={(e) => setNotes(e.target.value)} className="rounded-xl min-h-[80px]" maxLength={500} />
          </div>
          <Button type="submit" className="w-full h-12 rounded-xl text-base font-medium" disabled={loading}>
            {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : selectedPlan ? `Enviar y elegir ${selectedPlan.name}` : "Enviar mi solicitud"}
          </Button>
          <p className="text-[11px] text-muted-foreground text-center pt-1">
            Te respondo en menos de 24 hs.
          </p>
        </form>
      </div>
    </div>
  );
}
