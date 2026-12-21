import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CalendarClock, CircleDollarSign, PauseCircle, PlayCircle, RotateCcw, UserRound } from "lucide-react";
import type { ChatStatus } from "ai";
import { Conversation, ConversationContent, ConversationScrollButton } from "@/components/ai-elements/conversation";
import { Message, MessageContent, MessageResponse } from "@/components/ai-elements/message";
import { PromptInput, PromptInputFooter, PromptInputSubmit, PromptInputTextarea } from "@/components/ai-elements/prompt-input";
import { Shimmer } from "@/components/ai-elements/shimmer";
import { Tool, ToolContent, ToolHeader, ToolInput } from "@/components/ai-elements/tool";
import { Button } from "@/components/ui/button";
import { useAuth } from "@/contexts/AuthContext";
import { UserFacingError, userFacingMessage } from "@/lib/session";
import { useBrand } from "@/contexts/BrandContext";
import {
  previewProposal,
  runAssistantAction,
  streamAssistant,
  type AssistantMessage,
  type AssistantPart,
  type ProposalPart,
} from "@/lib/assistant";

const SUGGESTIONS = [
  "¿Quiénes vencen esta semana?",
  "¿Quién entrenó estos días y qué comentó?",
  "¿Qué alumnas no tienen rutina?",
];

const TOOL_TITLE: Record<string, string> = {
  get_client_detail: "Ficha de la alumna",
  get_recent_activity: "Actividad reciente",
  propose_action: "Propuesta de acción",
};

const TOOL_STATE = { running: "input-available", done: "output-available", error: "output-error" } as const;

const PROPOSAL_COPY = {
  suspend: { title: "Pausar el acceso de", confirm: "Pausar acceso", icon: PauseCircle },
  reactivate: { title: "Reactivar a", confirm: "Reactivar", icon: PlayCircle },
  register_payment: { title: "Registrar pago de", confirm: "Registrar pago", icon: CircleDollarSign },
} as const;

function load(key: string): AssistantMessage[] {
  if (typeof window === "undefined") return [];
  try {
    const saved = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(saved) ? saved : [];
  } catch {
    return [];
  }
}

function AssistantMark({ className = "h-9 w-9 text-base" }: { className?: string }) {
  const { brand } = useBrand();
  if (brand.logo_url) {
    return <img src={brand.logo_url} alt="" className={`${className} rounded-full object-cover border border-border`} />;
  }
  return (
    <span className={`${className} rounded-full bg-primary text-primary-foreground font-display font-semibold flex items-center justify-center shrink-0`}>
      {brand.brand_name.trim().charAt(0).toUpperCase() || "J"}
    </span>
  );
}

function ProposalCard({ part, onResolve }: { part: ProposalPart; onResolve: (patch: Partial<ProposalPart>) => void }) {
  const copy = PROPOSAL_COPY[part.action];
  const Icon = copy.icon;
  const [running, setRunning] = useState(false);
  const pending = part.status === "pending";
  const preview = useQuery({
    queryKey: ["assistant-proposal", part.id, part.action, part.client_id, part.amount],
    queryFn: () => previewProposal(part),
    enabled: pending,
  });

  const confirm = async (restart = false) => {
    setRunning(true);
    try {
      const r = await runAssistantAction(restart ? { ...part, restart: true } : part);
      onResolve({ status: r.ok ? "done" : "failed", result: r.message });
    } catch {
      onResolve({ status: "failed", result: "No se pudo completar. Probá de nuevo." });
    } finally {
      setRunning(false);
    }
  };

  return (
    <div className="rounded-lg border border-border bg-card p-3 text-sm space-y-2" data-testid="assistant-proposal">
      <div className="flex items-center gap-2 font-medium">
        <Icon className="h-4 w-4 text-primary shrink-0" />
        <span>{copy.title} {part.client_name}</span>
      </div>
      {pending ? (
        <>
          <p className="text-muted-foreground">
            {preview.isLoading ? "Calculando…" : preview.isError ? "No se pudo calcular el detalle." : preview.data?.detail}
          </p>
          {preview.data?.warning && <p className="text-destructive text-xs">{preview.data.warning}</p>}
          <div className="flex flex-wrap gap-2 pt-1">
            {preview.data?.overdue ? (
              <>
                <Button size="sm" onClick={() => confirm(true)} disabled={running}>
                  {running ? "Aplicando…" : "Reiniciar desde hoy"}
                </Button>
                {preview.data.overdue.canPay && (
                  <Button size="sm" variant="outline" onClick={() => onResolve({ action: "register_payment" })} disabled={running}>
                    Registrar pago
                  </Button>
                )}
              </>
            ) : (
              <Button size="sm" onClick={() => confirm()} disabled={running || preview.isLoading || preview.isError || preview.data?.blocked}>
                {running ? "Aplicando…" : copy.confirm}
              </Button>
            )}
            <Button size="sm" variant="ghost" onClick={() => onResolve({ status: "cancelled" })} disabled={running}>
              Cancelar
            </Button>
          </div>
        </>
      ) : (
        <p className={part.status === "failed" ? "text-destructive" : "text-muted-foreground"}>
          {part.status === "cancelled" ? "Cancelada. No se cambió nada." : part.result}
        </p>
      )}
    </div>
  );
}

