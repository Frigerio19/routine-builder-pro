import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Button } from "@/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";
import {
  ArrowRight,
  Sparkles,
  HeartHandshake,
  Dumbbell,
  CheckCircle2,
  Video,
  MessageCircle,
  LineChart,
  Calendar,
  Smartphone,
  Star,
  HelpCircle,
} from "lucide-react";
import { useEffect, useState } from "react";

const faqs = [
  {
    q: "¿Cómo es el alta como clienta?",
    a: "Completás el formulario de registro con tus datos básicos. Yo recibo tu solicitud, te contacto por WhatsApp para conocerte, coordinar el pago y activar tu cuenta. Luego te envío tu usuario y contraseña para entrar a la app.",
  },
  {
    q: "¿Cómo funciona la app?",
    a: "Es una app móvil exclusiva (PWA) que instalás en tu celular. Ahí tenés tu rutina semanal, videos demostrativos de cada ejercicio, registro de cargas y seguimiento de tu progreso. Funciona offline una vez cargada.",
  },
  {
    q: "¿Cómo es el seguimiento?",
    a: "Te acompaño de forma directa por WhatsApp para resolver dudas, ajustar cargas y motivarte. Cada mes revisamos tu progreso y adaptamos la rutina según cómo venís avanzando.",
  },
  {
    q: "¿Necesito ir a un gimnasio?",
    a: "No es obligatorio. Adapto la rutina al lugar donde entrenes: gimnasio, casa o al aire libre. Solo necesito saber qué elementos tenés disponibles.",
  },
  {
    q: "¿Qué pasa si no tengo experiencia?",
    a: "No importa tu nivel. La rutina arranca desde donde estás vos y progresa a tu ritmo. Cada ejercicio tiene su video explicativo para que aprendas la técnica correcta.",
  },
  {
    q: "¿Puedo cambiar de plan más adelante?",
    a: "Sí. Podés empezar con el mensual y pasar al trimestral cuando quieras, o renovar como prefieras. Sin permanencia.",
  },
  {
    q: "¿Cómo se paga?",
    a: "Por transferencia bancaria o Mercado Pago. Te paso los datos cuando confirmamos tu plan.",
  },
];

const programIncludes = [
  "Rutina 100% personalizada según tu objetivo",
  "Acompañamiento integral y seguimiento real",
  "App móvil exclusiva con tu plan siempre a mano",
  "Videos demostrativos de cada ejercicio",
  "Soporte directo por mensaje con Juli",
  "Ajustes y progresión según tu avance",
];

type Plan = {
  id: string;
  name: string;
  tagline: string;
  price: number;
  period: string;
  cta: string;
  badge?: string;
  savings?: string;
  perMonth?: number;
  highlight?: boolean;
};

const plans: Plan[] = [
  {
    id: "mensual",
    name: "Plan Mensual",
    tagline: "Empezá tu transformación",
    price: 50000,
    period: "por mes",
    cta: "Quiero el plan mensual",
  },
  {
    id: "trimestral",
    name: "Plan Trimestral",
    tagline: "El que más resultados da",
    price: 120000,
    period: "por 3 meses",
    badge: "Mejor valor",
    savings: "Ahorrás $30.000",
    perMonth: 40000,
    highlight: true,
    cta: "Quiero el plan trimestral",
  },
];

const stats = [
  { value: "+200", label: "Mujeres entrenando" },
  { value: "5★", label: "Experiencia" },
  { value: "100%", label: "Personalizado" },
];

const formatPrice = (n: number) =>
  "$" + n.toLocaleString("es-AR", { maximumFractionDigits: 0 });

