import { useState } from 'react';
import { useCoachRefresh } from '@/hooks/useCoachRefresh';
import { Bell } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Button } from '@/components/ui/button';
import CoachAlertsPanel from '@/components/CoachAlertsPanel';
import { getCoachAlerts } from '@/lib/coach-alerts';

export default function CoachAlertsBell() {
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  useCoachRefresh(async () => {
    try { setUnread((await getCoachAlerts()).filter(a => !a.read_at && !a.resolved_at && a.kind !== 'payment_confirmed').length); } catch { /* ignore */ }
  }, ['coach-alerts-read']);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative" aria-label={`Alertas${unread ? ` (${unread} nuevas)` : ''}`}>
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -top-0.5 -right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-destructive text-destructive-foreground text-[10px] font-semibold flex items-center justify-center">{unread > 99 ? '99+' : unread}</span>}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" sideOffset={8} collisionPadding={8} className="w-[calc(100vw-16px)] sm:w-[400px] max-h-[70vh] overflow-y-auto p-4">
        <CoachAlertsPanel compact popover onNavigate={() => setOpen(false)} />
      </PopoverContent>
    </Popover>
  );
}
