import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { motion, AnimatePresence } from "framer-motion";
import { Mail, Phone, Check, X, Inbox, Loader2 } from "lucide-react";

interface Signup {
  id: string;
  name: string;
  email: string;
  phone: string;
  notes: string | null;
  status: string;
  created_at: string;
}

export default function SignupRequestsPanel() {
  const navigate = useNavigate();
  const [signups, setSignups] = useState<Signup[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = async () => {
    const { data, error } = await supabase
      .from("client_signups")
      .select("id, name, email, phone, notes, status, created_at")
      .eq("status", "pending")
      .order("created_at", { ascending: false });
    if (error) { console.error(error); setLoading(false); return; }
    setSignups((data || []) as Signup[]);
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const accept = async (s: Signup) => {
    setBusyId(s.id);
    try {
      const { data, error } = await supabase.rpc("accept_signup", { _signup_id: s.id });
      if (error) throw error;
      const r = data as { ok?: boolean; client_id?: string; error?: string };
      if (r?.error) { toast.error("No se pudo aceptar"); return; }
      toast.success(`Cliente "${s.name}" creada. Compartile sus datos de acceso.`);
      await load();
      if (r.client_id) navigate(`/clients/${r.client_id}`);
    } catch (e) {
      console.error(e);
      toast.error("Error al aceptar");
    } finally {
      setBusyId(null);
    }
  };

  const reject = async (s: Signup) => {
    if (!confirm(`Rechazar la solicitud de ${s.name}?`)) return;
    setBusyId(s.id);
    try {
      const { error } = await supabase.rpc("reject_signup", { _signup_id: s.id });
      if (error) throw error;
      toast.success("Solicitud rechazada");
      await load();
    } catch (e) {
      console.error(e);
      toast.error("Error al rechazar");
    } finally {
      setBusyId(null);
    }
  };

  if (loading) return null;
  if (signups.length === 0) return null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mb-10"
    >
      <div className="flex items-center gap-2 mb-3">
        <h2 className="font-display text-lg font-medium text-foreground/80">
          Solicitudes nuevas
        </h2>
        <span className="text-xs bg-primary/15 text-primary rounded-full px-2 py-0.5 font-medium">
          {signups.length}
        </span>
      </div>
      <div className="bg-card rounded-2xl border border-primary/20 overflow-hidden shadow-studio">
        <AnimatePresence>
          {signups.map((s, i) => (
            <motion.div
              key={s.id}
              layout
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0, height: 0 }}
              className={`p-4 ${i < signups.length - 1 ? "border-b border-border/30" : ""}`}
            >
              <div className="flex items-start justify-between gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2 mb-1.5">
                    <Inbox className="h-3.5 w-3.5 text-primary/70 shrink-0" />
                    <p className="font-medium text-foreground truncate">{s.name}</p>
                    <span className="text-[10px] text-muted-foreground/60 shrink-0">
                      {new Date(s.created_at).toLocaleDateString("es-AR", { day: "2-digit", month: "short" })}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex items-center gap-1"><Mail className="h-3 w-3" />{s.email}</span>
                    <span className="flex items-center gap-1"><Phone className="h-3 w-3" />{s.phone}</span>
                  </div>
                  {s.notes && (
                    <p className="text-xs text-muted-foreground/80 mt-2 italic">"{s.notes}"</p>
                  )}
                </div>
                <div className="flex gap-1.5 shrink-0">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => reject(s)}
                    disabled={busyId === s.id}
                    className="h-8 w-8 p-0 rounded-lg"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => accept(s)}
                    disabled={busyId === s.id}
                    className="h-8 rounded-lg bg-primary text-primary-foreground hover:bg-primary/90"
                  >
                    {busyId === s.id ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <><Check className="h-3.5 w-3.5 mr-1" /> Aceptar</>}
                  </Button>
                </div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </motion.div>
  );
}
