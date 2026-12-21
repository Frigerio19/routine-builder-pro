import { Link } from "react-router-dom";
import { Button } from "@/components/ui/button";
import { CheckCircle2 } from "lucide-react";
import { useEffect } from "react";

export default function ThanksPage() {
  useEffect(() => { document.title = "¡Gracias! · Julieta Vigano"; }, []);

  return (
    <div className="min-h-screen bg-gradient-to-b from-background via-secondary/30 to-background flex items-center justify-center px-6 py-10">
      <div className="max-w-md text-center">
        <div className="h-16 w-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-6">
          <CheckCircle2 className="h-8 w-8 text-primary" />
        </div>
        <h1 className="font-display text-3xl md:text-4xl font-semibold mb-4 leading-tight">
          ¡Recibimos tu solicitud!
        </h1>
        <p className="text-muted-foreground mb-8 leading-relaxed">
          Julieta te va a contactar por WhatsApp o email en menos de 24 hs para
          coordinar los próximos pasos y enviarte tus datos de acceso.
        </p>
        <Link to="/">
          <Button variant="outline" className="rounded-xl h-11 px-6">Volver al inicio</Button>
        </Link>
      </div>
    </div>
  );
}
