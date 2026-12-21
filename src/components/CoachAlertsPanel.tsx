import { useState } from 'react';
import { useCoachRefresh } from '@/hooks/useCoachRefresh';
import { useNavigate } from 'react-router-dom';
import { Bell, CheckCheck, RefreshCw, ArrowUpRight, Loader2 } from 'lucide-react';
import { format, formatDistanceToNowStrict, isYesterday } from 'date-fns';
import { es } from 'date-fns/locale';
import { Button } from '@/components/ui/button';
import { getCoachAlerts, readCoachAlerts, type CoachAlert } from '@/lib/coach-alerts';
import { toast } from 'sonner';

export default function CoachAlertsPanel({ compact = false, popover = false, onNavigate }: { compact?: boolean; popover?: boolean; onNavigate?: () => void }) {
  const [alerts, setAlerts] = useState<CoachAlert[]>([]);
  const [filter, setFilter] = useState<'all' | 'pending' | 'payments' | 'routines'>('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(false);
  const navigate = useNavigate();
  const load = async () => {
    try { setAlerts(await getCoachAlerts()); setError(false); }
    catch { setError(true); }
    finally { setLoading(false); }
  };
  useCoachRefresh(load);
  const unread = alerts.filter(a => !a.read_at).length;
  const isPayment = (k: string) => k.startsWith('payment') || ['due_soon','overdue','renewal_pending','suspended'].includes(k);
  const isRoutine = (k: string) => k.includes('routine') || k.includes('program');
  const visible = alerts.filter(a => filter === 'all' ? true : filter === 'pending' ? !a.resolved_at && a.kind !== 'payment_confirmed' : filter === 'payments' ? isPayment(a.kind) : isRoutine(a.kind));
  const rel = (d: string) => { const dt = new Date(d); if (Date.now() - dt.getTime() < 60000) return 'Recién'; if (isYesterday(dt)) return `Ayer · ${format(dt, 'HH:mm')}`; if (Date.now() - dt.getTime() < 86400000) return `Hace ${formatDistanceToNowStrict(dt, { locale: es })}`; return format(dt, 'd MMM yyyy · HH:mm', { locale: es }); };
  const icon = (k: string) => k === 'routine_completed' ? '🎉' : k === 'payment_confirmed' ? '✅' : k === 'payment_pending' ? '💸' : k === 'due_soon' ? '⏳' : k === 'overdue' ? '⚠️' : k === 'suspended' ? '⛔' : k === 'renewal_pending' ? '🔁' : isRoutine(k) ? '🏋️' : '🔔';
  const markRead = async (ids: string[]) => {
    try { await readCoachAlerts(ids); await load(); window.dispatchEvent(new Event('coach-alerts-read')); }
    catch { toast.error('No se pudieron marcar las alertas como leídas'); }
  };
  return (
    <section className={popover ? "" : "mb-8 border-y border-border py-5"}>
      <div className="flex items-center justify-between gap-2 flex-wrap mb-3">
        <h2 className="font-display text-lg flex items-center gap-2"><Bell className="h-4 w-4 text-primary" /> Notificaciones {unread > 0 && <span className="text-xs font-sans text-primary">{unread} nuevas</span>}</h2>
        <div className="flex items-center gap-1">
          <Button variant="ghost" size="icon" title="Actualizar alertas" aria-label="Actualizar alertas" onClick={load}><RefreshCw className="h-4 w-4" /></Button>
          <Button variant="ghost" size="sm" disabled={!unread} onClick={() => markRead(alerts.filter(a => !a.read_at).map(a => a.id))}><CheckCheck className="h-4 w-4 mr-1" /> Marcar leídas</Button>
        </div>
      </div>
      <div className="flex gap-1 mb-3 overflow-x-auto">
        {([{ key: 'all', label: 'Todas' }, { key: 'pending', label: 'Pendientes' }, { key: 'payments', label: 'Pagos' }, { key: 'routines', label: 'Rutinas' }] as const).map(f => <Button key={f.key} size="sm" variant={filter === f.key ? 'secondary' : 'ghost'} onClick={() => setFilter(f.key)}>{f.label}</Button>)}
      </div>
      {loading ? <Loader2 className="h-5 w-5 animate-spin text-primary" /> : error ? <p className="text-sm text-destructive">No se pudieron cargar las alertas. <Button variant="link" onClick={load}>Reintentar</Button></p> : visible.length === 0 ? <p className="text-sm text-muted-foreground py-4">No hay notificaciones en esta categoría.</p> :
        <div className="divide-y divide-border">
          {visible.slice(0, compact ? 5 : 200).map(a => <div key={a.id} className="flex items-start gap-3 py-3">
            <span className="relative mt-0.5 text-lg leading-none shrink-0" aria-hidden>{icon(a.kind)}{!a.read_at && <span className="absolute -top-0.5 -right-1 h-2 w-2 rounded-full bg-primary" />}</span>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-medium break-words">{a.title}</p>
              <p className="text-xs text-muted-foreground mt-1 break-words">{a.body}</p>
              <p className="text-[11px] text-muted-foreground mt-1">{rel(a.occurred_at)}{a.kind === 'routine_completed' ? ' · Completado' : a.resolved_at ? ' · Resuelta' : a.kind === 'payment_confirmed' ? ' · Registrado' : ' · Pendiente'}</p>
            </div>
            {!a.read_at && <Button variant="ghost" size="icon" title="Marcar leída" aria-label={`Marcar leída: ${a.title}`} onClick={() => markRead([a.id])}><CheckCheck className="h-4 w-4" /></Button>}
            {a.client_id && <Button variant="ghost" size="icon" title="Ver clienta" aria-label={`Ver ${a.title}`} onClick={() => { if (!a.read_at) void markRead([a.id]); onNavigate?.(); navigate(`/studio/clients/${a.client_id}?tab=${a.kind === 'no_routine' ? 'routines' : a.kind === 'routine_completed' ? 'progress' : 'subscription'}`); }}><ArrowUpRight className="h-4 w-4" /></Button>}
          </div>)}
        </div>}
      {compact && <Button variant="link" className="px-0 mt-2" onClick={() => { onNavigate?.(); navigate('/studio/settings?tab=notifications'); }}>Ver todas las notificaciones <ArrowUpRight className="h-3 w-3 ml-1" /></Button>}
    </section>
  );
}