
-- Helper: compute overdue days for a client (>0 means overdue, 0 or negative = on time)
CREATE OR REPLACE FUNCTION public._client_overdue_days(_user_id uuid, _client_id uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _sub record;
  _last_period_end date;
  _next_due date;
BEGIN
  SELECT start_date, cycle_days INTO _sub
  FROM public.client_subscriptions
  WHERE client_id = _client_id AND user_id = _user_id
  ORDER BY created_at DESC LIMIT 1;

  IF _sub IS NULL THEN
    RETURN 0;
  END IF;

  SELECT MAX(period_end) INTO _last_period_end
  FROM public.client_payments
  WHERE client_id = _client_id AND user_id = _user_id;

  IF _last_period_end IS NOT NULL THEN
    _next_due := _last_period_end + 1;
  ELSE
    _next_due := _sub.start_date + _sub.cycle_days;
  END IF;

  RETURN (CURRENT_DATE - _next_due);
END;
$$;

-- Auto-suspend a single client if overdue >= 3 days
CREATE OR REPLACE FUNCTION public.auto_suspend_if_overdue(_user_id uuid, _client_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _days int;
  _status text;
BEGIN
  SELECT status INTO _status FROM public.clients WHERE id = _client_id AND user_id = _user_id;
  IF _status IS NULL OR _status = 'suspended' OR _status = 'inactive' THEN
    RETURN false;
  END IF;

  _days := public._client_overdue_days(_user_id, _client_id);
  IF _days >= 3 THEN
    UPDATE public.clients SET status = 'suspended', updated_at = now()
    WHERE id = _client_id AND user_id = _user_id;
    RETURN true;
  END IF;
  RETURN false;
END;
$$;

-- Bulk auto-suspend for the current authenticated coach
CREATE OR REPLACE FUNCTION public.run_auto_suspend_for_coach()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _user_id uuid := auth.uid();
  _client record;
  _count int := 0;
BEGIN
  IF _user_id IS NULL THEN RETURN 0; END IF;
  FOR _client IN
    SELECT c.id FROM public.clients c
    JOIN public.client_subscriptions s ON s.client_id = c.id AND s.user_id = c.user_id
    WHERE c.user_id = _user_id AND c.status = 'active'
  LOOP
    IF public.auto_suspend_if_overdue(_user_id, _client.id) THEN
      _count := _count + 1;
    END IF;
  END LOOP;
  RETURN _count;
END;
$$;

-- Reactivate (coach only on their own clients)
CREATE OR REPLACE FUNCTION public.reactivate_client(_client_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL THEN RETURN false; END IF;
  UPDATE public.clients SET status = 'active', updated_at = now()
  WHERE id = _client_id AND user_id = _user_id;
  RETURN FOUND;
END;
$$;

-- Manual suspend
CREATE OR REPLACE FUNCTION public.suspend_client(_client_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE _user_id uuid := auth.uid();
BEGIN
  IF _user_id IS NULL THEN RETURN false; END IF;
  UPDATE public.clients SET status = 'suspended', updated_at = now()
  WHERE id = _client_id AND user_id = _user_id;
  RETURN FOUND;
END;
$$;

-- Replace get_program_by_token to auto-suspend & hide routine when suspended
CREATE OR REPLACE FUNCTION public.get_program_by_token(_token text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _token_row record;
  _client_row record;
  _brand_row record;
  _program_row record;
  _result jsonb;
  _suspended bool := false;
BEGIN
  SELECT * INTO _token_row
  FROM public.client_access_tokens
  WHERE token = _token AND revoked_at IS NULL
  LIMIT 1;
  IF _token_row IS NULL THEN RETURN NULL; END IF;

  UPDATE public.client_access_tokens SET last_accessed_at = now() WHERE id = _token_row.id;

  -- Lazy auto-suspend on portal access
  PERFORM public.auto_suspend_if_overdue(_token_row.user_id, _token_row.client_id);

  SELECT id, name, goal, notes, check_start_date, status
  INTO _client_row FROM public.clients WHERE id = _token_row.client_id;
  IF _client_row IS NULL THEN RETURN NULL; END IF;

  _suspended := (_client_row.status = 'suspended');

  SELECT * INTO _brand_row FROM public.brand_settings
  WHERE user_id = _token_row.user_id LIMIT 1;

  IF _suspended THEN
    RETURN jsonb_build_object(
      'client', to_jsonb(_client_row),
      'brand', to_jsonb(_brand_row),
      'program', NULL,
      'suspended', true
    );
  END IF;

  SELECT * INTO _program_row FROM public.workout_programs
  WHERE client_id = _token_row.client_id AND user_id = _token_row.user_id AND is_latest = true
  ORDER BY updated_at DESC LIMIT 1;

  IF _program_row IS NULL THEN
    RETURN jsonb_build_object(
      'client', to_jsonb(_client_row),
      'brand', to_jsonb(_brand_row),
      'program', NULL,
      'suspended', false
    );
  END IF;

  _result := jsonb_build_object(
    'client', to_jsonb(_client_row),
    'brand', to_jsonb(_brand_row),
    'suspended', false,
    'program', to_jsonb(_program_row) || jsonb_build_object(
      'blocks', COALESCE((
        SELECT jsonb_agg(
          to_jsonb(b) || jsonb_build_object(
            'items', COALESCE((
              SELECT jsonb_agg(
                to_jsonb(i) || jsonb_build_object(
                  'resolved_youtube_url', COALESCE(
                    NULLIF(i.youtube_url, ''),
                    (SELECT e.youtube_url FROM public.exercises e WHERE e.id = i.exercise_id)
                  )
                )
                ORDER BY i.order_index
              )
              FROM public.program_items i WHERE i.block_id = b.id
            ), '[]'::jsonb)
          )
          ORDER BY b.order_index
        )
        FROM public.program_blocks b WHERE b.program_id = _program_row.id
      ), '[]'::jsonb)
    )
  );
  RETURN _result;
END;
$function$;
