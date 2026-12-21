CREATE OR REPLACE FUNCTION public._advance_payment_coverage(_start date, _anchor date, _unit text, _count integer, _cycles integer)
RETURNS date LANGUAGE plpgsql IMMUTABLE SET search_path TO 'public' AS $$
DECLARE _target date; _day integer; _last integer;
BEGIN
 IF _unit = 'day' THEN RETURN _start + _count * _cycles; END IF;
 _target := public._add_cycles(_start, _unit, _count, _cycles);
 _day := EXTRACT(day FROM _anchor)::integer;
 _last := EXTRACT(day FROM (date_trunc('month', _start) + interval '1 month - 1 day'))::integer;
 IF EXTRACT(day FROM _start)::integer = LEAST(_day, _last) THEN
  _target := date_trunc('month', _target)::date + LEAST(_day, EXTRACT(day FROM (date_trunc('month', _target) + interval '1 month - 1 day'))::integer) - 1;
 END IF;
 RETURN _target;
END $$;

CREATE OR REPLACE FUNCTION public._client_next_due(_user_id uuid, _client_id uuid)
RETURNS date LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _sub record; _end date;
BEGIN
 SELECT * INTO _sub FROM public.client_subscriptions WHERE client_id = _client_id AND user_id = _user_id ORDER BY created_at DESC LIMIT 1;
 IF _sub IS NULL THEN RETURN NULL; END IF;
 IF _sub.due_override_date IS NOT NULL THEN RETURN _sub.due_override_date; END IF;
 SELECT MAX(period_end) INTO _end FROM public.client_payments WHERE client_id = _client_id AND user_id = _user_id AND period_end >= _sub.start_date;
 IF _end IS NOT NULL THEN RETURN _end + 1; END IF;
 RETURN public._add_cycles(_sub.start_date, _sub.cycle_unit, _sub.cycle_count, 1);
END $$;

CREATE OR REPLACE FUNCTION public.confirm_payment_and_reactivate(_client_id uuid, _payment_date date, _period_start date, _period_end date, _amount numeric DEFAULT NULL, _currency text DEFAULT 'ARS', _notes text DEFAULT NULL, _cycles integer DEFAULT 1, _method text DEFAULT 'transfer', _manual boolean DEFAULT false)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path TO 'public' AS $$
DECLARE _uid uuid := auth.uid(); _sub record; _end date; _ps date; _pe date; _new_id uuid; _react bool;
BEGIN
 IF _uid IS NULL THEN RETURN jsonb_build_object('error','unauthenticated'); END IF;
 PERFORM 1 FROM public.clients WHERE id = _client_id AND user_id = _uid FOR UPDATE;
 IF NOT FOUND THEN RETURN jsonb_build_object('error','invalid_client'); END IF;
 IF _cycles IS NULL OR _cycles < 1 OR _cycles > 24 THEN RETURN jsonb_build_object('error','invalid_period'); END IF;
 SELECT * INTO _sub FROM public.client_subscriptions WHERE client_id = _client_id AND user_id = _uid ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
 IF COALESCE(_manual, false) OR _sub IS NULL THEN
  _ps := _period_start; _pe := _period_end;
 ELSE
  SELECT MAX(period_end) INTO _end FROM public.client_payments WHERE client_id = _client_id AND user_id = _uid AND period_end >= _sub.start_date;
  _ps := COALESCE(_end + 1, _sub.start_date);
  _pe := public._advance_payment_coverage(_ps, _sub.start_date, _sub.cycle_unit, _sub.cycle_count, _cycles) - 1;
  IF _period_start IS DISTINCT FROM _ps OR _period_end IS DISTINCT FROM _pe THEN RETURN jsonb_build_object('error','invalid_period'); END IF;
 END IF;
 IF _ps IS NULL OR _pe IS NULL OR _pe < _ps THEN RETURN jsonb_build_object('error','invalid_period'); END IF;
 IF EXISTS (SELECT 1 FROM public.client_payments WHERE client_id = _client_id AND user_id = _uid AND period_start <= _pe AND period_end >= _ps) THEN
  RETURN jsonb_build_object('error','duplicate_period');
 END IF;
 INSERT INTO public.client_payments (user_id, client_id, payment_date, period_start, period_end, amount, currency, notes, cycles_covered, method, manual_period)
 VALUES (_uid, _client_id, _payment_date, _ps, _pe, _amount, COALESCE(NULLIF(trim(_currency),''),'ARS'), NULLIF(trim(_notes),''), _cycles, COALESCE(NULLIF(trim(_method),''),'transfer'), COALESCE(_manual,false)) RETURNING id INTO _new_id;
 UPDATE public.clients SET status='active', updated_at=now() WHERE id=_client_id AND user_id=_uid AND status='suspended';
 _react := FOUND;
 RETURN jsonb_build_object('ok',true,'id',_new_id,'reactivated',_react,'period_start',_ps,'period_end',_pe);
END $$;