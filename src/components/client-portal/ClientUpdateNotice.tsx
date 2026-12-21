import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Check, ClipboardList, Dumbbell, Loader2, Sparkles, Timer } from "lucide-react";
import { AlertDialog, AlertDialogContent, AlertDialogDescription, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { acceptClientUpdate, CLIENT_UPDATE_RELEASE, getClientUpdateAccepted } from "@/lib/clientUpdates";

const updates = [
  { icon: ClipboardList, title: "Tu plan completo, de un vistazo", text: "Mirá todos los días y ejercicios antes de empezar." },
  { icon: Dumbbell, title: "Entrená paso a paso", text: "Tocá «Empezar entrenamiento» y avanzá ejercicio por ejercicio, anotando tus sets, repeticiones y peso. Si no lleva carga, dejá el peso vacío." },
  { icon: Timer, title: "Tu tiempo y cómo te sentiste", text: "El contador corre desde que empezás. Al finalizar, se guarda tu tiempo total y podés contarle a Juli cómo te sentiste o qué te costó más." },
];

export default function ClientUpdateNotice({ token }: { token: string }) {
  const queryClient = useQueryClient();
  const queryKey = ["client-update-accepted", CLIENT_UPDATE_RELEASE, token];
  const status = useQuery({ queryKey, queryFn: () => getClientUpdateAccepted(token), staleTime: Infinity });
  const acceptance = useMutation({
    mutationFn: () => acceptClientUpdate(token),
    onSuccess: (accepted) => queryClient.setQueryData(queryKey, accepted),
  });

  return (
    <AlertDialog open={status.data === false}>
      <AlertDialogContent
        className="w-[calc(100%-2rem)] max-w-md max-h-[85dvh] overflow-y-auto rounded-3xl p-6 gap-5"
        onEscapeKeyDown={(event) => event.preventDefault()}
      >
        <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Sparkles className="h-6 w-6" aria-hidden="true" />
        </div>
        <div className="space-y-2">
          <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-primary">Novedades para vos</p>
          <AlertDialogTitle className="font-display text-2xl">Tu app se actualizó</AlertDialogTitle>
          <AlertDialogDescription>Mejoras para acompañarte en cada entrenamiento.</AlertDialogDescription>
        </div>
        <div className="space-y-5">
          {updates.map(({ icon: Icon, title, text }) => (
            <div key={title} className="flex gap-3">
              <Icon className="mt-0.5 h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <div className="space-y-1">
                <h3 className="text-sm font-semibold">{title}</h3>
                <p className="text-xs leading-relaxed text-muted-foreground">{text}</p>
              </div>
            </div>
          ))}
        </div>
        {acceptance.isError && <p role="alert" className="text-xs text-destructive">No se pudo guardar. Revisá tu conexión y tocá Aceptar de nuevo.</p>}
        <Button className="h-12 w-full rounded-xl" disabled={acceptance.isPending} onClick={() => acceptance.mutate()}>
          {acceptance.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
          {acceptance.isPending ? "Guardando…" : "Aceptar"}
        </Button>
        <p className="text-center text-[10px] text-muted-foreground">Una vez que aceptes, no volveremos a mostrarte este aviso.</p>
      </AlertDialogContent>
    </AlertDialog>
  );
}