ALTER TABLE public.client_subscriptions
  ADD COLUMN IF NOT EXISTS cycle_unit text NOT NULL DEFAULT 'month',
  ADD COLUMN IF NOT EXISTS cycle_count integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS due_override_date date,
  ADD COLUMN IF NOT EXISTS due_override_reason text;
COMMENT ON COLUMN public.client_subscriptions.cycle_mode IS 'DEPRECATED: replaced by cycle_unit/cycle_count';
COMMENT ON COLUMN public.client_subscriptions.billing_day IS 'DEPRECATED: anchor is start_date';
COMMENT ON COLUMN public.client_subscriptions.cycle_days IS 'DEPRECATED: replaced by cycle_unit/cycle_count';

ALTER TABLE public.client_payments
  ADD COLUMN IF NOT EXISTS cycles_covered integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS method text NOT NULL DEFAULT 'transfer',
  ADD COLUMN IF NOT EXISTS manual_period boolean NOT NULL DEFAULT false;

ALTER TABLE public.brand_settings ADD COLUMN IF NOT EXISTS due_soon_days integer NOT NULL DEFAULT 7;

CREATE TABLE IF NOT EXISTS public.subscription_changes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  field text NOT NULL,
  old_value text,
  new_value text,
  reason text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, INSERT, UPDATE, DELETE ON public.subscription_changes TO authenticated;
GRANT ALL ON public.subscription_changes TO service_role;
ALTER TABLE public.subscription_changes ENABLE ROW LEVEL SECURITY;
CREATE POLICY "coach owns changes" ON public.subscription_changes FOR ALL TO authenticated
  USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid());
CREATE INDEX IF NOT EXISTS idx_sub_changes_client ON public.subscription_changes(client_id, created_at DESC);

CREATE OR REPLACE FUNCTION public._add_cycles(_anchor date, _unit text, _count int, _n int)
RETURNS date LANGUAGE sql IMMUTABLE SET search_path TO 'public' AS $$
  SELECT CASE WHEN _unit = 'day' THEN _anchor + (_count * _n)
  ELSE (_anchor + make_interval(months => _count * _n))::date END;
$$;

-- Backfill: payments with period from anchor on get anchored periods
UPDATE public.client_subscriptions SET cycle_unit = 'month', cycle_count = 1 WHERE cycle_days BETWEEN 28 AND 31;
UPDATE public.client_subscriptions SET cycle_unit = 'day', cycle_count = cycle_days WHERE NOT (cycle_days BETWEEN 28 AND 31);

UPDATE public.client_payments p SET cycles_covered = GREATEST(1, round(((p.period_end - p.period_start) + 1) / 30.0)::int);

WITH ordered AS (
  SELECT p.id, s.start_date, s.cycle_unit, s.cycle_count,
    COALESCE(SUM(p.cycles_covered) OVER (PARTITION BY p.client_id ORDER BY p.period_start, p.created_at ROWS BETWEEN UNBOUNDED PRECEDING AND 1 PRECEDING), 0) AS before_n,
    p.cycles_covered
  FROM public.client_payments p
  JOIN public.client_subscriptions s ON s.client_id = p.client_id AND s.user_id = p.user_id
  WHERE p.period_start >= s.start_date
)
UPDATE public.client_payments p
SET period_start = public._add_cycles(o.start_date, o.cycle_unit, o.cycle_count, o.before_n::int),
    period_end = public._add_cycles(o.start_date, o.cycle_unit, o.cycle_count, (o.before_n + o.cycles_covered)::int) - 1
FROM ordered o WHERE o.id = p.id;

