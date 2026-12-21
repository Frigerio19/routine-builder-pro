import { useState, useEffect } from "react";
import { useSearchParams } from "react-router-dom";
import { getBrandSettings, saveBrandSettings } from "@/lib/store";
import { useBrand } from "@/contexts/BrandContext";
import { BrandSettings, DEFAULT_MUSCLE_GROUPS, DEFAULT_EXERCISE_CATEGORIES } from "@/types";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { Badge } from "@/components/ui/badge";
import { toast } from "sonner";
import { motion } from "framer-motion";
import { Palette, Image, FileText, Eye, Save, Sparkles, X, Plus, Dumbbell, CreditCard, Bell, Settings as SettingsIcon } from "lucide-react";
import CoachNotificationsCard from "@/components/CoachNotificationsCard";
import NotificationsSettings from "@/components/NotificationsSettings";

const DEFAULT_BRAND: BrandSettings = {
  brand_name: "Julieta Vigano Studio",
  subtitle: "Coaching OS",
  primary_color: "#B5838D",
  secondary_color: "#C4A0B0",
  footer_text: "Diseñado con ♥ por Julieta Vigano Studio",
  show_logo_pdf: true,
  show_subtitle_pdf: true,
};

export default function SettingsPage() {
  const [searchParams] = useSearchParams();
  const [settings, setSettings] = useState<BrandSettings>(DEFAULT_BRAND);
  const [loading, setLoading] = useState(true);
  const [newMuscle, setNewMuscle] = useState("");
  const [newCategory, setNewCategory] = useState("");
  const [newBetaName, setNewBetaName] = useState("");
  const [newSetLogName, setNewSetLogName] = useState("");
  const [tab, setTab] = useState<"general" | "notifications">(searchParams.get('tab') === 'notifications' ? 'notifications' : 'general');
  const { refresh } = useBrand();

  const betaNames = settings.beta_features?.membership_card?.beta_client_names ?? [];
  const membershipEnabledGlobal = settings.beta_features?.membership_card?.enabled ?? false;
  const setLogNames = settings.beta_features?.set_logging?.beta_client_names ?? [];
  const setLogEnabledGlobal = settings.beta_features?.set_logging?.enabled ?? false;


  const muscleGroups = settings.muscle_groups?.length ? settings.muscle_groups : [...DEFAULT_MUSCLE_GROUPS];
  const exerciseCategories = settings.exercise_categories?.length ? settings.exercise_categories : [...DEFAULT_EXERCISE_CATEGORIES];

  useEffect(() => {
    getBrandSettings().then(s => { setSettings(s); setLoading(false); });
  }, []);

  const handleSave = async () => {
    await saveBrandSettings(settings);
    await refresh();
    toast.success("Configuración guardada — cambios aplicados en toda la app");
  };

  const up = (partial: Partial<BrandSettings>) => setSettings(s => ({ ...s, ...partial }));

  const addMuscle = () => {
    const val = newMuscle.trim();
    if (!val || muscleGroups.includes(val)) return;
    up({ muscle_groups: [...muscleGroups, val] });
    setNewMuscle("");
  };
  const removeMuscle = (g: string) => up({ muscle_groups: muscleGroups.filter(x => x !== g) });

  const addCategory = () => {
    const val = newCategory.trim();
    if (!val || exerciseCategories.includes(val)) return;
    up({ exercise_categories: [...exerciseCategories, val] });
    setNewCategory("");
  };
  const removeCategory = (c: string) => up({ exercise_categories: exerciseCategories.filter(x => x !== c) });

  const setMembershipFlag = (partial: { enabled?: boolean; beta_client_names?: string[] }) => {
    const current = settings.beta_features?.membership_card ?? { enabled: false, beta_client_names: ["Fabri"] };
    up({
      beta_features: {
        ...settings.beta_features,
        membership_card: { ...current, ...partial },
      },
    });
  };
  const addBetaName = () => {
    const v = newBetaName.trim();
    if (!v || betaNames.some(n => n.toLowerCase() === v.toLowerCase())) return;
    setMembershipFlag({ beta_client_names: [...betaNames, v] });
    setNewBetaName("");
  };
  const removeBetaName = (n: string) => setMembershipFlag({ beta_client_names: betaNames.filter(x => x !== n) });

  const setSetLogFlag = (partial: { enabled?: boolean; beta_client_names?: string[] }) => {
    const current = settings.beta_features?.set_logging ?? { enabled: false, beta_client_names: ["Fabri"] };
    up({
      beta_features: {
        ...settings.beta_features,
        set_logging: { ...current, ...partial },
      },
    });
  };
  const addSetLogName = () => {
    const v = newSetLogName.trim();
    if (!v || setLogNames.some(n => n.toLowerCase() === v.toLowerCase())) return;
    setSetLogFlag({ beta_client_names: [...setLogNames, v] });
    setNewSetLogName("");
  };
  const removeSetLogName = (n: string) =>
    setSetLogFlag({ beta_client_names: setLogNames.filter(x => x !== n) });

  if (loading) return <div className="flex items-center justify-center py-20"><div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" /></div>;


  return (
    <div className="max-w-4xl">

      <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }}>
        <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
          <div>
            <h1 className="font-display text-2xl font-semibold">Configuración</h1>
            <p className="text-sm text-muted-foreground mt-0.5">Personaliza tu Studio y tus notificaciones</p>
          </div>
          {tab === "general" && (
            <Button onClick={handleSave} className="bg-primary text-primary-foreground hover:bg-primary/90 rounded-xl h-10 px-5 shadow-sm">
              <Save className="h-4 w-4 mr-2" /> Guardar cambios
            </Button>
          )}
        </div>

        <div className="inline-flex bg-secondary/40 rounded-2xl p-1 border border-border/40 mb-6">
          <button onClick={() => setTab("general")}
            className={`flex items-center gap-1.5 px-4 h-9 rounded-xl text-sm font-medium transition-all ${
              tab === "general" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}>
            <SettingsIcon className="h-3.5 w-3.5" /> General
          </button>
          <button onClick={() => setTab("notifications")}
            className={`flex items-center gap-1.5 px-4 h-9 rounded-xl text-sm font-medium transition-all ${
              tab === "notifications" ? "bg-card text-foreground shadow-sm" : "text-muted-foreground hover:text-foreground"
            }`}>
            <Bell className="h-3.5 w-3.5" /> Notificaciones
          </button>
        </div>

        {tab === "notifications" ? (
          <NotificationsSettings />
        ) : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 space-y-6">
            <CoachNotificationsCard />
            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <Image className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Identidad de marca</h2>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Nombre de marca</label>
                  <Input value={settings.brand_name} onChange={(e) => up({ brand_name: e.target.value })} className="h-10 rounded-xl bg-secondary/30 border-border/40" />
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Subtítulo</label>
                  <Input value={settings.subtitle || ""} onChange={(e) => up({ subtitle: e.target.value })} placeholder="Ej: Coaching OS, Personal Training..." className="h-10 rounded-xl bg-secondary/30 border-border/40" />
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">URL del logo</label>
                  <Input value={settings.logo_url || ""} onChange={(e) => up({ logo_url: e.target.value })} placeholder="https://..." className="h-10 rounded-xl bg-secondary/30 border-border/40" />
                  {settings.logo_url && (
                    <div className="mt-3 flex items-center gap-3 p-3 bg-secondary/20 rounded-xl">
                      <img src={settings.logo_url} alt="Logo preview" className="h-12 w-12 rounded-xl object-cover" />
                      <span className="text-xs text-muted-foreground">Vista previa del logo</span>
                    </div>
                  )}
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">URL de la web</label>
                  <Input value={settings.website_url || ""} onChange={(e) => up({ website_url: e.target.value })} placeholder="www.tusitio.com" className="h-10 rounded-xl bg-secondary/30 border-border/40" />
                  <p className="text-[11px] text-muted-foreground mt-1">Aparece en la portada del PDF exportado</p>
                </div>
              </div>
            </section>

            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <Palette className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Apariencia</h2>
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Color principal</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={settings.primary_color} onChange={(e) => up({ primary_color: e.target.value })} className="w-10 h-10 rounded-xl border border-border/40 cursor-pointer bg-transparent" />
                    <Input value={settings.primary_color} onChange={(e) => up({ primary_color: e.target.value })} className="h-10 rounded-xl bg-secondary/30 border-border/40 font-mono-data text-sm" />
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Color secundario</label>
                  <div className="flex items-center gap-2">
                    <input type="color" value={settings.secondary_color} onChange={(e) => up({ secondary_color: e.target.value })} className="w-10 h-10 rounded-xl border border-border/40 cursor-pointer bg-transparent" />
                    <Input value={settings.secondary_color} onChange={(e) => up({ secondary_color: e.target.value })} className="h-10 rounded-xl bg-secondary/30 border-border/40 font-mono-data text-sm" />
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <FileText className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Configuración del PDF</h2>
              </div>
              <div className="space-y-4">
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Texto pie de página</label>
                  <Textarea value={settings.footer_text} onChange={(e) => up({ footer_text: e.target.value })} className="rounded-xl bg-secondary/30 border-border/40" rows={2} />
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Subtítulo de portada</label>
                  <Input value={settings.cover_subtitle || ""} onChange={(e) => up({ cover_subtitle: e.target.value })} placeholder="Ej: Entrenamiento personalizado, Plan de trabajo..." className="h-10 rounded-xl bg-secondary/30 border-border/40" />
                  <p className="text-[11px] text-muted-foreground mt-1">Aparece debajo del nombre de marca en la portada del PDF</p>
                </div>
                <div className="flex items-center justify-between py-2">
                  <label className="text-sm text-foreground/70">Mostrar logo en PDF</label>
                  <Switch checked={settings.show_logo_pdf !== false} onCheckedChange={(v) => up({ show_logo_pdf: v })} />
                </div>
                <div className="flex items-center justify-between py-2">
                  <label className="text-sm text-foreground/70">Mostrar subtítulo en PDF</label>
                  <Switch checked={settings.show_subtitle_pdf !== false} onCheckedChange={(v) => up({ show_subtitle_pdf: v })} />
                </div>
              </div>
            </section>

            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <Dumbbell className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Grupos musculares y categorías</h2>
              </div>
              <div className="space-y-5">
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-2 block">Grupos musculares</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {muscleGroups.map(g => (
                      <Badge key={g} variant="secondary" className="gap-1 pr-1 text-xs">
                        {g}
                        <button onClick={() => removeMuscle(g)} className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"><X className="h-3 w-3" /></button>
                      </Badge>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input value={newMuscle} onChange={e => setNewMuscle(e.target.value)} onKeyDown={e => e.key === 'Enter' && addMuscle()} placeholder="Nuevo grupo muscular..." className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                    <Button variant="outline" size="sm" onClick={addMuscle} className="rounded-xl h-9 px-3 shrink-0"><Plus className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-2 block">Categorías de ejercicio</label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {exerciseCategories.map(c => (
                      <Badge key={c} variant="secondary" className="gap-1 pr-1 text-xs">
                        {c}
                        <button onClick={() => removeCategory(c)} className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"><X className="h-3 w-3" /></button>
                      </Badge>
                    ))}
                  </div>
                  <div className="flex gap-2">
                    <Input value={newCategory} onChange={e => setNewCategory(e.target.value)} onKeyDown={e => e.key === 'Enter' && addCategory()} placeholder="Nueva categoría..." className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                    <Button variant="outline" size="sm" onClick={addCategory} className="rounded-xl h-9 px-3 shrink-0"><Plus className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              </div>
            </section>

            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <CreditCard className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Membresía visible (beta)</h2>
              </div>
              <div className="space-y-5">
                <div className="flex items-start justify-between gap-4 py-1">
                  <div>
                    <p className="text-sm font-medium text-foreground/80">Activar para todos los clientes</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {membershipEnabledGlobal
                        ? "Todos los clientes ven la tarjeta de membresía en su portal."
                        : `En beta. Visible solo para: ${betaNames.join(", ") || "—"}`}
                    </p>
                  </div>
                  <Switch
                    checked={membershipEnabledGlobal}
                    onCheckedChange={(v) => setMembershipFlag({ enabled: v })}
                  />
                </div>

                {!membershipEnabledGlobal && (
                  <div>
                    <label className="text-sm font-medium text-foreground/70 mb-2 block">Clientes beta (por nombre)</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {betaNames.map(n => (
                        <Badge key={n} variant="secondary" className="gap-1 pr-1 text-xs">
                          {n}
                          <button onClick={() => removeBetaName(n)} className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"><X className="h-3 w-3" /></button>
                        </Badge>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input value={newBetaName} onChange={e => setNewBetaName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addBetaName()} placeholder="Nombre exacto del cliente..." className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                      <Button variant="outline" size="sm" onClick={addBetaName} className="rounded-xl h-9 px-3 shrink-0"><Plus className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                )}

                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Planes y precios</label>
                  <p className="text-[11px] text-muted-foreground mb-2">Se eligen al configurar la asesoría de cada clienta. El precio se puede ajustar por clienta.</p>
                  <div className="space-y-2">
                    {(settings.service_plans ?? []).map((pl, i) => {
                      const list = settings.service_plans ?? [];
                      const set = (patch: Partial<typeof pl>) => up({ service_plans: list.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
                      return (
                        <div key={pl.id} className="grid grid-cols-[1fr_auto] sm:grid-cols-[1fr_140px_130px_auto] gap-2 items-center rounded-xl border border-border/40 p-2">
                          <Input value={pl.name} onChange={(e) => set({ name: e.target.value })} placeholder="Nombre del plan" className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                          <Button variant="ghost" size="sm" className="h-9 px-2 sm:order-last" onClick={() => up({ service_plans: list.filter((_, j) => j !== i) })}><X className="h-4 w-4" /></Button>
                          <select
                            value={pl.cycle_unit === "day" ? "day" : String(pl.cycle_count)}
                            onChange={(e) => e.target.value === "day" ? set({ cycle_unit: "day", cycle_count: 30 }) : set({ cycle_unit: "month", cycle_count: Number(e.target.value) })}
                            className="h-9 rounded-xl border border-border/40 bg-secondary/30 px-2 text-sm"
                          >
                            <option value="1">Mensual</option><option value="2">Bimestral</option><option value="3">Trimestral</option>
                            <option value="6">Semestral</option><option value="12">Anual</option><option value="day">Días</option>
                          </select>
                          <Input type="number" value={pl.amount ?? ""} onChange={(e) => set({ amount: e.target.value ? Number(e.target.value) : null })} placeholder="Precio" className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                          {pl.cycle_unit === "day" && (
                            <Input type="number" value={pl.cycle_count} onChange={(e) => set({ cycle_count: Math.max(1, Number(e.target.value) || 1) })} placeholder="Días" className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                          )}
                        </div>
                      );
                    })}
                    <Button variant="outline" size="sm" className="rounded-xl" onClick={() => up({ service_plans: [...(settings.service_plans ?? []), { id: crypto.randomUUID(), name: "Nuevo plan", cycle_unit: "month", cycle_count: 1, amount: null }] })}>
                      <Plus className="h-3.5 w-3.5 mr-1" /> Agregar plan
                    </Button>
                  </div>
                </div>

                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Avisar "Por vencer" con cuántos días de anticipación</label>
                  <Input
                    type="number" min={0} max={60}
                    value={settings.due_soon_days ?? 7}
                    onChange={(e) => up({ due_soon_days: Math.max(0, Math.min(60, parseInt(e.target.value, 10) || 0)) })}
                    className="h-9 w-28 rounded-xl bg-secondary/30 border-border/40"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">Se usa en el dashboard, las fichas y la app de las clientas.</p>
                </div>

                <div>
                  <label className="text-sm font-medium text-foreground/70 mb-1.5 block">Instrucciones de pago</label>
                  <Textarea
                    value={settings.payment_instructions || ""}
                    onChange={(e) => up({ payment_instructions: e.target.value })}
                    placeholder="Ej: Alias: julivigano.mp · CBU: 0000000000 · O por Mercado Pago: link..."
                    rows={4}
                    className="rounded-xl bg-secondary/30 border-border/40"
                  />
                  <p className="text-[11px] text-muted-foreground mt-1">El cliente las verá al tocar "Notificar pago realizado".</p>
                </div>
              </div>
            </section>

            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <Dumbbell className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Registro de sets por ejercicio (beta)</h2>
              </div>
              <div className="space-y-5">
                <p className="text-[12px] text-muted-foreground leading-relaxed -mt-2">
                  El cliente puede anotar el <strong>peso</strong> y las <strong>repeticiones reales</strong> que hizo en cada set, directamente desde su portal. Al completar todos los sets, el ejercicio se marca solo como hecho. Se ve "Última vez" para motivar.
                </p>
                <div className="flex items-start justify-between gap-4 py-1">
                  <div>
                    <p className="text-sm font-medium text-foreground/80">Activar para todos los clientes</p>
                    <p className="text-[11px] text-muted-foreground mt-0.5">
                      {setLogEnabledGlobal
                        ? "Todos los clientes pueden registrar sus sets en cada ejercicio."
                        : `En beta. Visible solo para: ${setLogNames.join(", ") || "—"}`}
                    </p>
                  </div>
                  <Switch
                    checked={setLogEnabledGlobal}
                    onCheckedChange={(v) => setSetLogFlag({ enabled: v })}
                  />
                </div>

                {!setLogEnabledGlobal && (
                  <div>
                    <label className="text-sm font-medium text-foreground/70 mb-2 block">Clientes beta (por nombre)</label>
                    <div className="flex flex-wrap gap-1.5 mb-2">
                      {setLogNames.map(n => (
                        <Badge key={n} variant="secondary" className="gap-1 pr-1 text-xs">
                          {n}
                          <button onClick={() => removeSetLogName(n)} className="ml-0.5 rounded-full hover:bg-foreground/10 p-0.5"><X className="h-3 w-3" /></button>
                        </Badge>
                      ))}
                    </div>
                    <div className="flex gap-2">
                      <Input value={newSetLogName} onChange={e => setNewSetLogName(e.target.value)} onKeyDown={e => e.key === 'Enter' && addSetLogName()} placeholder="Nombre exacto del cliente..." className="h-9 rounded-xl bg-secondary/30 border-border/40 text-sm" />
                      <Button variant="outline" size="sm" onClick={addSetLogName} className="rounded-xl h-9 px-3 shrink-0"><Plus className="h-3.5 w-3.5" /></Button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          </div>


          <div className="space-y-6">
            <section className="bg-card rounded-2xl border border-border/40 p-6 shadow-studio sticky top-20">
              <div className="flex items-center gap-2.5 mb-5">
                <div className="h-8 w-8 rounded-lg bg-primary/8 flex items-center justify-center">
                  <Eye className="h-4 w-4 text-primary" />
                </div>
                <h2 className="font-display text-lg font-medium">Vista previa</h2>
              </div>
              <div className="mb-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-2">Header</p>
                <div className="rounded-xl border border-border/30 p-3 flex items-center gap-2.5 bg-secondary/20">
                  {settings.logo_url ? (
                    <img src={settings.logo_url} alt="" className="h-7 w-7 rounded-md object-cover" />
                  ) : (
                    <div className="h-7 w-7 rounded-md flex items-center justify-center" style={{ backgroundColor: settings.primary_color + '20' }}>
                      <span className="text-xs font-bold" style={{ color: settings.primary_color }}>{settings.brand_name?.charAt(0) || "S"}</span>
                    </div>
                  )}
                  <div>
                    <p className="font-display text-xs font-semibold leading-tight">{settings.brand_name || "Studio"}</p>
                    {settings.subtitle && <p className="text-[9px] text-muted-foreground leading-tight">{settings.subtitle}</p>}
                  </div>
                </div>
              </div>
              <div className="mb-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-2">Botón principal</p>
                <button className="w-full h-9 rounded-xl text-white text-xs font-medium transition-opacity hover:opacity-90" style={{ backgroundColor: settings.primary_color }}>
                  <Sparkles className="h-3 w-3 inline mr-1.5" /> Acción principal
                </button>
              </div>
              <div className="mb-4">
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-2">Acento</p>
                <div className="flex gap-2">
                  <div className="h-8 w-8 rounded-lg" style={{ backgroundColor: settings.primary_color }} />
                  <div className="h-8 w-8 rounded-lg" style={{ backgroundColor: settings.secondary_color }} />
                  <div className="h-8 w-8 rounded-lg" style={{ backgroundColor: settings.primary_color + '30' }} />
                  <div className="h-8 w-8 rounded-lg" style={{ backgroundColor: settings.secondary_color + '30' }} />
                </div>
              </div>
              <div>
                <p className="text-[10px] uppercase tracking-wider text-muted-foreground/50 mb-2">Pie de PDF</p>
                <div className="rounded-lg border border-border/30 p-2.5 bg-secondary/10">
                  <p className="text-[9px] text-muted-foreground text-center leading-relaxed">{settings.footer_text || "Texto del pie de página"}</p>
                </div>
              </div>
            </section>
          </div>
        </div>
        )}
      </motion.div>
    </div>
  );
}
