ALTER TABLE public.client_subscriptions
  ADD COLUMN IF NOT EXISTS cycle_mode text NOT NULL DEFAULT 'days',
  ADD COLUMN IF NOT EXISTS billing_day integer;

CREATE UNIQUE INDEX IF NOT EXISTS client_payments_client_period_start_key
  ON public.client_payments (client_id, period_start);

CREATE OR REPLACE FUNCTION public.confirm_payment_and_reactivate(
  _client_id uuid,
  _payment_date date,
  _period_start date,
  _period_end date,
  _amount numeric DEFAULT NULL,
  _currency text DEFAULT 'ARS',
  _notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _uid uuid := auth.uid();
  _new_id uuid;
  _existing uuid;
BEGIN
  IF _uid IS NULL THEN
    RETURN jsonb_build_object('error', 'unauthenticated');
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.clients WHERE id = _client_id AND user_id = _uid) THEN
    RETURN jsonb_build_object('error', 'invalid_client');
  END IF;

  IF _period_end < _period_start THEN
    RETURN jsonb_build_object('error', 'invalid_period');
  END IF;

  SELECT id INTO _existing
  FROM public.client_payments
  WHERE client_id = _client_id AND user_id = _uid AND period_start = _period_start
  LIMIT 1;

  IF _existing IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'duplicate_period', 'id', _existing);
  END IF;

  INSERT INTO public.client_payments
    (user_id, client_id, payment_date, period_start, period_end, amount, currency, notes)
  VALUES
    (_uid, _client_id, _payment_date, _period_start, _period_end, _amount,
     COALESCE(NULLIF(trim(_currency), ''), 'ARS'), NULLIF(trim(_notes), ''))
  RETURNING id INTO _new_id;

  UPDATE public.clients
  SET status = 'active', updated_at = now()
  WHERE id = _client_id AND user_id = _uid AND status = 'suspended';

  RETURN jsonb_build_object('ok', true, 'id', _new_id, 'reactivated', FOUND);
END;
$$;

GRANT EXECUTE ON FUNCTION public.confirm_payment_and_reactivate(uuid, date, date, date, numeric, text, text) TO authenticated;

-- Revisión global de vencimientos (para cron, sin auth.uid())
CREATE OR REPLACE FUNCTION public.run_auto_suspend_all()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path TO 'public'
AS $$
DECLARE
  _row record;
  _count int := 0;
BEGIN
  FOR _row IN
    SELECT c.id, c.user_id
    FROM public.clients c
    JOIN public.client_subscriptions s ON s.client_id = c.id AND s.user_id = c.user_id
    WHERE c.status = 'active'
  LOOP
    IF public.auto_suspend_if_overdue(_row.user_id, _row.id) THEN
      _count := _count + 1;
    END IF;
  END LOOP;
  RETURN _count;
END;
$$;

REVOKE ALL ON FUNCTION public.run_auto_suspend_all() FROM anon, authenticated;
GRANT EXECUTE ON FUNCTION public.run_auto_suspend_all() TO service_role;