export default function CoachAssistant() {
  const { user } = useAuth();
  const { brand } = useBrand();
  const storageKey = `jv-assistant:${user?.id ?? "anon"}`;
  const [messages, setMessages] = useState<AssistantMessage[]>(() => load(storageKey));
  const [status, setStatus] = useState<ChatStatus>("ready");
  const abortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);

  const update = useCallback(
    (fn: (prev: AssistantMessage[]) => AssistantMessage[]) => {
      setMessages((prev) => {
        const next = fn(prev);
        try { window.localStorage.setItem(storageKey, JSON.stringify(next.slice(-60))); } catch { /* storage full or blocked */ }
        return next;
      });
    },
    [storageKey],
  );

  const focusInput = useCallback(() => rootRef.current?.querySelector("textarea")?.focus(), []);
  useEffect(() => { if (status === "ready") focusInput(); }, [status, focusInput]);
  useEffect(() => () => abortRef.current?.abort(), []);

  const patchAssistant = (id: string, fn: (parts: AssistantPart[]) => AssistantPart[]) =>
    update((prev) => prev.map((m) => (m.id === id ? { ...m, parts: fn(m.parts) } : m)));

  const send = async (text: string) => {
    const clean = text.trim();
    if (!clean || status === "submitted" || status === "streaming") return;
    const userMsg: AssistantMessage = { id: crypto.randomUUID(), role: "user", parts: [{ type: "text", text: clean }] };
    const replyId = crypto.randomUUID();
    const history = [...messages, userMsg];
    update(() => [...history, { id: replyId, role: "assistant", parts: [] }]);
    setStatus("submitted");
    const abort = new AbortController();
    abortRef.current = abort;
    try {
      for await (const ev of streamAssistant(history, brand.brand_name, abort.signal)) {
        if (ev.type === "text") {
          setStatus("streaming");
          patchAssistant(replyId, (parts) => {
            const last = parts[parts.length - 1];
            return last?.type === "text"
              ? [...parts.slice(0, -1), { type: "text", text: last.text + ev.delta }]
              : [...parts, { type: "text", text: ev.delta }];
          });
        } else if (ev.type === "tool") {
          setStatus("streaming");
          patchAssistant(replyId, (parts) =>
            parts.some((p) => p.type === "tool" && p.id === ev.id)
              ? parts.map((p) => (p.type === "tool" && p.id === ev.id ? { ...p, state: ev.state } : p))
              : [...parts, { type: "tool", id: ev.id, name: ev.name, state: ev.state, input: ev.input }],
          );
        } else if (ev.type === "proposal") {
          patchAssistant(replyId, (parts) => [...parts, { ...ev, status: "pending" }]);
        } else if (ev.type === "error") {
          throw new UserFacingError(ev.message);
        }
      }
      setStatus("ready");
    } catch (e) {
      if (abort.signal.aborted) {
        setStatus("ready");
      } else {
        console.error("coach assistant failed", e);
        const message = userFacingMessage(e, "La asistente no pudo responder ahora. Probá de nuevo.");
        patchAssistant(replyId, (parts) => [...parts, { type: "text", text: message }]);
        setStatus("error");
      }
    } finally {
      // An interrupted reply must not leave a tool spinning forever.
      patchAssistant(replyId, (parts) => parts.map((p) => (p.type === "tool" && p.state === "running" ? { ...p, state: "error" } : p)));
    }
  };

  const busy = status === "submitted" || status === "streaming";
  const visible = messages.filter((m) => m.role === "user" || m.parts.length > 0);

  return (
    <div ref={rootRef} className="flex h-full min-h-0 flex-col">
      <div className="flex items-center gap-3 border-b border-border px-4 py-3 pr-12">
        <AssistantMark />
        <div className="min-w-0 flex-1">
          <p className="font-display text-lg font-semibold leading-tight">Asistente</p>
          <p className="text-xs text-muted-foreground truncate">Consultá o pedile una acción</p>
        </div>
        {messages.length > 0 && (
          <Button
            variant="ghost"
            size="sm"
            disabled={busy}
            onClick={() => { update(() => []); setStatus("ready"); focusInput(); }}
          >
            <RotateCcw className="h-4 w-4" /> Nueva
          </Button>
        )}
      </div>

      <Conversation className="min-h-0">
        <ConversationContent className="gap-5">
          {visible.length === 0 && (
            <div className="flex flex-col items-center gap-4 px-2 py-8 text-center">
              <AssistantMark className="h-14 w-14 text-2xl" />
              <div className="space-y-1">
                <p className="font-display text-xl font-semibold">¿En qué te ayudo?</p>
                <p className="text-sm text-muted-foreground">
                  Preguntame por tus alumnas, sus pagos y entrenamientos, o pedime pausar, reactivar o registrar un pago.
                </p>
              </div>
              <div className="flex w-full flex-col gap-2">
                {SUGGESTIONS.map((s) => (
                  <Button key={s} variant="outline" className="h-auto justify-start whitespace-normal py-2 text-left font-normal" onClick={() => send(s)}>
                    {s}
                  </Button>
                ))}
              </div>
            </div>
          )}

          {visible.map((m) => (
            <Message key={m.id} from={m.role}>
              <MessageContent className="group-[.is-assistant]:w-full">
                {m.parts.map((p, i) => {
                  if (p.type === "text") {
                    return m.role === "user"
                      ? <p key={i} className="whitespace-pre-wrap">{p.text}</p>
                      : <MessageResponse key={i}>{p.text}</MessageResponse>;
                  }
                  if (p.type === "proposal") {
                    return (
                      <ProposalCard
                        key={p.id}
                        part={p}
                        onResolve={(patch) =>
                          patchAssistant(m.id, (parts) => parts.map((x) => (x.type === "proposal" && x.id === p.id ? { ...x, ...patch } : x)))
                        }
                      />
                    );
                  }
                  if (p.name === "propose_action") return null;
                  return (
                    <Tool key={p.id} defaultOpen={false} className="mb-0">
                      <ToolHeader
                        type={`tool-${p.name}`}
                        state={TOOL_STATE[p.state]}
                        title={TOOL_TITLE[p.name] ?? p.name}
                        className="[&_svg:first-child]:hidden"
                      />
                      <ToolContent>
                        <div className="flex items-center gap-2 text-xs text-muted-foreground">
                          {p.name === "get_client_detail" ? <UserRound className="h-3.5 w-3.5" /> : <CalendarClock className="h-3.5 w-3.5" />}
                          {p.name === "get_client_detail" ? "Leyó pagos, entrenamientos, rutina y cargas." : "Leyó entrenamientos terminados y avisos."}
                        </div>
                        <ToolInput input={p.input} />
                      </ToolContent>
                    </Tool>
                  );
                })}
              </MessageContent>
            </Message>
          ))}

          {status === "submitted" && (
            <Message from="assistant">
              <MessageContent><Shimmer>Pensando…</Shimmer></MessageContent>
            </Message>
          )}
        </ConversationContent>
        <ConversationScrollButton />
      </Conversation>

      <div className="border-t border-border p-3">
        <PromptInput onSubmit={(msg) => { void send(msg.text); }}>
          <PromptInputTextarea autoFocus placeholder="Escribí tu consulta o pedido…" className="text-base md:text-sm" />
          <PromptInputFooter className="justify-end">
            <PromptInputSubmit
              status={status}
              onStop={() => abortRef.current?.abort()}
              aria-label={busy ? "Detener" : "Enviar"}
            />
          </PromptInputFooter>
        </PromptInput>
      </div>
    </div>
  );
}
