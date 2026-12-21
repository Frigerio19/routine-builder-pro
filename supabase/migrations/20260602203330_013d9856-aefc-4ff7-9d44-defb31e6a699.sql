
-- 1) Logs de notificaciones enviadas
CREATE TABLE public.notification_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  target_type text NOT NULL DEFAULT 'all',
  target_client_ids uuid[] NOT NULL DEFAULT '{}',
  total_subs integer NOT NULL DEFAULT 0,
  delivered integer NOT NULL DEFAULT 0,
  failed integer NOT NULL DEFAULT 0,
  removed integer NOT NULL DEFAULT 0,
  recipients jsonb NOT NULL DEFAULT '[]'::jsonb,
  status text NOT NULL DEFAULT 'sent',
  source text NOT NULL DEFAULT 'manual',
  rule_id uuid,
  scheduled_id uuid,
  sent_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_notif_logs_user_sent ON public.notification_logs(user_id, sent_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.notification_logs TO authenticated;
GRANT ALL ON public.notification_logs TO service_role;
ALTER TABLE public.notification_logs ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own notification logs"
ON public.notification_logs FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 2) Cola de envíos programados
CREATE TABLE public.scheduled_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  title text NOT NULL,
  body text NOT NULL,
  target_type text NOT NULL DEFAULT 'all',
  target_client_ids uuid[] NOT NULL DEFAULT '{}',
  scheduled_at timestamptz NOT NULL,
  status text NOT NULL DEFAULT 'pending',
  log_id uuid,
  error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_sched_notif_pending ON public.scheduled_notifications(status, scheduled_at);
CREATE INDEX idx_sched_notif_user ON public.scheduled_notifications(user_id, scheduled_at DESC);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.scheduled_notifications TO authenticated;
GRANT ALL ON public.scheduled_notifications TO service_role;
ALTER TABLE public.scheduled_notifications ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own scheduled notifications"
ON public.scheduled_notifications FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 3) Reglas automáticas
CREATE TABLE public.auto_notification_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  trigger_type text NOT NULL DEFAULT 'days_before_due',
  days_offset integer NOT NULL DEFAULT 0,
  send_hour integer NOT NULL DEFAULT 10,
  title text NOT NULL,
  body text NOT NULL,
  enabled boolean NOT NULL DEFAULT true,
  last_run_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX idx_auto_rules_user ON public.auto_notification_rules(user_id, enabled);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.auto_notification_rules TO authenticated;
GRANT ALL ON public.auto_notification_rules TO service_role;
ALTER TABLE public.auto_notification_rules ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach manages own auto rules"
ON public.auto_notification_rules FOR ALL TO authenticated
USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- 4) Anti-duplicado por regla x cliente x día
CREATE TABLE public.auto_notification_fires (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  rule_id uuid NOT NULL,
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  fire_date date NOT NULL,
  log_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (rule_id, client_id, fire_date)
);
CREATE INDEX idx_fires_user ON public.auto_notification_fires(user_id, fire_date DESC);
GRANT SELECT, INSERT ON public.auto_notification_fires TO authenticated;
GRANT ALL ON public.auto_notification_fires TO service_role;
ALTER TABLE public.auto_notification_fires ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Coach reads own fires"
ON public.auto_notification_fires FOR SELECT TO authenticated
USING (auth.uid() = user_id);