CREATE OR REPLACE FUNCTION public._client_next_due(_user_id uuid, _client_id uuid)
RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _sub record; _n int; _manual date; _due date;
BEGIN
  SELECT * INTO _sub FROM public.client_subscriptions
  WHERE client_id = _client_id AND user_id = _user_id ORDER BY created_at DESC LIMIT 1;
  IF _sub IS NULL THEN RETURN NULL; END IF;
  IF _sub.due_override_date IS NOT NULL THEN RETURN _sub.due_override_date; END IF;
  SELECT COALESCE(SUM(cycles_covered), 0) INTO _n FROM public.client_payments
  WHERE client_id = _client_id AND user_id = _user_id AND NOT manual_period AND period_start >= _sub.start_date;
  _due := public._add_cycles(_sub.start_date, _sub.cycle_unit, _sub.cycle_count, GREATEST(_n, 1));
  SELECT MAX(period_end) + 1 INTO _manual FROM public.client_payments
  WHERE client_id = _client_id AND user_id = _user_id AND manual_period;
  IF _manual IS NOT NULL AND _manual > _due THEN _due := _manual; END IF;
  RETURN _due;
END $$;

CREATE OR REPLACE FUNCTION public._client_overdue_days(_user_id uuid, _client_id uuid)
RETURNS integer LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _due date;
BEGIN
  _due := public._client_next_due(_user_id, _client_id);
  IF _due IS NULL THEN RETURN 0; END IF;
  RETURN (CURRENT_DATE - _due);
END $$;

CREATE OR REPLACE FUNCTION public.confirm_payment_and_reactivate(_client_id uuid, _payment_date date, _period_start date, _period_end date, _amount numeric DEFAULT NULL, _currency text DEFAULT 'ARS', _notes text DEFAULT NULL, _cycles integer DEFAULT 1, _method text DEFAULT 'transfer', _manual boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _sub record; _n int; _ps date; _pe date; _new_id uuid; _react bool;
BEGIN
  IF _uid IS NULL THEN RETURN jsonb_build_object('error','unauthenticated'); END IF;
  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id=_client_id AND user_id=_uid) THEN
    RETURN jsonb_build_object('error','invalid_client'); END IF;
  IF _cycles IS NULL OR _cycles < 1 OR _cycles > 24 THEN RETURN jsonb_build_object('error','invalid_period'); END IF;
  SELECT * INTO _sub FROM public.client_subscriptions WHERE client_id=_client_id AND user_id=_uid ORDER BY created_at DESC LIMIT 1;
  IF _manual OR _sub IS NULL THEN
    _ps := _period_start; _pe := _period_end;
  ELSE
    SELECT COALESCE(SUM(cycles_covered),0) INTO _n FROM public.client_payments
      WHERE client_id=_client_id AND user_id=_uid AND NOT manual_period AND period_start >= _sub.start_date;
    _ps := public._add_cycles(_sub.start_date, _sub.cycle_unit, _sub.cycle_count, _n);
    _pe := public._add_cycles(_sub.start_date, _sub.cycle_unit, _sub.cycle_count, _n + _cycles) - 1;
  END IF;
  IF _ps IS NULL OR _pe IS NULL OR _pe < _ps THEN RETURN jsonb_build_object('error','invalid_period'); END IF;
  IF EXISTS (SELECT 1 FROM public.client_payments WHERE client_id=_client_id AND user_id=_uid AND period_start=_ps) THEN
    RETURN jsonb_build_object('error','duplicate_period'); END IF;
  INSERT INTO public.client_payments (user_id, client_id, payment_date, period_start, period_end, amount, currency, notes, cycles_covered, method, manual_period)
  VALUES (_uid, _client_id, _payment_date, _ps, _pe, _amount, COALESCE(NULLIF(trim(_currency),''),'ARS'), NULLIF(trim(_notes),''), _cycles, COALESCE(NULLIF(trim(_method),''),'transfer'), COALESCE(_manual,false))
  RETURNING id INTO _new_id;
  UPDATE public.clients SET status='active', updated_at=now() WHERE id=_client_id AND user_id=_uid AND status='suspended';
  _react := FOUND;
  RETURN jsonb_build_object('ok', true, 'id', _new_id, 'reactivated', _react, 'period_start', _ps, 'period_end', _pe);
END $$;
REVOKE EXECUTE ON FUNCTION public.confirm_payment_and_reactivate(uuid,date,date,date,numeric,text,text,integer,text,boolean) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.confirm_payment_and_reactivate(uuid,date,date,date,numeric,text,text,integer,text,boolean) TO authenticated;
DROP FUNCTION IF EXISTS public.confirm_payment_and_reactivate(uuid,date,date,date,numeric,text,text);