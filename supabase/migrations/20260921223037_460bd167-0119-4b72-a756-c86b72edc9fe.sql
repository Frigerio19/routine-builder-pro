CREATE OR REPLACE FUNCTION public._client_overdue_days(_user_id uuid, _client_id uuid)
 RETURNS integer
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _sub record;
  _last_period_end date;
  _next_due date;
BEGIN
  SELECT start_date, cycle_days, cycle_mode INTO _sub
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
  ELSIF _sub.cycle_mode = 'monthly_day' THEN
    _next_due := (_sub.start_date + interval '1 month')::date;
  ELSE
    _next_due := _sub.start_date + _sub.cycle_days;
  END IF;

  RETURN (CURRENT_DATE - _next_due);
END;
$function$;