export default function LandingPage() {
  useEffect(() => {
    document.title = "Julieta Vigano · Entrenamiento personalizado para mujeres";
    const desc = document.querySelector('meta[name="description"]');
    const content =
      "Plan de entrenamiento personalizado con acompañamiento real. Mujeres que transforman mujeres.";
    if (desc) desc.setAttribute("content", content);
    else {
      const m = document.createElement("meta");
      m.name = "description";
      m.content = content;
      document.head.appendChild(m);
    }
  }, []);

  return (
    <div className="min-h-screen bg-background text-foreground overflow-x-hidden">
      {/* Top bar */}
      <header className="px-6 md:px-12 py-5 flex items-center justify-between sticky top-0 z-30 backdrop-blur-md bg-background/70 border-b border-border/30">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-gradient-to-br from-primary to-primary/70 flex items-center justify-center shadow-sm">
            <span className="font-display italic text-lg text-primary-foreground">JV</span>
          </div>
          <span className="font-display text-lg font-semibold tracking-tight hidden sm:inline">
            Julieta Vigano
          </span>
        </div>
        <div className="flex items-center gap-2">
          <Link to="/portal-login">
            <Button variant="ghost" className="rounded-xl text-sm">
              Ya soy clienta
            </Button>
          </Link>
          <Link to="/registro">
            <Button className="rounded-xl text-sm bg-primary text-primary-foreground hover:bg-primary/90">
              Quiero empezar
            </Button>
          </Link>
        </div>
      </header>

      {/* Hero */}
      <section className="relative px-6 md:px-12 pt-12 pb-20 max-w-5xl mx-auto">
        <div className="absolute -top-20 -right-20 h-72 w-72 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
        <div className="absolute top-40 -left-20 h-64 w-64 rounded-full bg-accent/30 blur-3xl pointer-events-none" />

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          className="relative"
        >
          <p className="text-[11px] uppercase tracking-[0.25em] text-primary mb-5 font-medium">
            Entrenamiento personalizado
          </p>
          <h1 className="font-display text-4xl md:text-6xl font-semibold leading-[1.05] tracking-tight mb-6">
            Tu cuerpo,
            <br />
            <span className="italic text-primary">tu proceso, tu tiempo.</span>
          </h1>
          <p className="text-lg md:text-xl text-muted-foreground max-w-xl leading-relaxed mb-8">
            Un plan de entrenamiento pensado para vos, con seguimiento real y la
            libertad de entrenar donde quieras.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/registro">
              <Button className="rounded-xl h-12 px-6 text-base bg-primary text-primary-foreground hover:bg-primary/90 shadow-md shadow-primary/20">
                Empezar ahora <ArrowRight className="h-4 w-4 ml-2" />
              </Button>
            </Link>
            <a href="#servicios">
              <Button variant="outline" className="rounded-xl h-12 px-6 text-base border-border/60">
                Ver servicios
              </Button>
            </a>
          </div>

          {/* Stats strip */}
          <div className="mt-12 grid grid-cols-3 gap-3 max-w-md">
            {stats.map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-card/60 backdrop-blur border border-border/40 px-4 py-3"
              >
                <div className="font-display text-2xl font-semibold text-primary">{s.value}</div>
                <div className="text-[11px] text-muted-foreground mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        </motion.div>
      </section>

      {/* Servicios interactivos */}
      <section
        id="servicios"
        className="px-6 md:px-12 py-20 bg-gradient-to-b from-secondary/40 via-background to-secondary/20"
      >
        <div className="max-w-6xl mx-auto">
          <div className="mb-12 md:text-center">
            <p className="text-[11px] uppercase tracking-[0.25em] text-primary mb-3 font-medium">
              Planes
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-semibold mb-3 tracking-tight">
              Elegí cómo querés <span className="italic text-primary">empezar</span>
            </h2>
            <p className="text-muted-foreground max-w-xl md:mx-auto">
              Un único programa integral. Vos elegís el compromiso que mejor te
              acompaña.
            </p>
          </div>

          {/* Pricing cards */}
          <div className="grid md:grid-cols-2 gap-6 md:gap-8 max-w-4xl mx-auto">
            {plans.map((p, idx) => {
              const isHi = !!p.highlight;
              return (
                <motion.div
                  key={p.id}
                  initial={{ opacity: 0, y: 18 }}
                  whileInView={{ opacity: 1, y: 0 }}
                  viewport={{ once: true, margin: "-60px" }}
                  transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                  className={`relative rounded-3xl overflow-hidden border transition-all ${
                    isHi
                      ? "bg-gradient-to-br from-card via-card to-primary/5 border-primary/50 shadow-2xl shadow-primary/20 md:scale-[1.03]"
                      : "bg-card border-border/50 shadow-lg shadow-primary/5"
                  }`}
                >
                  {isHi && (
                    <>
                      <div className="absolute -top-24 -right-24 h-48 w-48 rounded-full bg-primary/20 blur-3xl pointer-events-none" />
                      <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-primary via-primary/80 to-primary" />
                    </>
                  )}

                  <div className="relative p-7 md:p-9">
                    {/* Badge */}
                    {p.badge && (
                      <div className="flex justify-center mb-5">
                        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-[0.18em] bg-primary text-primary-foreground px-3 py-1.5 rounded-full font-semibold shadow-md shadow-primary/30">
                          <Sparkles className="h-3 w-3" />
                          {p.badge}
                        </span>
                      </div>
                    )}

                    {/* Header */}
                    <div className="text-center mb-6">
                      <h3 className="font-display text-2xl md:text-[28px] font-semibold tracking-tight mb-1">
                        {p.name}
                      </h3>
                      <p className="text-sm text-muted-foreground italic">{p.tagline}</p>
                    </div>

                    {/* Price */}
                    <div className="text-center mb-6 pb-6 border-b border-border/40">
                      <div className="flex items-baseline justify-center gap-1">
                        <span
                          className={`font-display font-semibold tracking-tight ${
                            isHi ? "text-5xl md:text-6xl text-primary" : "text-4xl md:text-5xl"
                          }`}
                        >
                          {formatPrice(p.price)}
                        </span>
                      </div>
                      <p className="text-xs text-muted-foreground mt-2 uppercase tracking-wider">
                        {p.period}
                      </p>
                      {p.perMonth && (
                        <p className="text-sm text-foreground/80 mt-3">
                          Equivale a{" "}
                          <span className="font-semibold text-primary">
                            {formatPrice(p.perMonth)}
                          </span>{" "}
                          / mes
                        </p>
                      )}
                      {p.savings && (
                        <div className="inline-flex items-center gap-1.5 mt-3 px-3 py-1 rounded-full bg-primary/10 text-primary text-xs font-medium">
                          <Sparkles className="h-3 w-3" />
                          {p.savings}
                        </div>
                      )}
                    </div>

                    {/* Includes */}
                    <p className="text-[11px] uppercase tracking-[0.22em] text-muted-foreground mb-4 font-medium text-center">
                      Todo incluido
                    </p>
                    <ul className="space-y-3 mb-8">
                      {programIncludes.map((item) => (
                        <li key={item} className="flex items-start gap-3">
                          <div
                            className={`h-5 w-5 rounded-full flex items-center justify-center shrink-0 mt-0.5 ${
                              isHi ? "bg-primary text-primary-foreground" : "bg-primary/15 text-primary"
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                          </div>
                          <span className="text-sm text-foreground/90 leading-relaxed">
                            {item}
                          </span>
                        </li>
                      ))}
                    </ul>

                    {/* CTA */}
                    <Link to={`/registro?plan=${p.id}`} className="block">
                      <Button
                        className={`w-full rounded-xl h-12 text-base font-medium ${
                          isHi
                            ? "bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/30"
                            : "bg-foreground text-background hover:bg-foreground/90"
                        }`}
                      >
                        {p.cta} <ArrowRight className="h-4 w-4 ml-2" />
                      </Button>
                    </Link>
                  </div>
                </motion.div>
              );
            })}
          </div>

          {/* Pequeños iconos extra */}
          <div className="mt-12 grid grid-cols-2 md:grid-cols-4 gap-3 max-w-4xl mx-auto">
            {[
              { icon: Video, label: "Videos HD" },
              { icon: MessageCircle, label: "Soporte directo" },
              { icon: LineChart, label: "Progreso medible" },
              { icon: Calendar, label: "Ajustes mensuales" },
            ].map((f) => (
              <div
                key={f.label}
                className="flex items-center gap-3 rounded-xl bg-card/60 border border-border/40 px-4 py-3 hover:border-primary/40 hover:bg-card transition-colors"
              >
                <f.icon className="h-4 w-4 text-primary" />
                <span className="text-sm text-foreground/80">{f.label}</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Testimonio */}
      <section className="px-6 md:px-12 py-20">
        <div className="max-w-3xl mx-auto text-center">
          <div className="flex justify-center gap-1 mb-5">
            {[...Array(5)].map((_, i) => (
              <Star key={i} className="h-4 w-4 fill-primary text-primary" />
            ))}
          </div>
          <p className="font-display text-2xl md:text-3xl leading-snug italic text-foreground/90 mb-6">
            "Por primera vez siento que entreno con un plan pensado para mí, no
            una rutina genérica. Cambió mi cuerpo y mi confianza."
          </p>
          <p className="text-sm text-muted-foreground">— Cami R., 8 meses con Juli</p>
        </div>
      </section>

      {/* FAQ */}
      <section id="faq" className="px-6 md:px-12 py-20 bg-secondary/20">
        <div className="max-w-3xl mx-auto">
          <div className="mb-10 md:text-center">
            <p className="text-[11px] uppercase tracking-[0.25em] text-primary mb-3 font-medium">
              FAQ
            </p>
            <h2 className="font-display text-3xl md:text-5xl font-semibold mb-3 tracking-tight">
              Preguntas <span className="italic text-primary">frecuentes</span>
            </h2>
            <p className="text-muted-foreground">
              Todo lo que necesitás saber antes de empezar.
            </p>
          </div>

          <Accordion type="single" collapsible className="space-y-3">
            {faqs.map((f, i) => (
              <AccordionItem
                key={i}
                value={`faq-${i}`}
                className="border border-border/50 rounded-2xl px-5 bg-card/60 backdrop-blur data-[state=open]:border-primary/40 data-[state=open]:shadow-md data-[state=open]:shadow-primary/5 transition-all"
              >
                <AccordionTrigger className="text-left font-medium text-base hover:no-underline py-5">
                  <span className="flex items-center gap-3">
                    <HelpCircle className="h-4 w-4 text-primary shrink-0" />
                    {f.q}
                  </span>
                </AccordionTrigger>
                <AccordionContent className="text-muted-foreground leading-relaxed text-sm pl-7 pb-5">
                  {f.a}
                </AccordionContent>
              </AccordionItem>
            ))}
          </Accordion>
        </div>
      </section>



      {/* CTA final */}
      <section className="px-6 md:px-12 py-20 bg-gradient-to-b from-secondary/40 to-background">
        <div className="max-w-2xl mx-auto text-center">
          <Sparkles className="h-8 w-8 text-primary mx-auto mb-4" />
          <h2 className="font-display text-3xl md:text-5xl font-semibold mb-5 tracking-tight">
            Listo para <span className="italic text-primary">empezar</span>?
          </h2>
          <p className="text-muted-foreground mb-8 text-lg">
            Dejame tus datos y nos ponemos en contacto para arrancar.
          </p>
          <Link to="/registro">
            <Button className="rounded-xl h-12 px-8 text-base bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25">
              Quiero mi plan personalizado <ArrowRight className="h-4 w-4 ml-2" />
            </Button>
          </Link>
        </div>
      </section>

      <footer className="px-6 md:px-12 py-8 border-t border-border/40 text-center text-xs text-muted-foreground">
        Mujeres que transforman mujeres ✦ © {new Date().getFullYear()} Julieta Vigano
      </footer>
    </div>
  );
}
