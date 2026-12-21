CREATE OR REPLACE FUNCTION public.get_membership_by_token(_token text)
 RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public'
AS $function$
DECLARE
  _token_row record; _client_row record; _brand_row record; _sub_row record;
  _payments jsonb; _pending jsonb; _enabled bool := false; _flag jsonb; _names jsonb; _label text;
BEGIN
  SELECT * INTO _token_row FROM public.client_access_tokens WHERE token = _token AND revoked_at IS NULL LIMIT 1;
  IF _token_row IS NULL THEN RETURN NULL; END IF;
  SELECT id, name INTO _client_row FROM public.clients WHERE id = _token_row.client_id;
  IF _client_row IS NULL THEN RETURN NULL; END IF;
  SELECT beta_features, payment_instructions, due_soon_days INTO _brand_row
  FROM public.brand_settings WHERE user_id = _token_row.user_id LIMIT 1;

  _flag := COALESCE(_brand_row.beta_features -> 'membership_card', '{}'::jsonb);
  IF (_flag ->> 'enabled')::bool IS TRUE THEN _enabled := true;
  ELSE
    _names := COALESCE(_flag -> 'beta_client_names', '[]'::jsonb);
    IF EXISTS (SELECT 1 FROM jsonb_array_elements_text(_names) n WHERE lower(trim(n)) = lower(trim(_client_row.name))) THEN _enabled := true; END IF;
  END IF;
  IF NOT _enabled THEN RETURN jsonb_build_object('enabled_for_client', false); END IF;

  SELECT * INTO _sub_row FROM public.client_subscriptions
  WHERE client_id = _token_row.client_id AND user_id = _token_row.user_id ORDER BY created_at DESC LIMIT 1;

  IF _sub_row IS NOT NULL THEN
    _label := CASE WHEN _sub_row.cycle_unit = 'day' THEN 'Cada ' || _sub_row.cycle_count || ' días'
      ELSE CASE _sub_row.cycle_count WHEN 1 THEN 'Mensual' WHEN 2 THEN 'Bimestral' WHEN 3 THEN 'Trimestral' WHEN 6 THEN 'Semestral' WHEN 12 THEN 'Anual' ELSE 'Cada ' || _sub_row.cycle_count || ' meses' END END;
  END IF;

  SELECT COALESCE(jsonb_agg(jsonb_build_object('id', p.id, 'payment_date', p.payment_date, 'period_start', p.period_start,
    'period_end', p.period_end, 'amount', p.amount, 'currency', p.currency) ORDER BY p.payment_date DESC), '[]'::jsonb)
  INTO _payments
  FROM (SELECT * FROM public.client_payments WHERE client_id = _token_row.client_id AND user_id = _token_row.user_id
        ORDER BY payment_date DESC LIMIT 5) p;

  SELECT to_jsonb(n) INTO _pending FROM public.payment_notifications n
  WHERE n.client_id = _token_row.client_id AND n.user_id = _token_row.user_id AND n.status = 'pending'
  ORDER BY n.notified_at DESC LIMIT 1;

  RETURN jsonb_build_object(
    'enabled_for_client', true,
    'subscription', CASE WHEN _sub_row IS NULL THEN NULL ELSE to_jsonb(_sub_row) || jsonb_build_object('cycle_label', _label) END,
    'payments', _payments,
    'pending_notification', _pending,
    'payment_instructions', _brand_row.payment_instructions,
    'next_due', public._client_next_due(_token_row.user_id, _token_row.client_id),
    'due_soon_days', COALESCE(_brand_row.due_soon_days, 7)
  );
END;
$function$;