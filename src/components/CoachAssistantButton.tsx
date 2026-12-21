import { lazy, Suspense, useState } from "react";
import { MessageCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/components/ui/sheet";

// The chat pulls in a markdown renderer; load it only when the coach opens it.
const CoachAssistant = lazy(() => import("@/components/CoachAssistant"));

export default function CoachAssistantButton() {
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="ghost" size="sm" className="gap-2" aria-label="Abrir asistente">
          <MessageCircle className="h-5 w-5" />
          <span className="hidden sm:inline">Asistente</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
        <SheetTitle className="sr-only">Asistente</SheetTitle>
        <SheetDescription className="sr-only">Chat para consultar y pedir acciones sobre tus alumnas</SheetDescription>
        <Suspense fallback={<div className="p-6 text-sm text-muted-foreground">Abriendo…</div>}>
          {open && <CoachAssistant />}
        </Suspense>
      </SheetContent>
    </Sheet>
  );
}
