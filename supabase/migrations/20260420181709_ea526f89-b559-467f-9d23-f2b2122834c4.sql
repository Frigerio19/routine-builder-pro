-- 1. Brand settings: feature flag + payment instructions
ALTER TABLE public.brand_settings
  ADD COLUMN IF NOT EXISTS beta_features jsonb NOT NULL DEFAULT '{"membership_card":{"enabled":false,"beta_client_names":["Fabri"]}}'::jsonb,
  ADD COLUMN IF NOT EXISTS payment_instructions text;

-- 2. Payment notifications table
CREATE TABLE IF NOT EXISTS public.payment_notifications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  client_id uuid NOT NULL,
  subscription_id uuid,
  notified_at timestamptz NOT NULL DEFAULT now(),
  payment_date date,
  method text NOT NULL DEFAULT 'transfer',
  reference text,
  status text NOT NULL DEFAULT 'pending',
  confirmed_payment_id uuid,
  reviewed_at timestamptz,
  rejection_reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_payment_notifications_user_status
  ON public.payment_notifications(user_id, status);
CREATE INDEX IF NOT EXISTS idx_payment_notifications_client
  ON public.payment_notifications(client_id, status);

ALTER TABLE public.payment_notifications ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Coach manages own payment notifications" ON public.payment_notifications;
CREATE POLICY "Coach manages own payment notifications"
  ON public.payment_notifications
  FOR ALL
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP TRIGGER IF EXISTS trg_payment_notifications_updated_at ON public.payment_notifications;
CREATE TRIGGER trg_payment_notifications_updated_at
  BEFORE UPDATE ON public.payment_notifications
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- 3. RPC: get_membership_by_token
CREATE OR REPLACE FUNCTION public.get_membership_by_token(_token text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _client_row record;
  _brand_row record;
  _sub_row record;
  _payments jsonb;
  _pending jsonb;
  _enabled bool := false;
  _flag jsonb;
  _names jsonb;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT id, name INTO _client_row
  FROM public.clients
  WHERE id = _token_row.client_id;

  IF _client_row IS NULL THEN
    RETURN NULL;
  END IF;

  SELECT beta_features, payment_instructions INTO _brand_row
  FROM public.brand_settings
  WHERE user_id = _token_row.user_id
  LIMIT 1;

  -- Evaluate feature flag
  _flag := COALESCE(_brand_row.beta_features -> 'membership_card', '{}'::jsonb);
  IF (_flag ->> 'enabled')::bool IS TRUE THEN
    _enabled := true;
  ELSE
    _names := COALESCE(_flag -> 'beta_client_names', '[]'::jsonb);
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(_names) n
      WHERE lower(trim(n)) = lower(trim(_client_row.name))
    ) THEN
      _enabled := true;
    END IF;
  END IF;

  IF NOT _enabled THEN
    RETURN jsonb_build_object('enabled_for_client', false);
  END IF;

  SELECT * INTO _sub_row
  FROM public.client_subscriptions
  WHERE client_id = _token_row.client_id
    AND user_id = _token_row.user_id
  ORDER BY created_at DESC
  LIMIT 1;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', p.id,
      'payment_date', p.payment_date,
      'period_start', p.period_start,
      'period_end', p.period_end,
      'amount', p.amount,
      'currency', p.currency
    ) ORDER BY p.payment_date DESC
  ), '[]'::jsonb)
  INTO _payments
  FROM (
    SELECT * FROM public.client_payments
    WHERE client_id = _token_row.client_id
      AND user_id = _token_row.user_id
    ORDER BY payment_date DESC
    LIMIT 5
  ) p;

  SELECT to_jsonb(n) INTO _pending
  FROM public.payment_notifications n
  WHERE n.client_id = _token_row.client_id
    AND n.user_id = _token_row.user_id
    AND n.status = 'pending'
  ORDER BY n.notified_at DESC
  LIMIT 1;

  RETURN jsonb_build_object(
    'enabled_for_client', true,
    'subscription', CASE WHEN _sub_row IS NULL THEN NULL ELSE to_jsonb(_sub_row) END,
    'payments', _payments,
    'pending_notification', _pending,
    'payment_instructions', _brand_row.payment_instructions
  );
END;
$$;

-- 4. RPC: notify_payment_by_token
CREATE OR REPLACE FUNCTION public.notify_payment_by_token(
  _token text,
  _payment_date date,
  _method text,
  _reference text
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _token_row record;
  _client_row record;
  _brand_row record;
  _sub_row record;
  _enabled bool := false;
  _flag jsonb;
  _names jsonb;
  _existing uuid;
  _new_id uuid;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;

  IF _token_row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_token');
  END IF;

  SELECT id, name INTO _client_row
  FROM public.clients
  WHERE id = _token_row.client_id;

  IF _client_row IS NULL THEN
    RETURN jsonb_build_object('error', 'invalid_client');
  END IF;

  SELECT beta_features INTO _brand_row
  FROM public.brand_settings
  WHERE user_id = _token_row.user_id
  LIMIT 1;

  _flag := COALESCE(_brand_row.beta_features -> 'membership_card', '{}'::jsonb);
  IF (_flag ->> 'enabled')::bool IS TRUE THEN
    _enabled := true;
  ELSE
    _names := COALESCE(_flag -> 'beta_client_names', '[]'::jsonb);
    IF EXISTS (
      SELECT 1
      FROM jsonb_array_elements_text(_names) n
      WHERE lower(trim(n)) = lower(trim(_client_row.name))
    ) THEN
      _enabled := true;
    END IF;
  END IF;

  IF NOT _enabled THEN
    RETURN jsonb_build_object('error', 'feature_disabled');
  END IF;

  -- Prevent duplicates
  SELECT id INTO _existing
  FROM public.payment_notifications
  WHERE client_id = _token_row.client_id
    AND user_id = _token_row.user_id
    AND status = 'pending'
  LIMIT 1;

  IF _existing IS NOT NULL THEN
    RETURN jsonb_build_object('error', 'already_pending', 'id', _existing);
  END IF;

  SELECT id INTO _sub_row
  FROM public.client_subscriptions
  WHERE client_id = _token_row.client_id
    AND user_id = _token_row.user_id
  ORDER BY created_at DESC
  LIMIT 1;

  INSERT INTO public.payment_notifications (
    user_id, client_id, subscription_id, payment_date, method, reference, status
  ) VALUES (
    _token_row.user_id,
    _token_row.client_id,
    _sub_row.id,
    _payment_date,
    COALESCE(NULLIF(trim(_method), ''), 'transfer'),
    NULLIF(trim(_reference), ''),
    'pending'
  )
  RETURNING id INTO _new_id;

  RETURN jsonb_build_object('ok', true, 'id', _new_id);
END;
$$;

-- 5. Realtime
ALTER TABLE public.payment_notifications REPLICA IDENTITY FULL;
ALTER TABLE public.client_payments REPLICA IDENTITY FULL;

DO $$
BEGIN
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.payment_notifications;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
  BEGIN
    ALTER PUBLICATION supabase_realtime ADD TABLE public.client_payments;
  EXCEPTION WHEN duplicate_object THEN NULL;
  END;
END $$;